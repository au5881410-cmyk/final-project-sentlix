"""Offline regression tests for the provenance of scores, counts and coverage."""

import asyncio
from datetime import datetime, timezone
from threading import Lock

import pytest
from sqlalchemy import text
from sqlmodel import Session, SQLModel, create_engine

from app import database, main
from app.assistant.service import collect_context
from app.cspm import rules, scanner
from app.cspm.aws_checks import CloudAssessment
from app.devsecops import service
from app.ml import evaluation, predict
from app.models.core import AuditFinding, AuditReport, CSPMFinding, ThreatEvent


@pytest.fixture
def session(monkeypatch):
    engine = create_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    monkeypatch.setattr(service, "engine", engine)
    monkeypatch.setattr("app.assistant.service.get_candidate_api_keys", lambda: [])
    with Session(engine) as session:
        yield session
    engine.dispose()


def test_incomplete_coverage_keeps_the_previous_inventory_and_clean_scan_clears_it(session, monkeypatch):
    prior = rules.ROOT_KEYS.finding("root", "Access keys present")
    partial = rules.S3_VERSIONING.finding("bucket", "Suspended")
    attempts = iter([
        CloudAssessment("us-east-1", errors=["No credentials"]),
        CloudAssessment("us-east-1", findings=[prior], checked={"Root access keys": 1}),
        CloudAssessment("us-west-2", findings=[partial], checked={"S3 versioning": 1}, errors=["IAM denied"]),
        CloudAssessment("us-west-2", errors=["Unavailable"]),
        CloudAssessment("us-east-1", checked={"Root access keys": 1}),
    ])
    monkeypatch.setattr(scanner, "collect_aws_checks", lambda: next(attempts))

    def run(expected):
        assert scanner.run_cspm_scan(session)["status"] == expected
        posture = scanner.cloud_posture(session)
        assert posture["scan"]["status"] == expected
        return posture

    missing = run("unavailable")
    assert missing["score"] is None and missing["findings"] == []
    complete = run("complete")
    first_id = complete["findings"][0].id
    for status in ("partial", "unavailable"):
        result = run(status)
        assert result["findings"][0].id == first_id
        assert result["score"] == 75
        assert result["scan"]["last_complete_at"] == complete["scan"]["time"]
        assert result["scan"]["last_complete_region"] == "us-east-1"
        assert result["scan"]["partial_findings"] == ([partial] if status == "partial" else [])
        assert result["counts"] == {"HIGH": 0, "CRITICAL": 1, "MEDIUM": 0, "LOW": 0}
    clean = run("complete")
    assert clean["score"] == 100 and not clean["findings"]
    overview = asyncio.run(main.get_overview(session))
    assert overview["cspm"]["last_scan"] and overview["cspm"]["score"] == 100


def test_legacy_cloud_records_migrate_without_inventing_evidence(monkeypatch):
    engine = create_engine("sqlite://")
    with engine.begin() as connection:
        connection.execute(text("CREATE TABLE cspmfinding (id VARCHAR PRIMARY KEY, time DATETIME, finding VARCHAR, "
                                "severity VARCHAR, resource VARCHAR, rule_id VARCHAR, status VARCHAR)"))
        connection.execute(text("INSERT INTO cspmfinding VALUES "
                                "('old', '2026-01-01', 'Unverified', 'HIGH', 'test', 'R1', 'Open')"))
    monkeypatch.setattr(database, "engine", engine)
    database.init_db()
    database.init_db()
    with Session(engine) as db:
        assert db.get(CSPMFinding, "old").evidence == ""
        assert scanner.cloud_posture(db)["score"] is None
        assert main.calculate_recorded_risk(db)["breakdown"]["cloud_risk"] == 0
        assert scanner.remediate_finding("old", db) is None
    engine.dispose()


def observation(title, severity="HIGH"):
    return dict(title=title, severity=severity, evidence="Local fixture", recommendation="Check the record",
                target="https://example.test")


