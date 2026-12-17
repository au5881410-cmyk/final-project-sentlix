"use client";

import { API_URL, apiFetch } from "@/lib/api";
import { useCallback, useEffect, useMemo, useState } from "react";
import { SeverityBadge } from "@/components/ui/SeverityBadge";
import { HoverCard } from "@/components/ui/HoverCard";
import {
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";

type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

interface CloudFinding {
  finding: string;
  severity: Severity;
  resource: string;
  rule_id: string;
  evidence: string;
  recommendation: string;
}

interface SavedFinding extends CloudFinding {
  id: string;
  status: "Open" | "Resolved";
}

interface CloudScan {
  status: "complete" | "partial" | "unavailable";
  time: string;
  region: string;
  checked: Record<string, number>;
  errors: string[];
  partial_findings: CloudFinding[];
  last_complete_at: string | null;
  last_complete_region: string | null;
}

interface CSPMData {
  score: number | null;
  counts: Record<Severity, number>;
  findings: SavedFinding[];
  scan: CloudScan | null;
}

interface FindingActions {
  busy: boolean;
  resolving: string | null;
  onResolve: (id: string) => void;
}

function scanTime(value: string) {
  const date = new Date(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`);
  return Number.isNaN(date.getTime())
    ? "Time unavailable"
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export default function CSPMPage() {
  const [data, setData] = useState<CSPMData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [scanning, setScanning] = useState(false);
  const [resolving, setResolving] = useState<string | null>(null);
  const [lastAction, setLastAction] = useState("");
  const busy = scanning || resolving !== null;

  const fetchCSPM = useCallback((signal?: AbortSignal) => {
    return apiFetch(`${API_URL}/api/cspm`, { signal })
      .then((response) => {
        if (!response.ok) throw new Error("Cloud posture request failed");
        return response.json();
      })
      .then((result: CSPMData) => {
        const { scan } = result;
        if (!Array.isArray(result.findings) || !result.counts ||
            (scan && (!scan.checked || !Array.isArray(scan.errors) || !Array.isArray(scan.partial_findings)))) {
          throw new Error("Invalid cloud posture response");
        }
        if (!signal?.aborted) {
          setData(result);
          setError("");
        }
      })
      .catch(() => {
        if (!signal?.aborted) setError("Could not load cloud posture. Saved results may be out of date.");
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchCSPM(controller.signal);
    return () => controller.abort();
  }, [fetchCSPM]);

  async function handleScan() {
    setScanning(true);
    setLastAction("");
    setError("");
    try {
      const response = await apiFetch(`${API_URL}/api/cspm/scan`, { method: "POST" });
      const result: { status: CloudScan["status"]; message: string } | { detail: string } = await response.json();
      if (!response.ok || "detail" in result) {
        setError("detail" in result && typeof result.detail === "string" ? result.detail : "Could not run the AWS scan.");
        return;
      }
      setLastAction(result.message);
      await fetchCSPM();
    } catch {
      setError("Could not confirm the AWS scan outcome. Refresh to check the latest results.");
    } finally {
      setScanning(false);
    }
  }

  async function handleResolve(findingId: string) {
    setResolving(findingId);
    setLastAction("");
    setError("");
    try {
      const response = await apiFetch(`${API_URL}/api/cspm/remediate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ finding_id: findingId }),
      });
      const result: { status: "success" | "error" } = await response.json();
      if (!response.ok || result.status !== "success") throw new Error("Resolution failed");
      setLastAction("Marked resolved in SentinelX. AWS settings are unchanged. A new scan can reopen this finding.");
      await fetchCSPM();
    } catch {
      setError("Could not mark this finding resolved. Refresh the findings and try again.");
    } finally {
      setResolving(null);
    }
  }

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto space-y-5" role="status" aria-label="Loading CSPM posture">
        <div className="ds-panel h-16 animate-pulse" />
        <div className="ds-panel h-28 animate-pulse" />
        <div className="ds-panel h-72 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-panel pb-12">
      <header className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="ds-page-heading">Cloud Security Posture Management</h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Review read-only AWS configuration checks and track findings in SentinelX.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleScan}
          disabled={busy || !data}
          className="ds-button ds-button-primary shrink-0 self-start"
        >
          <RefreshCw className={`size-3.5 ${scanning ? "animate-spin" : ""}`} aria-hidden="true" />
          <span>{scanning ? "Checking AWS…" : "Run AWS scan"}</span>
        </button>
      </header>

      {error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/25 bg-destructive/5 p-4 text-xs text-critical-foreground">
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button
            type="button"
            onClick={() => { setLoading(true); void fetchCSPM(); }}
            disabled={busy}
            className="ds-button ds-button-quiet"
          >
            Refresh results
          </button>
        </div>
      )}

      {lastAction && (
        <div role="status" className="flex items-center justify-between gap-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-xs">
          <span className="[overflow-wrap:anywhere]">{lastAction}</span>
          <button type="button" aria-label="Dismiss status message" onClick={() => setLastAction("")}
            className="grid size-8 shrink-0 place-items-center rounded-md text-primary hover:bg-primary/10">
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {data && <ScanResults data={data} actions={{ busy, resolving, onResolve: handleResolve }} />}
    </div>
  );
}

