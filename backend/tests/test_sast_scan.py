import json
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from sqlmodel import Session, SQLModel, create_engine

from app.devsecops import service
from app.devsecops.service import run_real_sast_scan, run_dependency_scan, run_optional_scan
from app.models.core import PipelineScanDetail


@pytest.fixture(autouse=True)
def scanner_discovery(monkeypatch):
    monkeypatch.setattr(service, "_scanner_executable", lambda name: name)


def scanner_output(monkeypatch, report, code=0, stderr=""):
    result = SimpleNamespace(returncode=code, stdout=json.dumps(report), stderr=stderr)
    monkeypatch.setattr(service.subprocess, "run", lambda *args, **kwargs: result)


def test_bandit_findings_are_reported():
    filename = str(service.BACKEND_SOURCE / "main.py")
    output = {
        "metrics": {"_totals": {"SEVERITY.HIGH": 1, "loc": 20}, filename: {}},
        "errors": [],
        "results": [{
            "filename": filename, "test_id": "B105", "test_name": "hardcoded_password_string",
            "issue_severity": "HIGH", "issue_confidence": "MEDIUM", "line_number": 12,
            "code": "password = 'private-fixture-value'", "issue_text": "private-fixture-value",
        }],
    }
    result = SimpleNamespace(returncode=1, stdout=json.dumps(output), stderr="")
    with patch("app.devsecops.service.subprocess.run", return_value=result):
        scan = run_real_sast_scan()
    assert scan["status"] == "FAILED"
    assert scan["high_issues"] == 1
    assert scan["files_scanned"] == 1
    assert scan["findings"] == [{
        "rule_id": "B105", "title": "hardcoded password string", "severity": "HIGH",
        "confidence": "MEDIUM", "path": "app/main.py", "line": 12,
    }]
    assert "private-fixture-value" not in json.dumps(scan)


def test_bandit_partial_coverage_does_not_pass():
    report = {
        "metrics": {"_totals": {}, "main.py": {}}, "results": [],
        "errors": [{"filename": "skipped.py", "reason": "private-fixture-error"}],
    }
    result = SimpleNamespace(returncode=0, stdout=json.dumps(report), stderr="")
    with patch("app.devsecops.service.subprocess.run", return_value=result):
        scan = run_real_sast_scan()
    assert scan["status"] == "INCOMPLETE"
    assert scan["files_skipped"] == 1
    assert "private-fixture-error" not in json.dumps(scan)


def test_bandit_excludes_skipped_files_and_lines_even_with_high_findings(monkeypatch):
    report = {
        "metrics": {"_totals": {"loc": 15}, "main.py": {"loc": 10}, "broken.py": {"loc": 5}},
        "errors": [{"filename": "broken.py", "reason": "private-fixture-error"}] * 2,
        "results": [{
            "filename": "main.py", "test_id": "B123", "test_name": "test_rule",
            "issue_severity": "HIGH", "issue_confidence": "MEDIUM", "line_number": 5,
        }],
    }
    scanner_output(monkeypatch, report, code=1)
    scan = run_real_sast_scan()
    assert scan["status"] == "FAILED" and scan["high_issues"] == 1
    assert (scan["files_scanned"], scan["files_skipped"], scan["loc_scanned"]) == (1, 1, 10)
    assert scan["reason"] and "private-fixture-error" not in json.dumps(scan)


@pytest.mark.parametrize("totals,code,status", [
    ({}, 0, "INCOMPLETE"),
    ({"loc": 0}, 0, "INCOMPLETE"),
    ({"loc": 1}, 1, "ERROR"),
    ({"loc": 1, "SEVERITY.LOW": 1}, 0, "ERROR"),
    ({"loc": 1, "SEVERITY.HIGH": False}, 0, "ERROR"),
    ({"loc": -1}, 0, "ERROR"),
    ({"loc": 3, "skipped_tests": 1, "nosec": 2}, 0, "WARNING"),
])
def test_bandit_empty_inconsistent_and_suppressed_results(monkeypatch, totals, code, status):
    scanner_output(monkeypatch, {
        "metrics": {"_totals": totals, "main.py": {}}, "errors": [], "results": [],
    }, code)
    scan = run_real_sast_scan()
    assert scan["status"] == status and scan["reason"]
    if status == "WARNING":
        assert scan["suppressed"] == 3


@pytest.mark.parametrize("severity", ["LOW", "MEDIUM"])
def test_bandit_nonblocking_findings_still_warn(monkeypatch, severity):
    scanner_output(monkeypatch, {
        "metrics": {"_totals": {"loc": 10}, "main.py": {"loc": 10}},
        "errors": [],
        "results": [{
            "filename": "main.py", "test_id": "B123", "test_name": "test_rule",
            "issue_severity": severity, "issue_confidence": "MEDIUM", "line_number": 5,
        }],
    }, code=1)
    scan = run_real_sast_scan()
    assert scan["status"] == "WARNING"
    assert scan[f"{severity.lower()}_issues"] == 1