def test_only_current_run_records_drive_live_counts_and_saved_summary(session, monkeypatch):
    target = "example.test"
    session.add(AuditReport(id="prior", target=target, completed_stages=len(service.PIPELINE),
                            time=datetime(2025, 12, 1, tzinfo=timezone.utc)))
    session.add(AuditReport(id="unfinished", target=target, completed_stages=3))
    session.add(AuditReport(id="other", target="other.test", completed_stages=len(service.PIPELINE)))
    session.commit()
    service._save_audit_findings("prior", [observation("Repeated"), observation("Earlier", "CRITICAL")])
    service._save_audit_findings("current", [observation("Repeated"), observation("Repeated"),
                                             observation("Current only", "LOW"), observation("Note", "INFO")])
    text_report = "High High High. No critical evidence. Medium."
    state = dict(service.audit_run_state, run_id="current", status="complete", completed=1,
                 target=target, report=text_report, reports={service.PIPELINE[0][0]: text_report}, lock=Lock())
    monkeypatch.setattr(service, "audit_run_state", state)
    current = service.get_audit_status()
    assert current["counts"] == {"Critical": 0, "High": 1, "Medium": 0, "Low": 1}
    assert current["other_count"] == 1
    assert current["comparison"] == {"run_id": "prior", "new": 2, "repeated": 1}
    report = service._execute_native_stage(target, 7, [text_report], "current")
    state["reports"][service.PIPELINE[-1][0]] = report
    service._save_audit_report(state)
    content = session.get(AuditReport, "current").content
    assert content.count(text_report) == 1
    assert "| High | 1 |" in content and "| Critical | 0 |" in content
    assert "2 new and 1 repeated" in content
    assert "Verified" not in content and "Posture Grade" not in content


def test_empty_or_failed_run_does_not_earn_a_perfect_grade(session):
    report = service._execute_native_stage("example.test", 7, ["Scan incomplete"], "empty")
    assert "100/100" not in report and "Scan incomplete" in report
    assert "Zero observations" in report
    assert service.audit_insights(None, "")["comparison"] is None


def test_run_filter_is_independent_of_the_recent_activity_limit(session):
    session.add_all([AuditFinding(id=str(n), run_id="mine", **observation(str(n))) for n in range(105)])
    session.add(AuditFinding(id="other", run_id="other", **observation("other")))
    session.commit()
    assert len(asyncio.run(main.get_audit_findings(session))["findings"]) == 100
    selected = asyncio.run(main.get_audit_findings(session, run_id="mine"))["findings"]
    assert len(selected) == 105 and all(row.run_id == "mine" for row in selected)
    assert service.audit_insights("mine", "example.test")["counts"]["High"] == 105


def test_simulations_do_not_inflate_risk_or_create_confidence(session):
    session.add(ThreatEvent(id="fake", type="DoS", source="example", severity="CRITICAL",
                            status="Open", simulated=True))
    session.commit()
    assert main.calculate_recorded_risk(session)["overall_risk"] == 0
    row = asyncio.run(main.get_threats(session))[0]
    assert row["confidence"] is None and row["destination"] is None
    assert asyncio.run(main.get_overview(session))["recent_events"][0]["confidence"] is None
    assert collect_context(session)["threat_events"][0]["destination"] is None


def test_model_reports_cross_class_errors_even_when_both_predictions_are_attacks():
    labels = ["Normal", "Brute Force", "DoS"]
    result = evaluation.classification_metrics(labels, ["Normal", "DoS", "DoS"], labels)
    assert result["metrics"] == {
        "accuracy": 66.67, "precision": 50.0, "recall": 66.67, "f1_score": 55.56,
        "false_alarms": 0, "benign_flows": 1, "missed_attacks": 0, "attack_flows": 2,
    }
    assert result["confusion_matrix"][1]["predicted"]["DoS"] == 1


def test_sample_accuracy_preserves_a_single_error_or_success_in_large_files():
    labels = ["Normal", "DoS"]
    predicted = ["Normal"] * 99_999 + ["DoS"]
    assert evaluation.classification_metrics(["Normal"] * 100_000, predicted, labels)["metrics"]["accuracy"] == 99.999
    assert evaluation.classification_metrics(["DoS"] * 100_000, predicted, labels)["metrics"]["accuracy"] == 0.001