function ScanResults({ data, actions }: { data: CSPMData; actions: FindingActions }) {
  const { scan, score, findings, counts } = data;
  const hasCompleteScan = score != null && !!scan?.last_complete_at;
  return (
    <>
      {scan && (
        <section className="ds-panel space-y-3 p-panel" aria-labelledby="latest-scan" aria-live="polite">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="latest-scan" className="flex items-center gap-2 text-sm font-bold">
              {scan.status === "complete" ? (
                <CheckCircle2 className="size-4 text-success-foreground" aria-hidden="true" />
              ) : (
                <AlertCircle className="size-4 text-warning-foreground" aria-hidden="true" />
              )}
              {{ complete: "Scan complete", partial: "Partial scan", unavailable: "Scan unavailable" }[scan.status]}
            </h2>
            <p className="text-xs text-muted-foreground">
              {scan.region && `${scan.region} · `}<time dateTime={scan.time}>{scanTime(scan.time)}</time>
            </p>
          </div>
          {scan.errors.length > 0 && (
            <ul className="list-disc space-y-1 rounded-lg border border-warning/25 bg-warning/5 p-3 pl-7 text-xs leading-relaxed text-warning-foreground [overflow-wrap:anywhere]">
              {scan.errors.map((message, index) => <li key={index}>{message}</li>)}
            </ul>
          )}
          {Object.keys(scan.checked).length > 0 && (
            <div>
              <h3 className="mb-2 text-xs font-medium text-muted-foreground">Completed assessments by control</h3>
              <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {Object.entries(scan.checked).map(([control, checked]) => (
                  <div key={control} className="flex items-center justify-between gap-3 rounded-md bg-muted px-3 py-2 text-xs">
                    <dt>{control}</dt>
                    <dd className="font-mono font-bold tabular-nums">{checked}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          {scan.status === "partial" && (
            <p className="text-xs leading-relaxed text-muted-foreground">
              {scan.partial_findings.length === 0 && "The checks that finished recorded no findings. "}
              Partial results are excluded from the posture score and open counts.
            </p>
          )}
        </section>
      )}

      {scan && scan.partial_findings.length > 0 && (
        <FindingList title="Partial scan findings" findings={scan.partial_findings} />
      )}

      {hasCompleteScan ? (
        <section aria-labelledby="posture-summary" className="space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="posture-summary" className="text-sm font-bold">Open findings from the last complete scan</h2>
            {scan.status !== "complete" && scan.last_complete_at && (
              <p className="text-xs text-muted-foreground">
                {scan.last_complete_region && `${scan.last_complete_region} · `}
                <time dateTime={scan.last_complete_at}>{scanTime(scan.last_complete_at)}</time>
              </p>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-6">
            <div className="ds-panel col-span-2 p-4 sm:col-span-4 xl:col-span-2">
              <dt className="mb-1 text-xs font-semibold text-muted-foreground">Posture score</dt>
              <dd className="font-mono text-3xl font-bold text-foreground tabular-nums">
                {score}<span className="text-base text-muted-foreground font-normal">/100</span>
              </dd>
            </div>
            <SeverityCard label="Critical" count={counts.CRITICAL} tone="text-critical-foreground" />
            <SeverityCard label="High" count={counts.HIGH} tone="text-warning-foreground" />
            <SeverityCard label="Medium" count={counts.MEDIUM} tone="text-primary" />
            <SeverityCard label="Low" count={counts.LOW} tone="text-foreground" />
          </dl>
        </section>
      ) : (
        <p className="ds-panel p-panel text-sm text-muted-foreground">
          {scan ? "No complete scan yet." : "Run an AWS scan to check the configured account."} A complete scan is required for a posture score.
        </p>
      )}

      {(hasCompleteScan || findings.length > 0) && (
        <FindingList
          title={hasCompleteScan ? "Policy findings" : "Unverified legacy records"}
          findings={findings}
          actions={hasCompleteScan ? actions : undefined}
        />
      )}
    </>
  );
}

const PAGE_SIZE = 10;

function filterFindings(findings: (SavedFinding | CloudFinding)[], search: string, status: string) {
  const query = search.trim().toLowerCase();
  return findings.filter((item) => {
    const itemStatus = "status" in item ? item.status : "";
    return (status === "ALL" || itemStatus === status) &&
      (!query || [item.finding, item.rule_id, item.resource, item.severity, itemStatus, item.evidence, item.recommendation]
        .some((value) => value?.toLowerCase().includes(query)));
  });
}

function FindingList({ title, findings, actions }: {
  title: string;
  findings: (SavedFinding | CloudFinding)[];
  actions?: FindingActions;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const hasStatus = findings.length > 0 && "status" in findings[0];
  const filtered = useMemo(() => filterFindings(findings, search, status), [findings, search, status]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const rows = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return (
    <HoverCard ariaLabel={title}>
      <div className="space-y-2 border-b border-border p-control sm:p-panel">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
            {title}
            <span role="status" className="rounded border border-border bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground tabular-nums">
              {filtered.length} of {findings.length}
            </span>
          </h2>
          {findings.length > 0 && (
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                <input
                  type="search"
                  aria-label={`Search ${title.toLowerCase()}`}
                  placeholder="Search rules or evidence"
                  value={search}
                  onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                  className="ds-input pl-9"
                />
              </div>
              {hasStatus && (
                <select
                  aria-label={`Filter ${title.toLowerCase()} by status`}
                  value={status}
                  onChange={(event) => { setStatus(event.target.value); setPage(1); }}
                  className="ds-input w-full sm:w-auto"
                >
                  <option value="ALL">All statuses</option>
                  <option value="Open">Open</option>
                  <option value="Resolved">Resolved</option>
                </select>
              )}
            </div>
          )}
        </div>
        {actions && findings.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Marking a finding resolved only updates SentinelX. A scan can reopen it if the AWS configuration still triggers the rule.
          </p>
        )}
      </div>
      <ul className="divide-y divide-border">
        {rows.map((item) => (
          <li key={"id" in item ? item.id : `${item.rule_id}:${item.resource}`}
            className="flex flex-col items-start justify-between gap-3 p-control sm:flex-row sm:p-panel">
            <div className="min-w-0 max-w-full space-y-1 [overflow-wrap:anywhere]">
              <div className="flex flex-wrap items-center gap-2">
                <SeverityBadge severity={item.severity} />
                {"status" in item && <span className="text-xs font-semibold text-muted-foreground">{item.status}</span>}
                <span className="font-mono text-xs text-muted-foreground">{item.rule_id}</span>
              </div>
              <h3 className="text-sm font-semibold">{item.finding}</h3>
              <p className="font-mono text-xs text-muted-foreground">{item.resource}</p>
              {(item.evidence || item.recommendation) && (
                <details className="text-xs leading-relaxed">
                  <summary className="w-fit cursor-pointer py-2 font-semibold text-primary">Evidence and recommendation</summary>
                  {item.evidence && <p><strong>Evidence</strong> · {item.evidence}</p>}
                  {item.recommendation && <p className="mt-1"><strong>Recommendation</strong> · {item.recommendation}</p>}
                </details>
              )}
            </div>
            {actions && "id" in item && item.status === "Open" && (
              <button
                type="button"
                aria-label={`Mark resolved in SentinelX for ${item.rule_id} on ${item.resource}`}
                onClick={() => actions.onResolve(item.id)}
                disabled={actions.busy}
                className="ds-button ds-button-secondary shrink-0"
              >
                <CheckCircle2 className="size-3.5" aria-hidden="true" />
                {actions.resolving === item.id ? "Updating…" : "Mark resolved"}
              </button>
            )}
          </li>
        ))}
      </ul>
      {rows.length === 0 && (
        <p className="p-panel text-center text-sm text-muted-foreground">
          {findings.length ? "No findings match your filters." : "The last complete scan recorded no policy findings."}
        </p>
      )}
      {pageCount > 1 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border p-control">
          <button type="button" className="ds-button ds-button-quiet" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>
            Previous
          </button>
          <span role="status" className="text-xs text-muted-foreground">Page {currentPage} of {pageCount}</span>
          <button type="button" className="ds-button ds-button-quiet" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}>
            Next
          </button>
        </div>
      )}
    </HoverCard>
  );
}

function SeverityCard({ label, count, tone }: { label: string; count: number; tone: string }) {
  return (
    <div className="ds-panel min-w-0 space-y-1 p-control sm:p-panel">
      <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
      <dd className={`font-mono text-2xl font-semibold tabular-nums ${tone}`}>{count}</dd>
    </div>
  );
}
