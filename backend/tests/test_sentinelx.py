import pytest
from fastapi.testclient import TestClient
from sqlmodel import Session, SQLModel, create_engine
from app.main import app
from app.database import get_session
from app.ml.predict import analyze_event
from app import main
from app.cspm import scanner, rules
from app.cspm.aws_checks import CloudAssessment
from app.devsecops import service
from app.models.core import User


@pytest.fixture
def anonymous_client(tmp_path, monkeypatch):
    engine = create_engine(f"sqlite:///{tmp_path / 'api.db'}", connect_args={"check_same_thread": False})
    SQLModel.metadata.create_all(engine)
    monkeypatch.setattr(main, "engine", engine)
    monkeypatch.setattr(service, "engine", engine)
    monkeypatch.setattr("app.assistant.service.get_candidate_api_keys", lambda: [])

    def get_test_session():
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_session] = get_test_session
    test_client = TestClient(app)
    try:
        yield test_client
    finally:
        test_client.close()
        app.dependency_overrides.pop(get_session)
        engine.dispose()


@pytest.fixture
def client(anonymous_client):
    with Session(main.engine) as session:
        user = User(name="Analyst", email="analyst@example.test", hashed_password="unused")
        session.add(user)
        session.commit()
        token = main.create_auth_session(session, user.id)
    anonymous_client.headers["Authorization"] = f"Bearer {token}"
    return anonymous_client


def test_model_telemetry_api(client):
    response = client.get("/api/threats/model")
    assert response.status_code == 200
    data = response.json()
    assert data["source"] == "none"
    assert data["sample_count"] == 0 and data["metrics"] is None
    assert data["features"] and data["tree_count"] > 0 and not data["confusion_matrix"]
    assert client.get("/api/settings").json()["ml_engine"]["accuracy"] is None


EVALUATE = "/api/threats/model/evaluate"
CSV_TYPE = {"Content-Type": "text/csv; charset=utf-8"}
LABELED_FLOWS = (
    b"packet_size,duration,failed_logins,unique_ports_accessed,bytes_sent,label\n"
    b"320,1.5,0,2,450,DoS\n125,4.5,25,1,500,Normal\n"
)


def test_evaluate_requires_authentication(anonymous_client):
    assert anonymous_client.post(EVALUATE, content=LABELED_FLOWS, headers=CSV_TYPE).status_code == 401


def test_evaluate_uploaded_csv_is_request_scoped_and_does_not_log_events(client):
    before = client.get("/api/threats").json()
    response = client.post(EVALUATE, content=LABELED_FLOWS, headers=CSV_TYPE)
    assert response.status_code == 200
    result = response.json()
    assert result["source"] == "uploaded_csv" and result["sample_count"] == 2
    assert result["metrics"]["accuracy"] == 0
    assert result["metrics"]["false_alarms"] == result["metrics"]["missed_attacks"] == 1
    assert "320,1.5" not in response.text
    assert client.get("/api/threats/model").json()["metrics"] is None
    assert client.get("/api/threats").json() == before


def test_evaluate_rejects_bad_files(client, monkeypatch):
    assert client.post(EVALUATE, content=LABELED_FLOWS).status_code == 415
    for body in (b"", b"\xff", b"not,valid", LABELED_FLOWS.replace(b"DoS", b"unknown")):
        assert client.post(EVALUATE, content=body, headers=CSV_TYPE).status_code == 422
    monkeypatch.setattr(main, "MAX_CSV_BYTES", 10)
    assert client.post(EVALUATE, content=LABELED_FLOWS, headers=CSV_TYPE).status_code == 413


def test_health_endpoint(client):
    response = client.get("/api/monitoring/health")
    assert response.status_code == 200
    data = response.json()
    assert "uptime" in data
    assert data["status"] == "Healthy"

def test_ml_prediction_brute_force():
    # Simulate high failed logins
    sample = {
        "packet_size": 120.0,
        "duration": 5.0,
        "failed_logins": 25.0,
        "unique_ports_accessed": 1.0,
        "bytes_sent": 500.0
    }
    result = analyze_event(sample)
    assert result["prediction"] == "Brute Force"
    assert "confidence" in result
    assert "severity" in result