def test_loaded_model_metrics_come_from_predictions_and_feature_weights():
    # Generated flows are an explicit test fixture, never the dashboard default.
    from app.ml.train import generate_synthetic_data

    sample = generate_synthetic_data(samples=2000, seed=2026)
    result = evaluation.model_evaluation(upload=sample.to_csv(index=False).encode())
    assert result["source"] == "uploaded_csv"
    assert result["metrics"]["benign_flows"] == 1200
    assert result["sample_count"] == 2000
    rows = result["confusion_matrix"]
    assert sum(sum(row["predicted"].values()) for row in rows) == result["sample_count"]
    correct = sum(row["predicted"][row["actual"]] for row in rows)
    assert result["metrics"]["accuracy"] == round(correct * 100 / result["sample_count"], 2)
    assert {item["name"]: item["importance"] for item in result["features"]} == {
        name: round(float(weight) * 100, 2)
        for name, weight in zip(predict.clf.feature_names_in_, predict.clf.feature_importances_, strict=True)
    }


def test_model_unavailable_does_not_return_sample_metrics(monkeypatch):
    monkeypatch.setattr(predict, "clf", None)
    monkeypatch.setattr(predict, "load_model", lambda: False)
    with pytest.raises(main.HTTPException) as error:
        main.get_model_details()
    assert error.value.status_code == 503


CSV_HEADER = "packet_size,duration,failed_logins,unique_ports_accessed,bytes_sent,label\n"


def test_evaluation_csv_is_local_aggregated_and_reloads_after_changes(tmp_path, monkeypatch):
    path = tmp_path / "private-flows.csv"
    monkeypatch.setenv("SENTINELX_EVALUATION_CSV", str(path))
    path.write_text(CSV_HEADER + "320,1.5,0,2,450,DoS\n125,4.5,25,1,500,Normal\n")
    result = main.get_model_details()
    assert result["source"] == "local_csv" and result["sample_count"] == 2
    assert result["metrics"]["false_alarms"] == result["metrics"]["missed_attacks"] == 1
    assert result["metrics"]["accuracy"] == 0
    assert str(path) not in str(result)
    path.write_text(CSV_HEADER + "320,1.5,0,2,450,Normal\n")
    assert main.get_model_details()["sample_count"] == 1


@pytest.mark.parametrize("row", [
    "", "320,1,0,2,450,Unknown", "320,1,0.5,2,450,Normal", "320,-1,0,2,450,Normal",
    "NaN,1,0,2,450,Normal", "320,inf,0,2,450,Normal", "320,1,0,2,450,Normal,extra",
])
def test_invalid_local_evaluation_never_falls_back_to_synthetic_data(tmp_path, monkeypatch, row):
    path = tmp_path / "invalid.csv"
    path.write_text(CSV_HEADER + row)
    monkeypatch.setenv("SENTINELX_EVALUATION_CSV", str(path))
    with pytest.raises(main.HTTPException) as error:
        main.get_model_details()
    assert error.value.status_code == 503
    assert str(path) not in error.value.detail


def test_no_coverage_does_not_approve_a_clean_scan(session, monkeypatch):
    monkeypatch.setattr(scanner, "collect_aws_checks", lambda: CloudAssessment("us-east-1"))
    assert scanner.run_cspm_scan(session)["status"] == "unavailable"
    assert scanner.cloud_posture(session)["score"] is None


@pytest.mark.parametrize("key,value", [
    ("duration", -1), ("failed_logins", -1), ("bytes_sent", float("nan")),
    ("packet_size", float("inf")), ("unique_ports_accessed", 2.5),
])
def test_detector_rejects_invalid_input_before_scoring(key, value):
    from pydantic import ValidationError

    data = {"duration": 1, "failed_logins": 0, "bytes_sent": 100, "packet_size": 32,
            "unique_ports_accessed": 1, "source_ip": "192.0.2.1", "destination": "test"}
    data[key] = value
    with pytest.raises(ValidationError):
        main.NetworkEvent(**data)
