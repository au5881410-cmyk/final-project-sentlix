"""Offline AWS contract tests using botocore's response and request validation."""

import os
from contextlib import ExitStack
from datetime import datetime, timezone
from types import SimpleNamespace

import boto3
import pytest
from botocore import UNSIGNED
from botocore.config import Config
from botocore.stub import Stubber

from app.cspm import aws_checks, rules


FLAGS = dict(BlockPublicAcls=True, IgnorePublicAcls=True, BlockPublicPolicy=True, RestrictPublicBuckets=True)
DATE = datetime(2026, 1, 1, tzinfo=timezone.utc)


@pytest.fixture(autouse=True)
def offline(monkeypatch, tmp_path):
    for name in list(os.environ):
        if name.startswith("AWS_"):
            monkeypatch.delenv(name)
    monkeypatch.setenv("HOME", str(tmp_path))
    monkeypatch.setenv("BOTO_CONFIG", str(tmp_path / "absent"))
    monkeypatch.setattr("botocore.httpsession.URLLib3Session.send", lambda *_: pytest.fail("Unexpected network call"))


@pytest.fixture
def aws(monkeypatch):
    # Unsigned SDK clients exercise real paginators without credentials or live requests.
    session = boto3.Session(region_name="eu-west-1")
    clients = {name: session.client(name, config=Config(signature_version=UNSIGNED)) for name in ("s3", "ec2", "iam")}

    def client(name, region_name, config):
        assert region_name == "eu-west-1"
        return clients[name]

    monkeypatch.setattr(session, "client", client)
    monkeypatch.setattr(session, "get_credentials", lambda: object())
    monkeypatch.setattr(aws_checks.boto3, "Session", lambda **kwargs: session)
    with ExitStack() as stack:
        stubs = {name: stack.enter_context(Stubber(client)) for name, client in clients.items()}
        yield SimpleNamespace(**stubs)
        for stub in stubs.values():
            stub.assert_no_pending_responses()


def empty_ec2(aws):
    aws.ec2.add_response("describe_security_groups", {"SecurityGroups": []})
    aws.ec2.add_response("describe_volumes", {"Volumes": []})


def empty_iam(aws):
    aws.iam.add_response("list_users", {"Users": []})
    aws.iam.add_response("get_account_summary", {"SummaryMap": {"AccountAccessKeysPresent": 0}})


def test_no_credentials_does_not_contact_metadata_or_issue_findings():
    result = aws_checks.collect_aws_checks()
    assert not result.checked and not result.findings
    assert result.errors == ["No AWS credentials configured for the backend."]


def test_empty_account_has_real_coverage_and_zero_findings(aws):
    aws.s3.add_response("list_buckets", {"Buckets": []})
    empty_ec2(aws)
    empty_iam(aws)
    result = aws_checks.collect_aws_checks()
    assert result.region == "eu-west-1"
    assert result.errors == result.findings == []
    assert result.checked == {
        "S3 Block Public Access": 0, "S3 versioning": 0, "Security group ingress": 0,
        "EBS encryption": 0, "IAM console MFA": 0, "Root access keys": 1,
    }


def test_denied_inventory_cannot_look_like_a_clean_scan(aws):
    aws.s3.add_client_error("list_buckets", "AccessDenied")
    aws.ec2.add_client_error("describe_security_groups", "UnauthorizedOperation")
    aws.ec2.add_client_error("describe_volumes", "UnauthorizedOperation")
    aws.iam.add_client_error("list_users", "AccessDenied")
    aws.iam.add_client_error("get_account_summary", "AccessDenied")
    result = aws_checks.collect_aws_checks()
    assert not result.checked and not result.findings
    assert len(result.errors) == 5 and all("denied access" in message for message in result.errors)


