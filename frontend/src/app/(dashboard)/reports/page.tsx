"use client";

import { API_URL, apiFetch as fetch, getCachedData, setCachedData } from "@/lib/api";
import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowUpRight, Clock, Download, FileText, Loader2, Search, X } from "lucide-react";
import Link from "next/link";
import { HoverCard } from "@/components/ui/HoverCard";

interface Report {
  id: string;
  name: string;
  date: string;
  type: string;
}

export default function ReportsPage() {
  const cachedReports = getCachedData<{ reports?: Report[] }>("/api/reports")?.reports ?? null;
  const [reports, setReports] = useState<Report[]>(Array.isArray(cachedReports) ? cachedReports : []);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(!Array.isArray(cachedReports));
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    fetch(`${API_URL}/api/reports`)
      .then((res) => {
        if (!res.ok) throw new Error("Could not load reports");
        return res.json();
      })
      .then((data) => {
        setCachedData("/api/reports", data);
        setReports(Array.isArray(data.reports) ? data.reports : []);
      })
      .catch(() => setError("Could not load reports. Check the backend connection."))
      .finally(() => setLoading(false));
  }, []);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return reports;
    return reports.filter((report) =>
      [report.name, report.type, report.id].some((v) => (v || "").toLowerCase().includes(q))
    );
  }, [reports, searchQuery]);

  const downloadReport = async (report: Report) => {
    setDownloadingId(report.id);
    try {
      setError("");
      const response = await fetch(`${API_URL}/api/reports/${encodeURIComponent(report.id)}`);
      if (!response.ok) throw new Error("Download failed");
      const data = await response.json();
      const url = URL.createObjectURL(new Blob([data.content], { type: "text/markdown" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = `security-audit-${report.id}.md`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setError("Could not download this report.");
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-panel pb-12">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
            <FileText className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="ds-page-heading">Security Reports</h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Download Markdown reports from completed DevSecOps audits.
            </p>
          </div>
        </div>

        <Link
          href="/devsecops"
          className="ds-button ds-button-primary shrink-0 self-start"
        >
          <span>Start an audit</span>
          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </header>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-destructive/25 bg-destructive/5 px-4 py-3 text-xs text-critical-foreground"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <HoverCard ariaLabelledBy="report-archive-heading">
        <div className="flex flex-col justify-between gap-3 border-b border-border p-3 sm:flex-row sm:items-center sm:p-4">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="report-archive-heading" className="text-sm font-semibold">Report archive</h2>
            {!loading && reports.length > 0 && (
              <span role="status" className="rounded border border-border bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground tabular-nums">
                {filteredReports.length} of {reports.length}
              </span>
            )}
          </div>
          {reports.length > 0 && (
            <div className="relative w-full min-w-0 sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
              <input
                type="search"
                aria-label="Search reports"
                placeholder="Search report name, type or ID"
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
                  <X className="size-4" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>

        {loading ? (
          <div role="status" aria-label="Loading reports" className="divide-y divide-border">
            {[1, 2, 3].map((n) => (
              <div key={n} className="space-y-2 p-4 motion-safe:animate-pulse" aria-hidden="true">
                <div className="h-3 w-2/5 rounded bg-muted" />
                <div className="h-3 w-1/4 rounded bg-muted" />
              </div>
            ))}
          </div>
        ) : filteredReports.length === 0 ? (
          <div className="space-y-2 p-8 text-center">
            <FileText className="mx-auto size-6 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-semibold">
              {reports.length > 0 ? "No reports match your search" : error ? "Report archive unavailable" : "No saved audit reports yet"}
            </p>
            {reports.length > 0 && (
              <button type="button" onClick={() => setSearchQuery("")} className="ds-button ds-button-quiet">
                Clear search
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {filteredReports.map((report) => {
              const isDownloading = downloadingId === report.id;
              return (
                <li key={report.id} className="flex flex-col gap-3 p-3 transition-colors hover:bg-background sm:flex-row sm:items-center sm:justify-between sm:p-4">
                  <div className="flex min-w-0 items-start gap-3">
                    <div className="grid size-9 shrink-0 place-items-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
                      <FileText className="size-4" aria-hidden="true" />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold [overflow-wrap:anywhere]">{report.name}</h3>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                        <span className="rounded border border-border bg-muted px-2 py-0.5 font-medium [overflow-wrap:anywhere]">
                          {report.type}
                        </span>
                        <time className="inline-flex items-center gap-1.5 font-mono tabular-nums" dateTime={report.date}>
                          <Clock className="size-3.5 shrink-0" aria-hidden="true" />
                          {new Date(report.date).toLocaleString()}
                        </time>
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void downloadReport(report)}
                    aria-label={isDownloading ? `Downloading ${report.name}` : `Download Markdown: ${report.name}`}
                    disabled={downloadingId !== null}
                    className="ds-button ds-button-secondary shrink-0 self-start sm:self-auto"
                  >
                    {isDownloading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" aria-hidden="true" />
                    ) : (
                      <Download className="w-3.5 h-3.5 text-muted-foreground" aria-hidden="true" />
                    )}
                    <span>{isDownloading ? "Downloading..." : "Download Markdown"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </HoverCard>
    </div>
  );
}