def test_cspm_scan_and_remediation(client, monkeypatch):
    item = rules.EBS_ENCRYPTION.finding("vol-example", "Encrypted=false")
    assessment = CloudAssessment("us-east-1", findings=[item], checked={"EBS encryption": 1})
    monkeypatch.setattr(scanner, "collect_aws_checks", lambda: assessment)
    assert client.get("/api/cspm").json()["score"] is None
    assert client.post("/api/cspm/scan").json()["status"] == "complete"
    result = client.get("/api/cspm").json()
    assert result["score"] == client.get("/api/overview").json()["stats"]["cloud_security_score"] == 94
    assert result["findings"][0]["evidence"] == item["evidence"]
    target_id = result["findings"][0]["id"]
    response = client.post("/api/cspm/remediate", json={"finding_id": target_id})
    assert response.status_code == 200
    assert response.json()["new_score"] == 100
    assert response.json()["cloud_modified"] is False
    assert "executed_command" not in response.json()
    assert client.get("/api/cspm").json()["findings"][0]["status"] == "Resolved"
    assert client.post("/api/cspm/scan").json()["status"] == "complete"
    assert client.get("/api/cspm").json()["findings"][0]["status"] == "Open"
    assert client.post("/api/cspm/remediate", json={"finding_id": target_id}).status_code == 404


def test_cloud_scan_requires_auth_and_rejects_concurrent_collection(client):
    with scanner._scan_lock:
        assert client.post("/api/cspm/scan").status_code == 409
    client.headers.pop("Authorization")
    assert client.post("/api/cspm/scan").status_code == 401
    assert client.get("/api/cspm").status_code == 401


def test_assistant_query(client):
    # Test AI assistant with DB telemetry context
    response = client.post("/api/assistant/query", json={"prompt": "Explain why public S3 buckets are dangerous"})
    assert response.status_code == 200
    data = response.json()
    assert "response" in data
    assert "No audit observations" in data["response"]
    assert data["engine"] == "Local recorded-data summary"

def test_devsecops_pipeline_trigger(client, monkeypatch):
    monkeypatch.setattr(service, "_scanner_executable", lambda _: None)
    response = client.post("/api/devsecops/webhook")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "success"
    assert "run" in data
    assert "sast_details" in data
    assert data["sast_details"]["engine"] == "Bandit"
    assert data["sast_details"]["status"] == "NOT RUN"
    assert data["run"]["status"] == "INCOMPLETE"

def test_alerts_endpoint(client):
    response = client.get("/api/alerts")
    assert response.status_code == 200
    data = response.json()
    assert "alerts" in data

def test_auth_register_and_login(anonymous_client):
    client = anonymous_client
    import uuid
    test_email = f"analyst_{uuid.uuid4().hex[:6]}@sentinelx.io"
    test_pass = "Security123!"

    # 1. Register
    reg_resp = client.post("/api/auth/register", json={
        "name": "Alex Mercer",
        "email": test_email,
        "password": test_pass
    })
    assert reg_resp.status_code == 200
    reg_data = reg_resp.json()
    assert reg_data["status"] == "success"
    assert "token" in reg_data
    assert reg_data["user"]["email"] == test_email

    # 2. Duplicate registration should fail
    dup_resp = client.post("/api/auth/register", json={
        "name": "Alex Mercer",
        "email": test_email,
        "password": test_pass
    })
    assert dup_resp.status_code == 400

    # 3. Successful Login
    login_resp = client.post("/api/auth/login", json={
        "email": test_email,
        "password": test_pass
    })
    assert login_resp.status_code == 200
    login_data = login_resp.json()
    assert login_data["status"] == "success"
    assert "token" in login_data
    assert login_data["user"]["name"] == "Alex Mercer"

    # 4. Failed Login with wrong password
    bad_login = client.post("/api/auth/login", json={
        "email": test_email,
        "password": "WrongPassword!"
    })
    assert bad_login.status_code == 401

