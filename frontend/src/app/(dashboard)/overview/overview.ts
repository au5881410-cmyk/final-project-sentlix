export interface OverviewData {
  generated_at?: string;
  stats: {
    threats: number;
    open_threats?: number;
    threats_24h?: number;
    critical: number;
    open_critical?: number;
    risk_score: number;
    cloud_security_score: number | null;
    active_alerts?: number;
    open_audit_findings?: number;
    pipeline_pass_rate?: number | null;
  };
  posture?: {
    grade: "A" | "B" | "C" | "D" | "F";
    label: string;
    breakdown: {
      threat_risk: number;
      cloud_risk: number;
      audit_risk: number;
      iam_risk: number;
      infra_risk: number;
    };
    top_assets: { name: string; score: number }[];
  };
  trends: {
    threats: { direction: string; value: string; current?: number; previous?: number };
    critical: { direction: string; value: string; current?: number; previous?: number };
    cloud_security_score: { direction: string; value: string; current?: number; previous?: number };
  };
  threat_distribution: { label: string; count: number }[];
  severity_distribution?: { name: string; key: string; value: number }[];
  timeline?: {
    date: string;
    label: string;
    critical: number;
    high: number;
    medium: number;
    low: number;
    total: number;
  }[];
  top_sources?: {
    source: string;
    count: number;
    max_severity: string;
    last_seen: string;
    types: string[];
    simulated: boolean;
  }[];
  cspm?: {
    score: number | null;
    scan_status: "complete" | "partial" | "unavailable" | null;
    total: number;
    open: number;
    resolved: number;
    by_severity: Record<string, number>;
    last_scan: string | null;
    top_open: { id: string; finding: string; resource: string; severity: string }[];
  };
  alerts?: {
    active: number;
    total: number;
    by_severity: Record<string, number>;
    recent: {
      id: string;
      title: string;
      severity: string;
      source: string;
      message: string;
      status: string;
      time: string;
    }[];
  };
  audit?: {
    open: number;
    total: number;
    by_severity: Record<string, number>;
    latest_report: { id: string; target: string; time: string; completed_stages: number } | null;
    top_open: { id: string; title: string; target: string; severity: string }[];
  };
  pipeline?: {
    total: number;
    passed: number;
    failed: number;
    pass_rate: number | null;
    recent: { id: string; commit_sha: string; branch: string; developer: string; status: string; time: string }[];
  };
  system?: {
    cpu_usage: number;
    memory_usage: number;
    api_latency: number;
    network_rx?: number;
    network_tx?: number;
    time: string;
  } | null;
  ai?: {
    configured: boolean;
    provider?: string;
    engine: string;
  };
  recent_events: {
    id: string;
    time: string;
    timestamp?: string;
    type: string;
    source: string;
    destination?: string | null;
    confidence?: number | null;
    severity: string;
    status: string;
    simulated: boolean;
  }[];
  risk_trend: { date: string; score: number }[];
}
