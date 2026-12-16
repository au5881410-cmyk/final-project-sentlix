"use client";

import { API_URL, apiFetch as fetch } from "@/lib/api";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DataTable } from "@/components/ui/DataTable";
import { SeverityBadge } from "@/components/ui/SeverityBadge";
import { HoverCard } from "@/components/ui/HoverCard";
import {
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  Terminal,
  Wrench,
  X,
} from "lucide-react";

interface CSPMFindingData {
  id: string;
  finding: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  resource: string;
  rule_id: string;
  status: string;
}

interface CSPMData {
  score: number;
  counts: {
    CRITICAL: number;
    HIGH: number;
    MEDIUM: number;
    LOW: number;
  };
  findings: CSPMFindingData[];
}

export default function CSPMPage() {
  const [data, setData] = useState<CSPMData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);
  const [remediatingId, setRemediatingId] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const fetchCSPM = useCallback(() => {
    fetch(`${API_URL}/api/cspm`)
      .then((res) => {
        if (!res.ok) throw new Error("Failed to fetch CSPM posture");
        return res.json();
      })
      .then((json) => {
        setData(json);
        setError("");
      })
      .catch(() => {
        setError("Could not load CSPM posture data. Check the backend connection.");
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  const handleRetry = () => {
    setError("");
    setLoading(true);
    fetchCSPM();
  };

  useEffect(() => {
    fetchCSPM();
  }, [fetchCSPM]);

  const handleScan = () => {
    setScanning(true);
    setLastAction(null);
    fetch(`${API_URL}/api/cspm/scan`, { method: "POST" })
      .then((res) => {
        if (!res.ok) throw new Error("Scan failed");
        fetchCSPM();
        setLastAction("Full CIS compliance scan completed across all cloud assets.");
      })
      .catch(() => {
        setError("Compliance scan failed. Please try again.");
      })
      .finally(() => {
        setScanning(false);
      });
  };

  const handleRemediate = (findingId: string) => {
    setRemediatingId(findingId);
    fetch(`${API_URL}/api/cspm/remediate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ finding_id: findingId }),
    })
      .then((res) => res.json())
      .then((res) => {
        if (res.status === "success") {
          setLastAction(`Remediation applied to ${findingId}. Command executed: ${res.executed_command}`);
          fetchCSPM();
        }
      })
      .catch(() => {
        setError(`Could not remediate finding ${findingId}.`);
      })
      .finally(() => {
        setRemediatingId(null);
      });
  };

  const filteredFindings = useMemo(() => {
    if (!data) return [];
    const q = searchQuery.trim().toLowerCase();
    return data.findings.filter((item) => {
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "Resolved" ? item.status === "Resolved" : item.status !== "Resolved");
      const matchesQuery =
        !q ||
        [item.finding, item.rule_id, item.resource, item.severity, item.status].some((v) =>
          (v || "").toLowerCase().includes(q)
        );
      return matchesStatus && matchesQuery;
    });
  }, [data, searchQuery, statusFilter]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto space-y-5" role="status" aria-label="Loading CSPM posture">
        <div className="ds-panel h-16 animate-pulse" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="ds-panel h-28 animate-pulse" />
          ))}
        </div>
        <div className="ds-panel h-72 animate-pulse" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-7xl mx-auto">
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/25 bg-destructive/5 p-4 text-xs text-critical-foreground">
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {error || "CSPM data is currently unavailable."}
          </span>
          <button type="button" onClick={handleRetry} className="ds-button ds-button-quiet">
            Retry
          </button>
        </div>
      </div>
    );
  }

  const getScoreBadge = (score: number) => {
    if (score >= 80) return { text: "Compliant", color: "bg-success/5 text-success-foreground border-success/25" };
    if (score >= 60) return { text: "Needs attention", color: "bg-warning/5 text-warning-foreground border-warning/25" };
    return { text: "Critical drift", color: "bg-destructive/5 text-critical-foreground border-destructive/25" };
  };

  const badge = getScoreBadge(data.score);

  return (
    <div className="max-w-7xl mx-auto space-y-panel pb-12">
      <header className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="ds-page-heading">
              Cloud Security Posture Management
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Track CIS benchmark results and remediate cloud configuration issues.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium text-muted-foreground">
            <Server className="size-3.5 text-primary" aria-hidden="true" />
            AWS Production
          </span>
          <button
            type="button"
            onClick={handleScan}
            disabled={scanning}
            className="ds-button ds-button-primary"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanning ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>{scanning ? "Evaluating rules…" : "Run compliance scan"}</span>
          </button>
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-lg border border-destructive/25 bg-destructive/5 px-4 py-3 text-xs text-critical-foreground flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {lastAction && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-start justify-between gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs text-foreground"
        >
          <div className="flex items-start gap-2 min-w-0">
            <Terminal className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
            <div className="[overflow-wrap:anywhere]">{lastAction}</div>
          </div>
          <button
            type="button"
            aria-label="Dismiss status message"
            onClick={() => setLastAction(null)}
            className="grid size-7 shrink-0 place-items-center rounded-md text-primary transition-colors hover:bg-primary/10"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div role="group" aria-label="Filter policy findings" className="ds-panel p-control sm:p-panel">
        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
          <div className="relative w-full sm:w-56">
            <Search
              className="pointer-events-none w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search CSPM findings"
              placeholder="Filter rule, resource..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="ds-input w-full pl-9 pr-10 [&::-webkit-search-cancel-button]:hidden"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery("")}
                className="absolute inset-y-1 right-1 grid w-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter CSPM findings by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="ds-input max-w-full"
          >
            <option value="ALL">All statuses</option>
            <option value="Open">Open</option>
            <option value="Resolved">Resolved</option>
          </select>
        </div>
      </div>

      <dl aria-label="Cloud security posture metrics" className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6">
        <div className="ds-panel col-span-2 p-4 sm:col-span-4 xl:col-span-2">
          <dt className="mb-1 text-xs font-semibold text-muted-foreground">Posture score</dt>
          <dd className="font-mono text-3xl font-bold text-foreground tabular-nums">
            {data.score}
            <span className="text-base text-muted-foreground font-normal">/100</span>
          </dd>
          <dd className={`mt-2 inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.color}`}>
            {badge.text}
          </dd>
        </div>
        <SeverityCard label="Critical" count={data.counts.CRITICAL} tone="text-critical-foreground" />
        <SeverityCard label="High" count={data.counts.HIGH} tone="text-warning-foreground" />
        <SeverityCard label="Medium" count={data.counts.MEDIUM} tone="text-primary" />
        <SeverityCard label="Low" count={data.counts.LOW} tone="text-foreground" />
      </dl>

      <HoverCard ariaLabelledBy="policy-findings-heading">
        <div className="border-b border-border p-control sm:p-panel">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <h2 id="policy-findings-heading" className="text-sm font-semibold">Policy findings</h2>
            <span role="status" className="rounded border border-border bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground tabular-nums">
              {filteredFindings.length} of {data.findings.length}
            </span>
          </div>

        </div>

        <DataTable
          data={filteredFindings}
          keyExtractor={(row) => row.id}
          emptyMessage={data.findings.length ? "No policy findings match your filters." : "No policy findings recorded."}
          columns={[
            {
              header: "Finding & Rule",
              accessor: (row) => (
                <div>
                  <div className="font-semibold text-xs sm:text-sm text-foreground">{row.finding}</div>
                  <div className="text-[11px] font-mono text-muted-foreground">{row.rule_id}</div>
                </div>
              ),
            },
            { header: "Severity", accessor: (row) => <SeverityBadge severity={row.severity} /> },
            {
              header: "Resource Target",
              accessor: (row) => (
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-muted border border-border text-foreground whitespace-nowrap">
                  {row.resource}
                </span>
              ),
            },
            {
              header: "Status",
              accessor: (row) =>
                row.status === "Resolved" ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-success-foreground bg-success/5 px-2.5 py-0.5 rounded-full border border-success/25 whitespace-nowrap">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    Resolved
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-critical-foreground bg-destructive/5 px-2.5 py-0.5 rounded-full border border-destructive/25 whitespace-nowrap">
                    <AlertCircle className="w-3 h-3" aria-hidden="true" />
                    Open
                  </span>
                ),
            },
            {
              header: "Remediation",
              accessor: (row) =>
                row.status === "Resolved" ? (
                  <span className="text-xs text-muted-foreground font-medium">Remediated</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleRemediate(row.id)}
                    disabled={remediatingId === row.id}
                    className="ds-button ds-button-secondary whitespace-nowrap"
                  >
                    <Wrench className="size-3.5" aria-hidden="true" />
                    <span>{remediatingId === row.id ? "Applying…" : "Auto-fix"}</span>
                  </button>
                ),
            },
          ]}
        />
      </HoverCard>
    </div>
  );
}

function SeverityCard({
  label,
  count,
  tone,
}: {
  label: string;
  count: number;
  tone: string;
}) {
  return (
    <div className="ds-panel min-w-0 space-y-1 p-control sm:p-panel">
      <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
      <dd className={`font-mono text-2xl font-semibold tabular-nums ${tone}`}>{count}</dd>
    </div>
  );
}
