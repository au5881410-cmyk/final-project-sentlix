"""Collect read-only configuration evidence for the backend's configured AWS account."""

import os
from collections.abc import Iterator
from contextlib import closing, contextmanager
from dataclasses import dataclass, field

import boto3
from botocore.client import BaseClient
from botocore.config import Config
from botocore.exceptions import BotoCoreError, ClientError
from botocore.parsers import ResponseParserError
from botocore.session import Session as BotocoreSession

from app.cspm import rules


@dataclass
class CloudAssessment:
    region: str
    findings: list[dict[str, str]] = field(default_factory=list)
    checked: dict[str, int] = field(default_factory=dict)
    errors: list[str] = field(default_factory=list)

    @contextmanager
    def attempt(self, label: str) -> Iterator[None]:
        """Isolate each AWS read. Never expose raw exceptions, identifiers or credentials."""
        try:
            yield
            return
        except ClientError as exc:
            code = exc.response.get("Error", {}).get("Code")
            if code in ("AccessDenied", "AccessDeniedException", "UnauthorizedOperation", "403"):
                reason = "AWS denied access"
            else:
                reason = "AWS could not complete the request"
        except (BotoCoreError, OSError, RuntimeError):
            reason = "check AWS credentials, SDK configuration and connectivity"
        except (ResponseParserError, KeyError, AttributeError, TypeError, ValueError):
            reason = "missing or invalid configuration data"
        message = f"{label} incomplete — {reason}."
        if message not in self.errors:
            if len(self.errors) < 12:
                self.errors.append(message)
            elif len(self.errors) == 12:
                self.errors.append("Additional AWS checks could not finish.")

    def record(self, label: str, findings: list[dict[str, str]]) -> None:
        self.checked[label] = self.checked.get(label, 0) + 1
        self.findings.extend(findings)


def _resources(client: BaseClient, operation: str, key: str, identifier: str, **params: str) -> Iterator[dict]:
    seen: set[str] = set()
    pages = client.get_paginator(operation).paginate(**params, PaginationConfig={"PageSize": 100})
    for page in pages:
        if not isinstance(page[key], list) or (page.get("IsTruncated") and not page.get("Marker")):
            raise ValueError("Incomplete listing")
        for resource in page[key]:
            name = resource[identifier]
            if not isinstance(name, str) or not name:
                raise ValueError("Missing resource identifier")
            if name not in seen:
                seen.add(name)
                yield resource


def _bucket_access(client: BaseClient, bucket: str) -> list[dict[str, str]]:
    try:
        settings = client.get_public_access_block(Bucket=bucket)["PublicAccessBlockConfiguration"]
        if not isinstance(settings, dict):
            raise ValueError("Missing bucket configuration")
    except ClientError as exc:
        if exc.response.get("Error", {}).get("Code") != "NoSuchPublicAccessBlockConfiguration":
            raise
        settings = None
    return rules.bucket_access(bucket, settings)


def _s3(client: BaseClient, result: CloudAssessment) -> None:
    with result.attempt("S3 bucket inventory"):
        for bucket in _resources(client, "list_buckets", "Buckets", "Name"):
            name = bucket["Name"]
            with result.attempt("S3 Block Public Access"):
                result.record("S3 Block Public Access", _bucket_access(client, name))
            with result.attempt("S3 versioning"):
                response = client.get_bucket_versioning(Bucket=name)
                result.record("S3 versioning", rules.bucket_versioning(name, response))
        result.checked.setdefault("S3 Block Public Access", 0)
        result.checked.setdefault("S3 versioning", 0)


def _ec2(client: BaseClient, result: CloudAssessment) -> None:
    checks = (
        ("Security group ingress", "describe_security_groups", "SecurityGroups", "GroupId", rules.security_group),
        ("EBS encryption", "describe_volumes", "Volumes", "VolumeId", rules.volume_encryption),
    )
    for label, operation, key, identifier, evaluate in checks:
        with result.attempt(label):
            for resource in _resources(client, operation, key, identifier):
                with result.attempt(label):
                    result.record(label, evaluate(resource))
            result.checked.setdefault(label, 0)


def _console_mfa(client: BaseClient, user: dict) -> list[dict[str, str]]:
    name = user["UserName"]
    try:
        profile = client.get_login_profile(UserName=name)["LoginProfile"]
    except ClientError as exc:
        if exc.response.get("Error", {}).get("Code") == "NoSuchEntity":
            return []  # No console password, or the user was deleted during collection.
        raise
    if profile["UserName"] != name:
        raise ValueError("Mismatched login profile")
    devices = _resources(client, "list_mfa_devices", "MFADevices", "SerialNumber", UserName=name)
    if next(devices, None) is not None:
        return []
    return [rules.CONSOLE_MFA.finding(user["Arn"], "IAM returned a console login profile and no MFA devices.")]


def _iam(client: BaseClient, result: CloudAssessment) -> None:
    with result.attempt("IAM user inventory"):
        for user in _resources(client, "list_users", "Users", "UserName"):
            with result.attempt("IAM console MFA"):
                result.record("IAM console MFA", _console_mfa(client, user))
        result.checked.setdefault("IAM console MFA", 0)
    with result.attempt("Root access keys"):
        result.record("Root access keys", rules.root_keys(client.get_account_summary()))


def collect_aws_checks() -> CloudAssessment:
    """Assess S3 and IAM account-wide, and EC2 and EBS in the configured region."""
    result = CloudAssessment(region=os.getenv("AWS_REGION") or os.getenv("AWS_DEFAULT_REGION") or "us-east-1")
    with result.attempt("AWS session"):
        core = BotocoreSession()
        # Disable implicit metadata lookups on developer machines without changing
        # the credential chain of other SDK sessions or the process environment.
        if os.getenv("AWS_EC2_METADATA_DISABLED", "").lower() != "false":
            core.get_component("credential_provider").remove("iam-role")
        session = boto3.Session(botocore_session=core)
        result.region = os.getenv("AWS_REGION") or session.region_name or result.region
        if session.get_credentials() is None:
            result.errors.append("No AWS credentials configured for the backend.")
            return result

        config = Config(connect_timeout=3, read_timeout=10, retries={"mode": "standard", "total_max_attempts": 2})
        for service, collect in (("s3", _s3), ("ec2", _ec2), ("iam", _iam)):
            with result.attempt(f"{service.upper()} client"):
                with closing(session.client(service, region_name=result.region, config=config)) as client:
                    collect(client, result)
    return result
