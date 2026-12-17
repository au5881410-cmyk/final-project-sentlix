"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  CircleDot,
  ClipboardList,
  Globe,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";

export interface AuditFinding {
  id: string;
  run_id: string;
  time: string;
  target: string;
  title: string;
  severity: string;
  evidence: string;
  recommendation: string;
  status: string;
}

const severityStyles: Record<string, string> = {
  CRITICAL: "border-red-200 bg-red-50 text-red-700",
  HIGH: "border-amber-200 bg-amber-50 text-amber-800",
  MEDIUM: "border-blue-200 bg-blue-50 text-blue-700",
  LOW: "border-slate-200 bg-slate-100 text-foreground",
  INFO: "border-slate-200 bg-background text-muted-foreground",
};

function formatTime(value: string) {
  if (!value) return "Time unavailable";
  const timestamp = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`;
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime())
    ? "Time unavailable"
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function filterAuditFindings(findings: AuditFinding[], search: string, status: string, severity: string) {
  const query = search.trim().toLowerCase();
  return findings.filter(
    (finding) =>
      (status === "All" || finding.status === status) &&
      (severity === "All" || finding.severity.toUpperCase() === severity) &&
      [finding.title, finding.target, finding.evidence, finding.recommendation, finding.run_id].some((value) =>
        (value || "").toLowerCase().includes(query)
      )
  );
}

const PAGE_SIZE = 6;

export function AuditObservations({
  findings,
  loading,
  loadError,
  onRetry,
  onResolve,
  onOpenSiteLens,
  runId,
  currentRunOnly,
  onScopeChange,
  defaultOpen = false,
}: {
  findings: AuditFinding[];
  loading: boolean;
  loadError: boolean;
  onRetry: () => void | Promise<void>;
  onResolve: (finding: AuditFinding) => Promise<number>;
  onOpenSiteLens?: () => void;
  runId?: string | null;
  currentRunOnly?: boolean;
  onScopeChange?: (current: boolean) => void;
  defaultOpen?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [severity, setSeverity] = useState("All");
  const [page, setPage] = useState(1);
  const [refreshing, setRefreshing] = useState(false);
  const [resolving, setResolving] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string; findingId: string } | null>(null);

  const openCount = findings.filter((finding) => finding.status === "Open").length;
  const resolvedCount = findings.filter((finding) => finding.status === "Resolved").length;
  const filtered = filterAuditFindings(findings, search, status, severity);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visibleFindings = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  async function refreshFindings() {
    setRefreshing(true);
    try {
      await onRetry();
    } finally {
      setRefreshing(false);
    }
  }

  async function handleResolve(finding: AuditFinding) {
    setResolving(finding.id);
    setMessage(null);
    try {
      const count = await onResolve(finding);
      setMessage({
        type: "success",
        text: `${count} matching ${count === 1 ? "observation" : "observations"} marked resolved for this target.`,
        findingId: finding.id,
      });
    } catch {
      setMessage({
        type: "error",
        text: "Could not resolve this observation. Please try again.",
        findingId: finding.id,
      });
    } finally {
      setResolving(null);
    }
  }

  return (
    <div className="ds-panel">
      <details open={defaultOpen || undefined} className="group/obs">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-muted transition-colors focus-visible:-outline-offset-2 marker:content-none [&::-webkit-details-marker]:hidden">
        <div className="flex items-center gap-3 min-w-0">
          <ClipboardList className="h-4 w-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0">
            <span className="block text-sm font-semibold text-foreground">Recorded audit observations</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              Review recorded evidence and track remediation across runs
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {!loading && !(loadError && findings.length === 0) && (
            <span className="rounded-md border border-border bg-background px-2 py-0.5 text-xs font-mono font-medium text-muted-foreground tabular-nums">
              {findings.length} recorded
            </span>
          )}
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open/obs:rotate-180" />
        </div>
      </summary>

      <div className="space-y-panel border-t border-border p-panel">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="max-w-xl text-xs leading-relaxed text-muted-foreground">
            {currentRunOnly ? "Showing observations from this run." : "Showing up to 100 recent observations."} Input-test signals require manual validation.
          </p>
          {runId && onScopeChange && (
            <label className="inline-flex min-h-10 items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={Boolean(currentRunOnly)}
                onChange={(event) => onScopeChange(event.target.checked)}
                className="size-4 accent-primary"
              />
              This run only
            </label>
          )}
          <button
            type="button"
            onClick={() => void refreshFindings()}
            disabled={loading || refreshing}
            className="ds-button ds-button-quiet"
          >
            <RefreshCw aria-hidden="true" className={`h-3.5 w-3.5${refreshing ? " animate-spin" : ""}`} />
            {refreshing ? "Refreshing…" : "Refresh observations"}
          </button>
        </div>

        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
          >
            <AlertCircle className="h-4 w-4 shrink-0" /> Could not refresh observations.{" "}
            {findings.length > 0 && "The list may be out of date."}{" "}
            <button
              type="button"
              onClick={() => void refreshFindings()}
              disabled={loading || refreshing}
              className="font-semibold underline disabled:opacity-50"
            >
              Retry
            </button>
          </div>
        )}
        {message && (
          <div
            role={message.type === "error" ? "alert" : "status"}
            className={`flex items-start gap-2 rounded-md border px-3 py-2 text-xs ${
              message.type === "error"
                ? "border-red-200 bg-red-50 text-red-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {message.type === "error" ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0" />
            )}
            {message.text}
          </div>
        )}

        <div className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-border bg-border">
          {[
            { label: "Recorded", value: findings.length, color: "text-foreground" },
            { label: "Open", value: openCount, color: "text-amber-700" },
            { label: "Resolved", value: resolvedCount, color: "text-emerald-700" },
          ].map((item) => (
            <div key={item.label} className="min-w-0 bg-background px-2 py-3 sm:px-panel">
              <div className="text-xs font-medium text-muted-foreground">{item.label}</div>
              <div className={`mt-1 font-mono text-lg font-semibold tabular-nums ${item.color}`}>
                {loading || (loadError && findings.length === 0) ? "—" : item.value}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="relative flex-1">
            <span className="sr-only">Search observations</span>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search findings, targets or evidence"
              className="ds-input w-full pl-8"
            />
          </label>
          <label>
            <span className="sr-only">Filter by status</span>
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              className="ds-input w-full"
            >
              <option value="All">All statuses</option>
              <option value="Open">Open</option>
              <option value="Resolved">Resolved</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Filter by severity</span>
            <select
              value={severity}
              onChange={(event) => {
                setSeverity(event.target.value);
                setPage(1);
              }}
              className="ds-input w-full"
            >
              <option value="All">All severities</option>
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
              <option value="INFO">Informational</option>
            </select>
          </label>
        </div>

        {loading ? (
          <p className="py-6 text-center text-xs text-muted-foreground">Loading observations...</p>
        ) : loadError && findings.length === 0 ? null : findings.length === 0 ? (
          <div className="rounded-md border border-dashed border-border bg-background px-4 py-8 text-center">
            <ShieldCheck className="mx-auto h-5 w-5 text-muted-foreground" />
            <p className="mt-2 text-xs font-semibold text-foreground">No observations recorded yet</p>
            <p className="mt-1 text-xs text-muted-foreground">Findings from assessments and broken links found by SiteLens appear here.</p>
            {onOpenSiteLens && (
              <button
                type="button"
                onClick={onOpenSiteLens}
                className="ds-button ds-button-secondary mt-3"
              >
                <Globe aria-hidden="true" className="h-3.5 w-3.5" />
                Open SiteLens
              </button>
            )}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-md border border-dashed border-border px-4 py-8 text-center">
            <p className="text-xs font-semibold text-foreground">No observations match your filters</p>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setStatus("All");
                setSeverity("All");
              }}
              className="mt-1.5 text-xs font-medium text-blue-600 hover:underline"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                Showing {visibleFindings.length} of {filtered.length} matching observations ({findings.length} recorded)
              </p>
              {totalPages > 1 && (
                <div className="inline-flex items-center gap-1.5 text-xs">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="ds-button ds-button-quiet min-h-8 px-2.5 py-1 text-xs"
                  >
                    Previous
                  </button>
                  <span className="px-2 font-mono text-[11px] text-muted-foreground tabular-nums">
                    {currentPage} / {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    className="ds-button ds-button-quiet min-h-8 px-2.5 py-1 text-xs"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
            {visibleFindings.map((finding) => {
              const resolved = finding.status === "Resolved";
              const severityKey = finding.severity.toUpperCase();
              return (
                <article
                  key={finding.id}
                  className="ds-panel overflow-hidden focus-within:border-primary/40 transition-colors"
                >
                  <div className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="break-words text-sm font-semibold leading-5 text-foreground">{finding.title}</h3>
                        <div className="mt-1.5 flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
                          <Globe className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                          <span className="break-all">{finding.target}</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                            severityStyles[severityKey] ||
                            "border-slate-200 bg-background text-foreground"
                          }`}
                        >
                          {severityKey === "INFO" ? "Informational" : finding.severity}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                            resolved
                              ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                              : "border-amber-200 bg-amber-50 text-amber-700"
                          }`}
                        >
                          {resolved ? <CheckCircle2 className="h-3 w-3" /> : <CircleDot className="h-3 w-3" />}
                          {finding.status}
                        </span>
                      </div>
                    </div>
                    <p className="mt-2.5 line-clamp-2 break-words text-xs leading-relaxed text-muted-foreground">
                      {finding.evidence || "No evidence provided."}
                    </p>
                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-muted-foreground">
                      <span>{formatTime(finding.time)}</span>
                      {finding.run_id && <span className="break-all">Run: {finding.run_id}</span>}
                    </div>
                  </div>
                  <details className="group/observation border-t border-border bg-background">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-2.5 text-xs font-medium text-blue-600 hover:text-blue-700 marker:content-none [&::-webkit-details-marker]:hidden">
                      View evidence and recommendation
                      <ChevronDown className="h-3.5 w-3.5 transition-transform group-open/observation:rotate-180" />
                    </summary>
                    <div className="space-y-3 px-4 pb-4">
                      <div className="rounded-md border border-border bg-white p-3">
                        <h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Evidence</h4>
                        <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground">
                          {finding.evidence || "No evidence provided."}
                        </p>
                      </div>
                      <div className="rounded-md border border-blue-200 bg-blue-50/40 p-3">
                        <h4 className="text-[11px] font-semibold uppercase tracking-wide text-blue-700">
                          Recommended action
                        </h4>
                        <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-foreground">
                          {finding.recommendation || "No recommendation provided."}
                        </p>
                      </div>
                      {!resolved && finding.status === "Open" && (
                        <div className="flex flex-col items-start gap-2 border-t border-border pt-3">
                          <button
                            type="button"
                            onClick={() => void handleResolve(finding)}
                            disabled={resolving !== null}
                            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-white px-3 py-1.5 text-xs font-medium text-emerald-700 hover:bg-emerald-50 hover:border-emerald-300 transition-colors disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {resolving === finding.id ? "Marking resolved..." : "Mark resolved for this target"}
                          </button>
                          <p className="text-[11px] leading-relaxed text-muted-foreground">
                            This resolves observations with the same title and target across all runs.
                          </p>
                        </div>
                      )}
                      {message?.type === "error" && message.findingId === finding.id && (
                        <p className="text-xs text-red-700">{message.text}</p>
                      )}
                    </div>
                  </details>
                </article>
              );
            })}
          </div>
        )}
      </div>
      </details>
    </div>
  );
}
