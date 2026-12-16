"use client";

import { API_URL, apiFetch as fetch } from "@/lib/api";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DataTable } from "@/components/ui/DataTable";
import { SeverityBadge } from "@/components/ui/SeverityBadge";
import { HoverCard, type HoverAccent } from "@/components/ui/HoverCard";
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
        <div className="h-16 rounded-lg bg-white border border-border animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <div key={n} className="h-28 rounded-lg bg-white border border-border animate-pulse" />
          ))}
        </div>
        <div className="h-72 rounded-lg bg-white border border-border animate-pulse" />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="max-w-7xl mx-auto">
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-5 text-xs text-red-800 flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {error || "CSPM data is currently unavailable."}
          </span>
          <button type="button" onClick={handleRetry} className="font-semibold underline">
            Retry
          </button>
        </div>
      </div>
    );
  }

  const getScoreBadge = (score: number) => {
    if (score >= 80) return { text: "Compliant", color: "bg-emerald-50 text-emerald-700 border-emerald-200", accent: "emerald" as HoverAccent };
    if (score >= 60) return { text: "Needs Attention", color: "bg-amber-50 text-amber-800 border-amber-200", accent: "amber" as HoverAccent };
    return { text: "Critical Drift", color: "bg-red-50 text-red-700 border-red-200", accent: "rose" as HoverAccent };
  };

  const badge = getScoreBadge(data.score);

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-12">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-4">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 border border-emerald-200 flex items-center justify-center text-emerald-700 shrink-0">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">
              Cloud Security Posture Management
            </h1>
            <p className="text-xs text-muted mt-0.5">
              Continuous CIS benchmark verification and automated cloud misconfiguration remediation
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-border rounded-md bg-white text-slate-700">
            <Server className="w-3.5 h-3.5 text-orange-600" aria-hidden="true" />
            AWS (Production)
          </span>
          <button
            type="button"
            onClick={handleScan}
            disabled={scanning}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-primary text-white rounded-md hover:bg-blue-700 transition-colors shadow-xs disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanning ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>{scanning ? "Evaluating Rules..." : "Run Compliance Scan"}</span>
          </button>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {lastAction && (
        <div
          role="status"
          aria-live="polite"
          className="p-3 bg-blue-50 border border-blue-200 text-blue-900 rounded-lg text-xs flex items-start justify-between gap-2"
        >
          <div className="flex items-start gap-2 min-w-0">
            <Terminal className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="font-mono break-all">{lastAction}</div>
          </div>
          <button
            type="button"
            aria-label="Dismiss status message"
            onClick={() => setLastAction(null)}
            className="text-blue-700 hover:text-blue-900 shrink-0"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <HoverCard accent={badge.accent} className="lg:col-span-1 p-5 text-center">
          <div className="flex flex-col items-center justify-center h-full">
            <div className="text-[11px] font-semibold text-muted uppercase tracking-wider mb-1.5">Posture Score</div>
            <div className="text-4xl font-bold font-mono tabular-nums text-foreground">
              {data.score}
              <span className="text-base text-muted font-normal">/100</span>
            </div>
            <span className={`mt-2 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${badge.color}`}>
              {badge.text}
            </span>
          </div>
        </HoverCard>

        <div className="lg:col-span-4 grid grid-cols-2 md:grid-cols-4 gap-4">
          <SeverityCard label="Critical" count={data.counts.CRITICAL} accent="rose" tone="text-red-700" />
          <SeverityCard label="High" count={data.counts.HIGH} accent="amber" tone="text-amber-800" />
          <SeverityCard label="Medium" count={data.counts.MEDIUM} accent="blue" tone="text-blue-700" />
          <SeverityCard label="Low" count={data.counts.LOW} accent="indigo" tone="text-slate-700" />
        </div>
      </div>

      <HoverCard accent="emerald">
        <div className="px-5 py-3.5 border-b border-border flex flex-col md:flex-row md:items-center justify-between gap-3 bg-slate-50/60">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-foreground truncate">
              Active Policy Violations & Misconfigurations
            </h2>
            <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 border border-border text-slate-700 tabular-nums shrink-0">
              {filteredFindings.length} / {data.findings.length}
            </span>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search
                className="pointer-events-none w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search CSPM findings"
                placeholder="Filter rule, resource..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-8 py-1.5 text-xs bg-white border border-border rounded-md text-foreground placeholder:text-slate-400 focus:outline-none focus:border-primary transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>

            <select
              aria-label="Filter CSPM findings by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs bg-white border border-border rounded-md px-2.5 py-1.5 text-slate-700 focus:outline-none focus:border-primary"
            >
              <option value="ALL">All statuses</option>
              <option value="Open">Open</option>
              <option value="Resolved">Resolved</option>
            </select>
          </div>
        </div>

        <DataTable
          data={filteredFindings}
          keyExtractor={(row) => row.id}
          emptyMessage="No policy violations match your active filters."
          columns={[
            {
              header: "Finding & Rule",
              accessor: (row) => (
                <div>
                  <div className="font-semibold text-xs sm:text-sm text-foreground">{row.finding}</div>
                  <div className="text-[11px] font-mono text-muted">{row.rule_id}</div>
                </div>
              ),
            },
            { header: "Severity", accessor: (row) => <SeverityBadge severity={row.severity} /> },
            {
              header: "Resource Target",
              accessor: (row) => (
                <span className="font-mono text-xs px-2 py-0.5 rounded bg-slate-100 border border-border text-slate-800 whitespace-nowrap">
                  {row.resource}
                </span>
              ),
            },
            {
              header: "Status",
              accessor: (row) =>
                row.status === "Resolved" ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 whitespace-nowrap">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    Resolved
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 bg-rose-50 px-2.5 py-0.5 rounded-full border border-rose-200 whitespace-nowrap">
                    <AlertCircle className="w-3 h-3" aria-hidden="true" />
                    Open
                  </span>
                ),
            },
            {
              header: "Remediation",
              accessor: (row) =>
                row.status === "Resolved" ? (
                  <span className="text-xs text-muted font-medium">Remediated</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleRemediate(row.id)}
                    disabled={remediatingId === row.id}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-md transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    <Wrench className={`w-3 h-3 ${remediatingId === row.id ? "animate-spin" : ""}`} aria-hidden="true" />
                    <span>{remediatingId === row.id ? "Applying..." : "Auto-Fix"}</span>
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
  accent,
  tone,
}: {
  label: string;
  count: number;
  accent: HoverAccent;
  tone: string;
}) {
  return (
    <HoverCard accent={accent} className="p-4">
      <div className="flex flex-col justify-between h-full">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-muted">{label}</div>
        <div className={`text-3xl font-bold font-mono tabular-nums mt-2 ${tone}`}>{count}</div>
        <div className="text-[11px] text-muted mt-1">Policy checks</div>
      </div>
    </HoverCard>
  );
}
