"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  Code2,
  Container,
  Download,
  GitBranch,
  KeyRound,
  Loader2,
  PackageSearch,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";

interface Vulnerability {
  package: string | null;
  version: string | null;
  id: string | null;
  fix_versions: string[] | null;
}

interface ScannerFinding {
  rule_id: string | null;
  title: string | null;
  severity: string | null;
  confidence: string | null;
  path: string | null;
  line: number | null;
}

interface ScanDetails {
  status?: string;
  engine?: string;
  scope?: string;
  reason?: string;
  error?: string;
  high_issues?: number;
  medium_issues?: number;
  low_issues?: number;
  loc_scanned?: number;
  files_scanned?: number;
  files_skipped?: number;
  packages_scanned?: number;
  skipped?: number;
  findings?: ScannerFinding[];
  vulnerabilities?: Vulnerability[];
}

const stageLabels = {
  sast: "Static analysis",
  secrets: "Secret scanning",
  dependencies: "Dependency audit",
  container: "Container configuration",
} as const;

type ScanStage = keyof typeof stageLabels;

export interface PipelineRun {
  id: string;
  time: string;
  commit_sha: string;
  branch: string;
  developer: string;
  status: string;
  sast_status: string;
  secret_status: string;
  dependency_status: string;
  container_status: string;
  details: { sast?: ScanDetails; secrets?: ScanDetails; dependencies?: ScanDetails; container?: ScanDetails } | null;
}

export interface ManualPipelineStatus {
  status: "idle" | "running" | "complete" | "failed";
  run_id: string | null;
  error: string | null;
  progress?: { stage: ScanStage; completed: Partial<Record<ScanStage, string>> } | null;
}

const statusStyle: Record<string, string> = {
  PASSED: "border-emerald-200 bg-emerald-50 text-emerald-700",
  FAILED: "border-red-200 bg-red-50 text-red-700",
  WARNING: "border-amber-200 bg-amber-50 text-amber-800",
  "PASSED WITH WARNINGS": "border-amber-200 bg-amber-50 text-amber-800",
  INCOMPLETE: "border-amber-200 bg-amber-50 text-amber-800",
  ERROR: "border-red-200 bg-red-50 text-red-700",
  "NOT RUN": "border-slate-200 bg-slate-100 text-muted-foreground",
  RUNNING: "border-blue-200 bg-blue-50 text-blue-800",
};