@pytest.mark.parametrize("flag", FLAGS)
def test_each_block_public_access_setting_is_evaluated_without_claiming_exposure(flag):
    assert rules.bucket_access("test-bucket", FLAGS) == []
    finding, = rules.bucket_access("test-bucket", {**FLAGS, flag: False})
    assert flag in finding["evidence"] and "Effective public access was not assessed" in finding["evidence"]
    assert finding["severity"] == "MEDIUM"


def test_s3_pagination_and_absent_vs_denied_settings(aws):
    aws.s3.add_response("list_buckets", {"Buckets": [{"Name": "example-a"}], "ContinuationToken": "page2"})
    aws.s3.add_client_error("get_public_access_block", "NoSuchPublicAccessBlockConfiguration", http_status_code=404)
    aws.s3.add_response("get_bucket_versioning", {})
    aws.s3.add_response("list_buckets", {"Buckets": [{"Name": "example-b"}, {"Name": "example-c"}]},
                        {"ContinuationToken": "page2", "MaxBuckets": 100})
    aws.s3.add_client_error("get_public_access_block", "AccessDenied", "private-data", http_status_code=403)
    aws.s3.add_response("get_bucket_versioning", {"Status": "Suspended"})
    aws.s3.add_response("get_public_access_block", {"PublicAccessBlockConfiguration": FLAGS})
    aws.s3.add_response("get_bucket_versioning", {"Status": "Enabled"})
    empty_ec2(aws)
    empty_iam(aws)
    result = aws_checks.collect_aws_checks()
    assert result.checked["S3 Block Public Access"] == 2
    assert result.checked["S3 versioning"] == 3
    assert {(f["resource"], f["rule_id"]) for f in result.findings} == {
        ("s3://example-a", "CIS_AWS_S3_001"), ("s3://example-a", "CIS_AWS_S3_002"),
        ("s3://example-b", "CIS_AWS_S3_002"),
    }
    assert result.errors == ["S3 Block Public Access incomplete — AWS denied access."]
    assert "private-data" not in repr(result)


def test_port_ranges_all_protocols_and_duplicate_groups(aws):
    aws.s3.add_response("list_buckets", {"Buckets": []})
    public_v4 = [{"CidrIp": "0.0.0.0/0"}]
    group = {"GroupId": "sg-example", "IpPermissions": [
        {"IpProtocol": "tcp", "FromPort": 20, "ToPort": 25, "IpRanges": public_v4},
        {"IpProtocol": "6", "FromPort": 22, "ToPort": 22, "IpRanges": public_v4},
        {"IpProtocol": "-1", "Ipv6Ranges": [{"CidrIpv6": "::/0"}]},
    ]}
    aws.ec2.add_response("describe_security_groups", {"SecurityGroups": [group], "NextToken": "page2"})
    aws.ec2.add_response("describe_security_groups", {"SecurityGroups": [group, {
        "GroupId": "sg-other", "IpPermissions": [
            {"IpProtocol": "udp", "FromPort": 22, "ToPort": 22, "IpRanges": public_v4},
            {"IpProtocol": "icmp", "FromPort": 22, "ToPort": 22, "IpRanges": public_v4},
            {"IpProtocol": "tcp", "FromPort": 0, "ToPort": 65535, "IpRanges": [{"CidrIp": "10.0.0.0/8"}]},
            {"IpProtocol": "tcp", "FromPort": 443, "ToPort": 443, "IpRanges": public_v4},
        ],
    }]}, {"NextToken": "page2", "MaxResults": 100})
    aws.ec2.add_response("describe_volumes", {"Volumes": [
        {"VolumeId": "vol-encrypted", "Encrypted": True}, {"VolumeId": "vol-plain", "Encrypted": False},
    ]})
    empty_iam(aws)
    result = aws_checks.collect_aws_checks()
    assert not result.errors
    assert result.checked["Security group ingress"] == result.checked["EBS encryption"] == 2
    ssh, rdp, volume = result.findings
    assert ssh["resource"] == rdp["resource"] == "sg-example"
    assert ssh["rule_id"] == "CIS_AWS_EC2_001" and "0.0.0.0/0, ::/0" in ssh["evidence"]
    assert rdp["rule_id"] == "CIS_AWS_EC2_002" and "::/0" in rdp["evidence"] and "0.0.0.0/0" not in rdp["evidence"]
    assert volume["resource"] == "vol-plain" and volume["rule_id"] == "CIS_AWS_EBS_001"


