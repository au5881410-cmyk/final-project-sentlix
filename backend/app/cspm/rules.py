"""Evaluate read-only AWS configuration evidence without making network calls."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Rule:
    rule_id: str
    title: str
    severity: str
    recommendation: str

    def finding(self, resource: str, evidence: str) -> dict[str, str]:
        return {
            "rule_id": self.rule_id, "finding": self.title, "resource": resource,
            "severity": self.severity, "evidence": evidence, "recommendation": self.recommendation,
        }


S3_BLOCK = Rule(
    "CIS_AWS_S3_001", "S3 bucket has incomplete Block Public Access settings", "MEDIUM",
    "Review account and organization controls. Enable all four bucket settings unless public access is intentional.",
)
S3_VERSIONING = Rule(
    "CIS_AWS_S3_002", "S3 bucket versioning is off or suspended", "LOW",
    "Review recovery needs and lifecycle costs before enabling versioning.",
)
ADMIN_PORTS = {
    22: Rule(
        "CIS_AWS_EC2_001", "Security group allows unrestricted TCP ingress on port 22 (SSH)", "HIGH",
        "Restrict SSH ingress to trusted sources or use a managed session service.",
    ),
    3389: Rule(
        "CIS_AWS_EC2_002", "Security group allows unrestricted TCP ingress on port 3389 (RDP)", "HIGH",
        "Restrict RDP ingress to trusted sources or a private gateway.",
    ),
}
EBS_ENCRYPTION = Rule(
    "CIS_AWS_EBS_001", "EBS volume is unencrypted", "MEDIUM",
    "Plan migration to an encrypted volume and enable default EBS encryption for new volumes.",
)
CONSOLE_MFA = Rule(
    "CIS_AWS_IAM_001", "IAM console user has no registered MFA device", "HIGH",
    "Register MFA for this user or remove unneeded console access.",
)
ROOT_KEYS = Rule(
    "CIS_AWS_IAM_002", "AWS root user has access keys", "CRITICAL",
    "Review key usage, move workloads to roles and retire root access keys.",
)


def bucket_access(bucket: str, settings: dict | None) -> list[dict[str, str]]:
    # None means AWS specifically returned NoSuchPublicAccessBlockConfiguration.
    if settings is None:
        detail = "S3 reports no bucket-level Block Public Access configuration."
    else:
        flags = ("BlockPublicAcls", "IgnorePublicAcls", "BlockPublicPolicy", "RestrictPublicBuckets")
        if not isinstance(settings, dict) or any(type(settings.get(k)) is not bool for k in flags):
            raise ValueError("Incomplete public access settings")
        disabled = [flag for flag in flags if not settings[flag]]
        if not disabled:
            return []
        detail = f"The bucket has {', '.join(disabled)} turned off."
    return [S3_BLOCK.finding(f"s3://{bucket}", detail + " Effective public access was not assessed.")]


def bucket_versioning(bucket: str, response: dict) -> list[dict[str, str]]:
    if response.get("Status") == "Enabled":
        return []
    if "Status" not in response:
        evidence = "S3 returned no versioning status because versioning has never been enabled."
    elif response["Status"] == "Suspended":
        evidence = "S3 returned a versioning status of Suspended."
    else:
        raise ValueError("Unknown versioning state")
    return [S3_VERSIONING.finding(f"s3://{bucket}", evidence)]


def security_group(group: dict) -> list[dict[str, str]]:
    """Aggregate all matching IPv4/IPv6 rules once per group and administrative port."""
    sources = {port: set() for port in ADMIN_PORTS}
    if not isinstance(group["IpPermissions"], list):
        raise ValueError("Missing security group permissions")
    for permission in group["IpPermissions"]:
        protocol = permission["IpProtocol"]
        if protocol == "-1":
            start, end = 0, 65535
        elif protocol in ("tcp", "6"):
            start, end = permission["FromPort"], permission["ToPort"]
            if type(start) is not int or type(end) is not int or not 0 <= start <= end <= 65535:
                raise ValueError("Invalid TCP port range")
        else:
            continue
        for field, key, cidr in (("IpRanges", "CidrIp", "0.0.0.0/0"), ("Ipv6Ranges", "CidrIpv6", "::/0")):
            if any(item[key] == cidr for item in permission.get(field, [])):
                for port in ADMIN_PORTS:
                    if start <= port <= end:
                        sources[port].add(cidr)
    return [
        rule.finding(group["GroupId"], f"TCP port {port} is allowed from {', '.join(sorted(sources[port]))}.")
        for port, rule in ADMIN_PORTS.items() if sources[port]
    ]


def volume_encryption(volume: dict) -> list[dict[str, str]]:
    if type(volume.get("Encrypted")) is not bool:
        raise ValueError("Missing EBS encryption state")
    if volume["Encrypted"]:
        return []
    return [EBS_ENCRYPTION.finding(volume["VolumeId"], "EC2 reports Encrypted=false for this volume.")]


def root_keys(summary: dict) -> list[dict[str, str]]:
    present = summary["SummaryMap"]["AccountAccessKeysPresent"]
    if type(present) is not int or present < 0:
        raise ValueError("Invalid IAM account summary")
    if present == 0:
        return []
    return [ROOT_KEYS.finding("AWS account root user", f"IAM reports AccountAccessKeysPresent={present}.")]