def test_bandit_surfaces_internal_check_errors_without_showing_stderr(monkeypatch):
    scanner_output(monkeypatch, {
        "metrics": {"_totals": {"loc": 5}, "main.py": {"loc": 5}}, "errors": [], "results": [],
    }, stderr="Bandit internal error running: private-fixture-error")
    scan = run_real_sast_scan()
    assert scan["status"] == "INCOMPLETE"
    assert "private-fixture-error" not in json.dumps(scan)


def test_bandit_errors_do_not_pass():
    results = [
        SimpleNamespace(returncode=2, stdout="", stderr="scan failed"),
        SimpleNamespace(returncode=0, stdout="invalid JSON", stderr=""),
        SimpleNamespace(returncode=0, stdout="{}", stderr=""),
    ]
    for result in results:
        with patch("app.devsecops.service.subprocess.run", return_value=result):
            assert run_real_sast_scan()["status"] == "ERROR"
    with patch("app.devsecops.service.subprocess.run", side_effect=FileNotFoundError("bandit")):
        assert run_real_sast_scan()["status"] == "ERROR"


def test_dependency_scan_reports_advisories_and_does_not_treat_errors_as_clean():
    report = {"dependencies": [{"name": "example", "version": "1.0", "vulns": [{"id": "TEST-1", "fix_versions": ["1.1"]}]}]}
    with patch("app.devsecops.service.subprocess.run", return_value=SimpleNamespace(returncode=1, stdout=json.dumps(report))):
        result = run_dependency_scan()
        assert result["status"] == "FAILED"
        assert result["vulnerabilities"][0]["id"] == "TEST-1"
    with patch("app.devsecops.service.subprocess.run", return_value=SimpleNamespace(returncode=1, stdout="")):
        assert run_dependency_scan()["status"] == "ERROR"


def test_dependency_scan_reports_skipped_packages_without_vulnerability_lists():
    report = {"dependencies": [
        {"name": "external", "skip_reason": "private-fixture-error"},
        {"name": "example", "version": "1.0", "vulns": []},
    ]}
    result = SimpleNamespace(returncode=0, stdout=json.dumps(report))
    with patch("app.devsecops.service.subprocess.run", return_value=result):
        scan = run_dependency_scan()
    assert scan["status"] == "INCOMPLETE"
    assert scan["packages_scanned"] == 1
    assert scan["skipped"] == 1
    assert "private-fixture-error" not in json.dumps(scan)


def test_dependency_scan_groups_repeated_advisories_by_package_and_version(monkeypatch):
    scanner_output(monkeypatch, {"dependencies": [
        {"name": "Example_Pkg", "version": "1.0", "vulns": [{"id": "TEST-1", "fix_versions": ["1.1"]}]},
        {"name": "example-pkg", "version": "1.0", "vulns": [{"id": "TEST-1", "fix_versions": ["1.1", "2.0"]}]},
        {"name": "example-pkg", "version": "2.0", "vulns": []},
        {"name": "external", "skip_reason": "private-fixture-error"},
        {"name": "External", "skip_reason": "private-fixture-error"},
    ]}, code=1)
    scan = run_dependency_scan()
    assert scan["status"] == "FAILED" and scan["reason"]
    assert (scan["packages_scanned"], scan["skipped"]) == (2, 1)
    assert scan["vulnerabilities"] == [{
        "package": "example-pkg", "version": "1.0", "id": "TEST-1", "fix_versions": ["1.1", "2.0"],
    }]
    assert "private-fixture-error" not in json.dumps(scan)


@pytest.mark.parametrize("dependency", [
    {"name": "", "version": "1.0", "vulns": []},
    {"name": "example", "version": " ", "vulns": []},
    {"name": "example", "version": "1.0", "vulns": [{"id": "TEST-1"}], "skip_reason": "private"},
    {"name": "example", "version": "1.0", "vulns": [{"id": "TEST-1", "fix_versions": ["file:///private"]}]},
])
def test_dependency_scan_rejects_missing_or_unsafe_evidence(monkeypatch, dependency):
    scanner_output(monkeypatch, {"dependencies": [dependency]}, code=1 if dependency["vulns"] else 0)
    scan = run_dependency_scan()
    assert scan["status"] == "ERROR"
    assert "private" not in json.dumps(scan)


@pytest.mark.parametrize("target,status", [
    (None, "INCOMPLETE"),
    ({}, "INCOMPLETE"),
    ({"MisconfSummary": {"Successes": 3, "Failures": 0}}, "PASSED"),
    ({"MisconfSummary": {"Successes": 3, "Failures": 1}}, "ERROR"),
    ({"Misconfigurations": [{"Status": "EXCEPTION"}]}, "INCOMPLETE"),
    ({"Misconfigurations": [{"Status": "unknown"}]}, "ERROR"),
    ({"Misconfigurations": [{"Status": "FAIL", "ID": "DS-0002", "Severity": "HIGH"}]}, "ERROR"),
])
def test_trivy_requires_positive_check_coverage_and_matching_exit_code(monkeypatch, target, status):
    report = {"SchemaVersion": 2}
    if target is not None:
        report["Results"] = [{"Target": "Dockerfile", **target}]
    scanner_output(monkeypatch, report)
    scan = run_optional_scan("trivy", [], "test", service._trivy_report)
    assert scan["status"] == status
    if status == "PASSED":
        assert scan["files_scanned"] == 1 and scan["findings"] == []
    else:
        assert scan["reason"]