def test_iam_mfa_checks_console_profiles_only_and_follows_device_pages(aws):
    aws.s3.add_response("list_buckets", {"Buckets": []})
    empty_ec2(aws)
    users = [
        dict(UserName=name, Path="/", UserId=f"user-identifier-{name}", CreateDate=DATE,
             Arn=f"arn:aws:iam::000000000000:user/{name}")
        for name in ("service", "console", "protected", "unknown")
    ]
    aws.iam.add_response("list_users", {"Users": users[:1], "IsTruncated": True, "Marker": "more"})
    aws.iam.add_client_error("get_login_profile", "NoSuchEntity", http_status_code=404)
    aws.iam.add_response("list_users", {"Users": users[1:]}, {"Marker": "more", "MaxItems": 100})
    for name in ("console", "protected", "unknown"):
        aws.iam.add_response("get_login_profile", {"LoginProfile": {"UserName": name, "CreateDate": DATE}})
        if name == "console":
            aws.iam.add_response("list_mfa_devices", {"MFADevices": []})
        elif name == "protected":
            aws.iam.add_response("list_mfa_devices", {"MFADevices": [], "IsTruncated": True, "Marker": "more"})
            aws.iam.add_response("list_mfa_devices", {"MFADevices": [
                {"UserName": name, "SerialNumber": "private-id", "EnableDate": DATE},
            ]}, {"UserName": name, "MaxItems": 100, "Marker": "more"})
        else:
            aws.iam.add_client_error("list_mfa_devices", "AccessDenied", "private-message", http_status_code=403)
    aws.iam.add_response("get_account_summary", {"SummaryMap": {"AccountAccessKeysPresent": 1}})
    result = aws_checks.collect_aws_checks()
    assert result.checked["IAM console MFA"] == 3
    assert result.errors == ["IAM console MFA incomplete — AWS denied access."]
    mfa, root = result.findings
    assert mfa["resource"] == users[1]["Arn"] and mfa["rule_id"] == "CIS_AWS_IAM_001"
    assert root["severity"] == "CRITICAL" and root["rule_id"] == "CIS_AWS_IAM_002"
    assert "private-" not in repr(result)


def test_partial_or_malformed_responses_retain_evidence_and_flag_gaps(aws):
    aws.s3.add_response("list_buckets", {"Buckets": [{"Name": "example"}]})
    aws.s3.add_response("get_public_access_block", {"PublicAccessBlockConfiguration": {"BlockPublicAcls": False}})
    aws.s3.add_client_error("get_bucket_versioning", "NoSuchBucket", http_status_code=404)
    aws.ec2.add_client_error("describe_security_groups", "UnauthorizedOperation")
    aws.ec2.add_response("describe_volumes", {"Volumes": [
        {"VolumeId": "vol-missing-state"}, {"VolumeId": "vol-plain", "Encrypted": False},
    ], "NextToken": "page2"})
    aws.ec2.add_client_error("describe_volumes", "Throttling")
    aws.iam.add_client_error("list_users", "AccessDenied", http_status_code=403)
    aws.iam.add_response("get_account_summary", {"SummaryMap": {}})
    result = aws_checks.collect_aws_checks()
    assert len(result.errors) == 7
    finding, = result.findings
    assert finding["resource"] == "vol-plain" and result.checked["EBS encryption"] == 1
    assert set(finding) == {"rule_id", "finding", "resource", "severity", "evidence", "recommendation"}
