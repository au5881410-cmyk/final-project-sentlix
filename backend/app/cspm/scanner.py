"""Publish AWS configuration assessments without treating missing coverage as a result."""

import json
import uuid
from collections.abc import Sequence
from datetime import datetime, timezone
from threading import Lock

from sqlalchemy import delete
from sqlmodel import Session, select

from app.cspm.aws_checks import collect_aws_checks
from app.models.core import CSPMFinding, CSPMScan, SystemStats

PENALTIES = {"CRITICAL": 25, "HIGH": 12, "MEDIUM": 6, "LOW": 2}
_scan_lock = Lock()


class ScanInProgress(Exception):
    """The current worker already has an AWS scan in progress."""


def calculate_security_score(findings: Sequence[CSPMFinding]) -> int:
    deduction = sum(PENALTIES.get(f.severity, 5) for f in findings if f.status == "Open")
    return max(15, 100 - deduction)


def _update_score(session: Session, findings: Sequence[CSPMFinding]) -> int:
    score = calculate_security_score(findings)
    stats = session.exec(select(SystemStats)).first()
    if stats:
        stats.cloud_security_score = score
    return score


def run_cspm_scan(session: Session) -> dict[str, str]:
    """Publish a complete inventory atomically. Keep partial evidence separate."""
    if not _scan_lock.acquire(blocking=False):
        raise ScanInProgress
    try:
        result = collect_aws_checks()
        now = datetime.now(timezone.utc)
        status = "complete"
        if not result.checked and not result.errors:
            result.errors.append("AWS returned no coverage information.")
        if result.errors:
            status = "partial" if any(result.checked.values()) or result.findings else "unavailable"

        latest = session.get(CSPMScan, 1) or CSPMScan()
        latest.time = now
        latest.region = result.region
        latest.status = status
        latest.details_json = json.dumps({
            "checked": result.checked,
            "errors": result.errors,
            "partial_findings": result.findings if status == "partial" else [],
        })
        if status == "complete":
            # A re-observed configuration is open even if previously marked resolved.
            findings = [
                CSPMFinding(id=f"CSPM-{uuid.uuid4().hex}", time=now, **item)
                for item in result.findings
            ]
            session.exec(delete(CSPMFinding))
            session.add_all(findings)
            latest.last_complete_at = now
            latest.last_complete_region = result.region
            _update_score(session, findings)

        session.add(latest)
        session.commit()
        messages = {
            "complete": f"AWS checks completed with {len(result.findings)} findings.",
            "partial": "Some AWS checks could not finish. Review partial results in Cloud Security.",
            "unavailable": "AWS checks were unavailable. Review scan details in Cloud Security.",
        }
        return {"status": status, "message": messages[status]}
    finally:
        _scan_lock.release()


def cloud_posture(session: Session) -> dict:
    latest = session.get(CSPMScan, 1)
    findings = sorted(session.exec(select(CSPMFinding)).all(),
                      key=lambda row: (-PENALTIES.get(row.severity, 0), row.resource, row.rule_id))
    counts = dict.fromkeys(PENALTIES, 0)
    for finding in findings:
        if finding.status == "Open" and finding.severity in counts:
            counts[finding.severity] += 1
    return {
        "score": calculate_security_score(findings) if latest and latest.last_complete_at else None,
        "counts": counts,
        "findings": findings,
        "scan": {
            **latest.model_dump(exclude={"id", "details_json"}),
            **json.loads(latest.details_json),
        } if latest else None,
    }


def remediate_finding(finding_id: str, session: Session) -> dict | None:
    """Record an analyst's resolution in SentinelX. No cloud writes are performed."""
    finding = session.get(CSPMFinding, finding_id)
    latest = session.get(CSPMScan, 1)
    if finding is None or latest is None or latest.last_complete_at is None:
        return None
    finding.status = "Resolved"
    score = _update_score(session, session.exec(select(CSPMFinding)).all())
    session.commit()
    return {
        "status": "success",
        "finding_id": finding_id,
        "new_status": "Resolved",
        "new_score": score,
        "cloud_modified": False,
    }
