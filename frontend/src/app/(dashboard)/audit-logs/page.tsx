"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Download, History, RefreshCw, Search, ShieldAlert, X } from "lucide-react";
import { API_URL, apiFetch, getCachedData, setCachedData } from "@/lib/api";
import { StatCard } from "@/components/ui/StatCard";

interface AuditLog {
  id: number;
  time: string;
  user: string;
  action: string;
  status: "Success" | "Failure";
  status_code: number;
}

function csvCell(value: string | number) {
  let text = String(value);
  if (/^[\s\u0000-\u001f]*[=+@-]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export default function AuditLogsPage() {
  const cachedLogs = getCachedData<{ logs?: AuditLog[] }>("/api/audit-logs")?.logs ?? null;
  const [logs, setLogs] = useState<AuditLog[]>(Array.isArray(cachedLogs) ? cachedLogs : []);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [loading, setLoading] = useState(!Array.isArray(cachedLogs));
  const [error, setError] = useState("");

  const loadLogs = useCallback((signal?: AbortSignal) => {
    return apiFetch(`${API_URL}/api/audit-logs`, { signal })
      .then((response) => {
        if (!response.ok) throw new Error("Unable to load audit logs.");
        return response.json();
      })
      .then((data) => {
        if (!Array.isArray(data.logs)) throw new Error("The server returned an invalid response.");
        if (!signal?.aborted) {
          setCachedData("/api/audit-logs", data);
          setLogs(data.logs);
        }
      })
      .catch((err) => {
        if (!signal?.aborted) setError(err instanceof Error ? err.message : "Unable to load audit logs.");
      })
      .finally(() => {
        if (!signal?.aborted) setLoading(false);
      });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadLogs(controller.signal);
    return () => controller.abort();
  }, [loadLogs]);

  function refreshLogs() {
    setLoading(true);
    setError("");
    void loadLogs();
  }

  const filteredLogs = useMemo(() => {
    const query = search.trim().toLowerCase();
    return logs.filter((log) =>
      (status === "All" || log.status === status) &&
      [log.time, log.user, log.action, log.status, String(log.status_code)].some((value) => value.toLowerCase().includes(query))
    );
  }, [logs, search, status]);

  function exportCsv() {
    const rows = [
      ["Timestamp (UTC)", "User / Identity", "Action", "Status", "HTTP status"],
      ...filteredLogs.map((log) => [log.time, log.user, log.action, log.status, log.status_code]),
    ];
    const blob = new Blob([rows.map((row) => row.map(csvCell).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "audit-logs.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  const successCount = useMemo(() => logs.filter((log) => log.status === "Success").length, [logs]);
  const failureCount = useMemo(() => logs.filter((log) => log.status === "Failure").length, [logs]);

  return (
    <div className="mx-auto max-w-7xl space-y-panel pb-12">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
            <History className="size-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="ds-page-heading">Audit Logs</h1>
            <p className="mt-0.5 text-xs text-muted-foreground">Review recorded API write requests and their HTTP responses.</p>
          </div>
        </div>
        <button type="button" onClick={refreshLogs} disabled={loading} className="ds-button ds-button-secondary shrink-0 self-start">
          <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
          {loading ? "Refreshing…" : "Refresh"}
        </button>
      </header>

      {error && (
        <div role="alert" className="flex items-center gap-2 rounded-lg border border-destructive/25 bg-destructive/5 px-4 py-3 text-xs text-critical-foreground">
          <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
          <span>{error} Please try refreshing.</span>
        </div>
      )}

      <div role="group" aria-label="Filter and export audit logs" className="ds-panel p-control sm:p-panel">
        <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
          <div className="relative w-full min-w-0 sm:w-64 lg:max-w-sm lg:flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <input
              type="search"
              aria-label="Search audit logs"
              placeholder="Search identity, action or status"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="ds-input w-full pl-9 pr-10 [&::-webkit-search-cancel-button]:hidden"
            />
            {search && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className="absolute inset-y-1 right-1 grid w-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            )}
          </div>
          <select
            aria-label="Filter by status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="ds-input min-w-0 flex-1 sm:flex-none"
          >
            <option value="All">All statuses</option>
            <option value="Success">Success</option>
            <option value="Failure">Failure</option>
          </select>
          <button
            type="button"
            onClick={exportCsv}
            disabled={filteredLogs.length === 0}
            className="ds-button ds-button-primary shrink-0"
          >
            <Download className="size-4" aria-hidden="true" />
            Export CSV
          </button>
        </div>
      </div>

      <section aria-label="Audit log metrics" className="grid gap-3 sm:grid-cols-3">
        <StatCard
          title="Loaded records"
          value={logs.length}
          subtitle="Up to 500 most recent API writes"
          icon={<History className="size-4 text-primary" />}
        />
        <StatCard
          title="Accepted writes"
          value={successCount}
          subtitle="2xx or 3xx HTTP responses"
          icon={<CheckCircle2 className="size-4 text-success-foreground" />}
        />
        <StatCard
          title="Failed or rejected writes"
          value={failureCount}
          subtitle="Denied or errored requests"
          icon={<ShieldAlert className="size-4 text-critical-foreground" />}
        />
      </section>

      <section className="ds-panel min-w-0" aria-labelledby="audit-records-heading">
        <div className="border-b border-border p-control sm:p-panel">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="audit-records-heading" className="text-sm font-semibold">Request history</h2>
            <span role="status" className="rounded border border-border bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground tabular-nums">
              {filteredLogs.length} of {logs.length}
            </span>
          </div>
        </div>

        <div className="overflow-x-auto focus-visible:-outline-offset-2" tabIndex={0} role="region" aria-labelledby="audit-records-heading">
          <table className="w-full min-w-[36rem] table-fixed text-left text-xs">
            <thead className="border-b border-border bg-background text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="w-40 px-3 py-2.5 font-semibold sm:px-4">Local timestamp</th>
                <th scope="col" className="w-[25%] px-3 py-2.5 font-semibold sm:px-4">User / Identity</th>
                <th scope="col" className="px-3 py-2.5 font-semibold sm:px-4">Action</th>
                <th scope="col" className="w-32 px-3 py-2.5 font-semibold sm:px-4">Response</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="align-top transition-colors hover:bg-background">
                  <td className="px-3 py-3 font-mono text-muted-foreground tabular-nums sm:px-4">
                    <time dateTime={log.time}>{new Date(log.time).toLocaleString()}</time>
                  </td>
                  <td className="px-3 py-3 font-medium [overflow-wrap:anywhere] sm:px-4">{log.user}</td>
                  <td className="px-3 py-3 font-mono [overflow-wrap:anywhere] sm:px-4">{log.action}</td>
                  <td className="px-3 py-3 sm:px-4">
                    <span className={`inline-flex whitespace-nowrap rounded-full border px-2 py-0.5 text-xs font-semibold tabular-nums ${
                      log.status === "Success"
                        ? "border-success/25 bg-success/5 text-success-foreground"
                        : "border-destructive/25 bg-destructive/5 text-critical-foreground"
                    }`}>
                      {log.status} · {log.status_code}
                    </span>
                  </td>
                </tr>
              ))}
              {filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-sm text-muted-foreground">
                    {loading ? "Loading audit logs…" : error ? "Audit logs unavailable." : logs.length ? "No records match your filters." : "No API writes recorded yet."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Records begin when activity logging is enabled. Request bodies and query strings are not stored; sign-in attempts and requests without an authenticated session are shown as unauthenticated. HTTP success indicates the request was accepted, not necessarily that a background operation completed.
      </p>
    </div>
  );
}