function Status({ value }: { value: string }) {
  const text = value || "Unavailable";
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
        statusStyle[text.toUpperCase()] || "border-slate-200 bg-background text-muted-foreground"
      }`}
    >
      {text}
    </span>
  );
}

function formatTime(value: string) {
  if (!value) return "Time unavailable";
  const timestamp = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value) ? value : `${value}Z`;
  const date = new Date(timestamp);
  return Number.isNaN(date.getTime())
    ? "Time unavailable"
    : date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

export function filterPipelineRuns(runs: PipelineRun[], search: string, status: string) {
  const query = search.trim().toLowerCase();
  return runs.filter(
    (run) =>
      (status === "All" || run.status === status) &&
      [
        run.id,
        run.branch,
        run.commit_sha,
        run.developer,
        run.status,
        run.sast_status,
        run.secret_status,
        run.dependency_status,
        run.container_status,
      ].some((value) => (value || "").toLowerCase().includes(query))
  );
}

function downloadRun(run: PipelineRun) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(run, null, 2)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `pipeline-${run.id.replace(/[^a-zA-Z0-9_-]/g, "_")}.json`;
  link.click();
  URL.revokeObjectURL(url);
}

const EVIDENCE_PAGE_SIZE = 8;

function ScanEvidence<T>({ title, entries, renderEntry }: {
  title: string;
  entries: T[];
  renderEntry: (entry: T) => React.ReactNode;
}) {
  const [page, setPage] = useState(0);
  const lastPage = Math.ceil(entries.length / EVIDENCE_PAGE_SIZE) - 1;
  const currentPage = Math.min(page, lastPage);
  const start = currentPage * EVIDENCE_PAGE_SIZE;
  const end = Math.min(start + EVIDENCE_PAGE_SIZE, entries.length);

  return (
    <details className="mt-3 border-t border-border pt-2.5">
      <summary className="cursor-pointer text-xs font-semibold text-blue-700">
        {title} ({entries.length})
      </summary>
      <ul className="mt-2 divide-y divide-slate-100">
        {entries.slice(start, end).map((entry, index) => (
          <li key={start + index} className="space-y-1 break-words py-2 text-xs text-muted-foreground">
            {renderEntry(entry)}
          </li>
        ))}
      </ul>
      {lastPage > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
          <span>{start + 1}–{end} of {entries.length}</span>
          <div className="flex gap-2">
            <button
              type="button"
              aria-label={`Previous page of ${title.toLowerCase()}`}
              onClick={() => setPage(currentPage - 1)}
              disabled={currentPage === 0}
              className="rounded-md border border-border px-2 py-1 font-medium hover:bg-background disabled:opacity-50"
            >
              Previous
            </button>
            <button
              type="button"
              aria-label={`Next page of ${title.toLowerCase()}`}
              onClick={() => setPage(currentPage + 1)}
              disabled={currentPage >= lastPage}
              className="rounded-md border border-border px-2 py-1 font-medium hover:bg-background disabled:opacity-50"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </details>
  );
}

function ScanProgress({ progress }: { progress: NonNullable<ManualPipelineStatus["progress"]> }) {
  return (
    <div className="space-y-2 rounded-md border border-border bg-background/70 p-3">
      <p role="status" className="text-xs font-semibold text-foreground">Running {stageLabels[progress.stage].toLowerCase()}</p>
      <ol aria-label="Pipeline check progress" className="grid gap-2 text-xs text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
        {(Object.keys(stageLabels) as ScanStage[]).map((stage) => (
          <li key={stage} aria-current={stage === progress.stage ? "step" : undefined} className="space-y-1.5">
            <p className="font-medium text-foreground">{stageLabels[stage]}</p>
            <Status value={progress.completed[stage] ?? (stage === progress.stage ? "RUNNING" : "PENDING")} />
          </li>
        ))}
      </ol>
    </div>
  );
}

function CheckCard({
  title,
  icon,
  status,
  details,
  fallbackScope,
}: {
  title: string;
  icon: React.ReactNode;
  status: string;
  details?: ScanDetails;
  fallbackScope: string;
}) {
  return (
    <div className="min-w-0 rounded-lg border border-border bg-card p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
          {icon}
          {title}
        </div>
        <Status value={status} />
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted-foreground">{details?.scope || fallbackScope}</p>
      {details?.engine && <p className="mt-1 text-[11px] font-mono text-muted-foreground">Scanner: {details.engine}</p>}
      {(details?.reason || details?.error) && (
        <p className={`mt-2 break-words text-xs ${status === "ERROR" ? "text-red-700" : "text-muted-foreground"}`}>
          {details.reason || details.error}
        </p>
      )}
      {typeof details?.loc_scanned === "number" && (
        <p className="mt-2 text-xs font-mono text-muted-foreground tabular-nums">
          {details.loc_scanned.toLocaleString()} lines scanned · {details.high_issues ?? 0} high ·{" "}
          {details.medium_issues ?? 0} medium · {details.low_issues ?? 0} low
        </p>
      )}
      {typeof details?.files_scanned === "number" && (
        <p className="text-xs text-muted-foreground">
          {details.files_scanned} files checked{details.files_skipped ? ` · ${details.files_skipped} skipped` : ""}
        </p>
      )}
      {typeof details?.packages_scanned === "number" && (
        <p className="mt-2 text-xs text-muted-foreground">{details.packages_scanned.toLocaleString()} packages checked</p>
      )}
      {typeof details?.skipped === "number" && details.skipped > 0 && (
        <p className="mt-2 text-xs text-amber-800">
          {details.skipped} {details.skipped === 1 ? "dependency" : "dependencies"} skipped by the scanner.
        </p>
      )}
      {!!details?.findings?.length && (
        <ScanEvidence title="Scanner findings" entries={details.findings} renderEntry={(finding) => (
          <>
            <p className="font-medium text-foreground">{finding.title || finding.rule_id || "Scanner finding"}</p>
            {finding.path && (
              <p className="break-all font-mono text-foreground">
                {finding.path}{finding.line ? `:${finding.line}` : ""}
              </p>
            )}
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {finding.rule_id && <span>Rule {finding.rule_id}</span>}
              {finding.severity && <span>Severity {finding.severity}</span>}
              {finding.confidence && <span>Confidence {finding.confidence}</span>}
            </div>
          </>
        )} />
      )}
      {details?.findings?.length === 0 && status === "PASSED" && (
        <p className="mt-2 text-xs text-muted-foreground">No findings reported.</p>
      )}
      {!!details?.vulnerabilities?.length && (
        <ScanEvidence title="Dependency vulnerabilities" entries={details.vulnerabilities} renderEntry={(vulnerability) => (
          <>
            <p className="font-mono font-medium text-foreground">
              {vulnerability.package || "Unknown package"} {vulnerability.version || ""} ·{" "}
              {vulnerability.id || "Unknown advisory"}
            </p>
            <p>Fix versions: {vulnerability.fix_versions?.join(", ") || "not listed"}</p>
          </>
        )} />
      )}
    </div>
  );
}

const PAGE_SIZE = 5;

export function PipelineChecks({
  runs,
  loading,
  loadError,
  manualStatus,
  manualStatusError,
  onRetry,
  onRun,
  defaultOpen = false,
}: {
  runs: PipelineRun[];
  loading: boolean;
  loadError: boolean;
  manualStatus: ManualPipelineStatus | null;
  manualStatusError: boolean;
  onRetry: () => void;
  onRun: () => Promise<void>;
  defaultOpen?: boolean;
}) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [page, setPage] = useState(1);
  const [starting, setStarting] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const filtered = filterPipelineRuns(runs, search, status);
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const visibleRuns = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  const statusOptions = [...new Set(runs.map((run) => run.status).filter(Boolean))];
  const failed = runs.filter((run) => run.status === "FAILED").length;
  const incomplete = runs.filter((run) => run.status === "INCOMPLETE").length;
  const passed = runs.filter((run) => run.status === "PASSED" || run.status === "PASSED WITH WARNINGS").length;
  const running = starting || manualStatus?.status === "running";
  const completedRun = runs.find((run) => run.id === manualStatus?.run_id);

  async function runChecks() {
    setStarting(true);
    setMessage(null);
    try {
      await onRun();
      setSearch("");
      setStatus("All");
      setPage(1);
    } catch (err) {
      setMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Could not start pipeline checks. Please try again.",
      });
    } finally {
      setStarting(false);
    }
  }

  return (
    <div className="ds-panel">
      <details open={defaultOpen || undefined} className="group/pipeline">
        <summary className="flex cursor-pointer list-none flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-muted transition-colors focus-visible:-outline-offset-2 marker:content-none [&::-webkit-details-marker]:hidden">
        <div className="flex items-center gap-3 min-w-0">
          <ShieldCheck className="h-4 w-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0">
            <span className="block text-sm font-semibold text-foreground">Pipeline security checks</span>
            <span className="mt-0.5 block text-xs text-muted-foreground">
              Review local SAST, secret, dependency, and container configuration scans
            </span>
          </div>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          {!loading && !(loadError && runs.length === 0) && (
            <span className="rounded-md border border-border bg-background px-2 py-0.5 text-xs font-mono font-medium text-muted-foreground tabular-nums">
              {runs.length} {runs.length === 1 ? "run" : "runs"}
            </span>
          )}
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground transition-transform group-open/pipeline:rotate-180" />
        </div>
      </summary>

      <div className="space-y-panel border-t border-border p-panel">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
            Checks scan the backend source, installed Python packages, and container configuration.
            Missing scanners are marked Not run.
          </p>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={onRetry}
              className="ds-button ds-button-quiet"
            >
              <RefreshCw className="h-3.5 w-3.5 text-muted-foreground" /> Refresh
            </button>
            <button
              type="button"
              onClick={() => void runChecks()}
              disabled={running || !manualStatus || manualStatusError}
              className="ds-button ds-button-primary"
            >
              {running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Play className="h-3.5 w-3.5" />}
              {running ? "Running checks..." : "Run local checks"}
            </button>
          </div>
        </div>

        {running && (manualStatus?.status === "running" && manualStatus.progress ? (
          <ScanProgress progress={manualStatus.progress} />
        ) : (
          <p role="status" className="text-xs text-muted-foreground">
            Running installed scanners. This may take several minutes.
          </p>
        ))}
        {manualStatusError && (
          <p role="alert" className="text-xs text-amber-800">
            Could not check whether a manual scan is running. Refresh before starting another run.
          </p>
        )}
        {!running && !manualStatusError && manualStatus?.status === "complete" && (
          <p role="status" className="flex flex-wrap items-center gap-1.5 text-xs text-foreground">
            <CheckCircle2 className="h-4 w-4" />
            Run recorded <span className="font-mono">{manualStatus.run_id}</span>
            {completedRun && <Status value={completedRun.status} />}
          </p>
        )}
        {!running && !manualStatusError && manualStatus?.status === "failed" && (
          <p role="alert" className="text-xs text-red-700">
            {manualStatus.error || "Manual checks could not be completed."}
          </p>
        )}
        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            Could not refresh pipeline runs. {runs.length > 0 && "The list may be out of date."}
            <button type="button" onClick={onRetry} className="font-semibold underline">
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

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-px overflow-hidden rounded-lg border border-border bg-border">
          {[
            { label: "Total runs", value: runs.length, color: "text-foreground" },
            { label: "Passed", value: passed, color: "text-emerald-700" },
            { label: "Failed", value: failed, color: "text-red-700" },
            { label: "Incomplete", value: incomplete, color: "text-amber-700" },
          ].map((item) => (
            <div key={item.label} className="min-w-0 bg-background px-2 py-3 sm:px-panel">
              <div className="text-xs font-medium text-muted-foreground">{item.label}</div>
              <div className={`mt-1 font-mono text-lg font-semibold tabular-nums ${item.color}`}>
                {loading || (loadError && runs.length === 0) ? "—" : item.value}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="relative flex-1">
            <span className="sr-only">Search pipeline runs</span>
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search run ID, branch, commit or scanner status"
              className="ds-input w-full pl-8"
            />
          </label>
          <label>
            <span className="sr-only">Filter pipeline runs by status</span>
            <select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
              className="ds-input w-full"
            >
              <option value="All">All statuses</option>
              {statusOptions.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </label>
        </div>

        {loading ? (
          <p className="py-6 text-center text-xs text-muted-foreground">Loading pipeline runs...</p>
        ) : loadError && runs.length === 0 ? null : runs.length === 0 ? (
          <div className="rounded-md border border-dashed border-border bg-background px-4 py-8 text-center">
            <ShieldCheck className="mx-auto h-5 w-5 text-muted-foreground" />
            <p className="mt-2 text-xs font-semibold text-foreground">No pipeline runs recorded</p>
            <p className="mt-1 text-xs text-muted-foreground">Run the local checks or connect a CI webhook to create a run.</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-md border border-dashed border-border px-4 py-8 text-center">
            <p className="text-xs font-semibold text-foreground">No runs match your filters</p>
            <button
              type="button"
              onClick={() => {
                setSearch("");
                setStatus("All");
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
                Showing {visibleRuns.length} of {filtered.length} matching runs ({runs.length} total) · Passed includes runs with warnings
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
            {visibleRuns.map((run) => (
              <article
                key={run.id}
                className="ds-panel overflow-hidden focus-within:border-primary/40 transition-colors"
              >
                <div className="p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="font-mono text-xs font-semibold text-foreground">{run.id}</h3>
                      <p className="mt-0.5 text-[11px] font-mono text-muted-foreground">{formatTime(run.time)}</p>
                    </div>
                    <Status value={run.status} />
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1">
                      <GitBranch className="h-3.5 w-3.5 text-muted-foreground" />
                      {run.branch || "Not specified"}
                    </span>
                    <span>
                      Trigger commit <span className="font-mono text-foreground">{run.commit_sha || "Not available"}</span>
                    </span>
                    <span className="break-all">By: {run.developer || "Unknown"}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {[
                      ["SAST", run.sast_status],
                      ["Secrets", run.secret_status],
                      ["Dependencies", run.dependency_status],
                      ["Container config", run.container_status],
                    ].map(([label, value]) => (
                      <span
                        key={label}
                        className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] ${
                          statusStyle[(value || "").toUpperCase()] || "border-slate-200 bg-background text-foreground"
                        }`}
                      >
                        <span className="font-semibold">{label}</span>
                        <span>· {value || "Unavailable"}</span>
                      </span>
                    ))}
                  </div>
                </div>
                <details open={completedRun?.id === run.id || undefined} className="group/run border-t border-border bg-background">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-2.5 text-xs font-medium text-blue-600 hover:text-blue-700 marker:content-none [&::-webkit-details-marker]:hidden">
                    View check details
                    <ChevronDown className="h-3.5 w-3.5 transition-transform group-open/run:rotate-180" />
                  </summary>
                  <div className="space-y-3 px-4 pb-4">
                    {!run.details && (
                      <p className="text-xs text-muted-foreground">
                        Detailed scanner results are unavailable for this run. Recorded check statuses are shown below.
                      </p>
                    )}
                    <div className="grid gap-3 md:grid-cols-2">
                      <CheckCard
                        title="SAST"
                        icon={<Code2 className="h-3.5 w-3.5 text-muted-foreground" />}
                        status={run.sast_status}
                        details={run.details?.sast}
                        fallbackScope="Backend Python source"
                      />
                      <CheckCard
                        title="Secrets"
                        icon={<KeyRound className="h-3.5 w-3.5 text-muted-foreground" />}
                        status={run.secret_status}
                        details={run.details?.secrets}
                        fallbackScope="Backend source directory"
                      />
                      <CheckCard
                        title="Dependencies"
                        icon={<PackageSearch className="h-3.5 w-3.5 text-muted-foreground" />}
                        status={run.dependency_status}
                        details={run.details?.dependencies}
                        fallbackScope="Installed local Python environment"
                      />
                      <CheckCard
                        title="Container configuration"
                        icon={<Container className="h-3.5 w-3.5 text-muted-foreground" />}
                        status={run.container_status}
                        details={run.details?.container}
                        fallbackScope="Backend container configuration files"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadRun(run)}
                      className="ds-button ds-button-quiet"
                    >
                      <Download className="h-3.5 w-3.5 text-muted-foreground" />
                      Download run JSON
                    </button>
                  </div>
                </details>
              </article>
            ))}
          </div>
        )}
      </div>
      </details>
    </div>
  );
}