def test_trivy_partial_coverage_is_visible_alongside_a_failed_check(monkeypatch):
    scanner_output(monkeypatch, {"SchemaVersion": 2, "Results": [
        {"Target": "Dockerfile", "MisconfSummary": {"Successes": 1, "Failures": 1},
         "Misconfigurations": [{"Status": "FAIL", "ID": "DS-0002", "Severity": "HIGH"}]},
        {"Target": "other/Dockerfile"},
    ]}, code=10)
    scan = run_optional_scan("trivy", [], "test", service._trivy_report)
    assert scan["status"] == "FAILED" and scan["reason"]
    assert scan["files_scanned"] == scan["files_skipped"] == 1
    assert scan["findings"][0]["rule_id"] == "DS-0002"


@pytest.mark.parametrize("report,code,status", [
    (None, 0, "PASSED"),
    ([], 0, "PASSED"),
    ([], 10, "ERROR"),
    ([{"RuleID": "test-rule", "File": "main.py", "StartLine": 2, "Secret": "private"}], 0, "ERROR"),
])
def test_gitleaks_checks_report_against_exit_code(monkeypatch, report, code, status):
    scanner_output(monkeypatch, report, code)
    scan = run_optional_scan("gitleaks", [], "test", service._gitleaks_report)
    assert scan["status"] == status
    assert "private" not in json.dumps(scan)


def test_optional_scanners_distinguish_findings_from_errors():
    with patch("app.devsecops.service._scanner_executable", return_value=None):
        assert run_real_sast_scan()["status"] == "NOT RUN"
        assert run_dependency_scan()["status"] == "NOT RUN"
        assert run_optional_scan("trivy", [], "test")["status"] == "NOT RUN"
    with patch("app.devsecops.service.subprocess.run", return_value=SimpleNamespace(returncode=10)):
        assert run_optional_scan("trivy", [], "test")["status"] == "FAILED"
    with patch("app.devsecops.service.subprocess.run", return_value=SimpleNamespace(returncode=2)):
        assert run_optional_scan("trivy", [], "test")["status"] == "ERROR"


def test_pipeline_persists_report_evidence_and_updates_each_check(monkeypatch):
    engine = create_engine("sqlite://")
    SQLModel.metadata.create_all(engine)
    monkeypatch.setattr(service, "engine", engine)
    reports = {
        "bandit": (0, {"metrics": {"_totals": {"loc": 1}, "main.py": {"loc": 1}}, "errors": [], "results": []}),
        "pip-audit": (0, {"dependencies": [{"name": "example", "version": "1.0", "vulns": []}]}),
        "gitleaks": (10, [{
            "RuleID": "generic-api-key", "File": "main.py", "StartLine": 18,
            "Secret": "private-fixture-value", "Match": "private-fixture-value",
        }]),
        "trivy": (10, {"SchemaVersion": 2, "Results": [{
            "Target": "Dockerfile", "Misconfigurations": [{
                "ID": "DS-0002", "Title": "Default user is root", "Severity": "HIGH", "Status": "FAIL",
                "CauseMetadata": {"StartLine": 1, "Code": "private-fixture-value"},
            }],
        }]}),
    }

    def fake_run(args, **kwargs):
        if args[0] == "gitleaks":
            assert "--redact=100" in args
            assert args[args.index("--report-path") + 1] == "-"
        code, report = reports[args[0]]
        return SimpleNamespace(returncode=code, stdout=json.dumps(report), stderr="")

    monkeypatch.setattr(service.subprocess, "run", fake_run)
    progress = []
    result = service.trigger_pipeline_scan(on_progress=progress.append)
    assert result["run"]["commit_sha"] == "Not available"
    assert result["run"]["status"] == "FAILED"
    assert isinstance(result["run"]["time"], str)
    assert [item["stage"] for item in progress] == ["sast", "secrets", "dependencies", "container"]
    assert progress[0]["completed"] == {}
    assert progress[3]["completed"] == {"sast": "PASSED", "secrets": "FAILED", "dependencies": "PASSED"}
    with Session(engine) as session:
        row = session.get(PipelineScanDetail, result["run"]["id"])
        assert "private-fixture-value" not in row.details_json
        evidence = json.loads(row.details_json)
        assert evidence["secrets"]["findings"][0]["path"] == "app/main.py"
        assert evidence["container"]["findings"][0]["path"] == "Dockerfile"
    engine.dispose()
