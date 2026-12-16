"use client";

import { API_URL, apiFetch as fetch, getCachedData, setCachedData } from "@/lib/api";
import { useEffect, useMemo, useState } from "react";
import { AlertCircle, ArrowUpRight, Clock, Download, FileText, Loader2, Search, X } from "lucide-react";
import Link from "next/link";
import { HoverCard, type HoverAccent } from "@/components/ui/HoverCard";

interface Report {
  id: string;
  name: string;
  date: string;
  type: string;
}

const CARD_ACCENTS: HoverAccent[] = ["blue", "indigo", "cyan", "emerald", "violet", "amber"];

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
    <div className="max-w-7xl mx-auto space-y-5 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center text-primary shrink-0">
            <FileText className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">Security Reports</h1>
              {!loading && (
                <span className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded bg-slate-100 border border-border text-slate-700 tabular-nums">
                  {reports.length} archived
                </span>
              )}
            </div>
            <p className="text-xs text-muted mt-0.5">
              Download executive Markdown audit reports generated from DevSecOps assessments
            </p>
          </div>
        </div>

        <Link
          href="/devsecops"
          className="inline-flex items-center justify-center gap-1.5 bg-primary hover:bg-blue-700 text-white px-4 py-2 rounded-md font-semibold transition-colors text-xs shadow-xs shrink-0 self-start sm:self-auto"
        >
          <span>Start an audit</span>
          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>

      {reports.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search reports"
              placeholder="Filter reports by name, type, or ID..."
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
          <span className="text-xs text-muted tabular-nums">
            Showing {filteredReports.length} of {reports.length} reports
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" role="status" aria-label="Loading reports">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-44 rounded-lg bg-white border border-border animate-pulse" />
          ))}
        </div>
      ) : !error && reports.length === 0 ? (
        <HoverCard accent="blue" className="border-dashed bg-white px-6 py-12 text-center">
          <div className="space-y-2.5 max-w-md mx-auto">
            <FileText className="w-6 h-6 text-slate-400 mx-auto" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-foreground">No saved audit reports yet</h2>
            <p className="text-xs text-muted leading-relaxed">
              Run an assessment in the DevSecOps AI Audit workspace to generate downloadable Markdown compliance reports.
            </p>
            <Link
              href="/devsecops"
              className="inline-flex items-center gap-1.5 mt-2 px-3.5 py-2 rounded-md bg-primary text-white text-xs font-semibold hover:bg-blue-700 transition-colors"
            >
              Open DevSecOps Audit <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          </div>
        </HoverCard>
      ) : filteredReports.length === 0 ? (
        <div className="rounded-lg border border-dashed border-border bg-white px-6 py-10 text-center space-y-2">
          <p className="text-sm font-semibold text-foreground">No reports match your search</p>
          <button
            type="button"
            onClick={() => setSearchQuery("")}
            className="text-xs font-medium text-primary hover:underline"
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredReports.map((report, index) => {
            const isDownloading = downloadingId === report.id;
            return (
              <HoverCard
                key={report.id}
                accent={CARD_ACCENTS[index % CARD_ACCENTS.length]}
                className="p-5 flex flex-col justify-between"
              >
                <div>
                  <div className="flex justify-between items-start gap-2 mb-4">
                    <div className="w-9 h-9 bg-blue-50 border border-blue-200/80 text-primary rounded-lg flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4" aria-hidden="true" />
                    </div>
                    <span className="text-[11px] font-semibold bg-slate-100 border border-border text-slate-700 px-2 py-0.5 rounded whitespace-nowrap">
                      {report.type}
                    </span>
                  </div>
                  <h2 className="font-semibold text-sm text-foreground break-words mb-1.5">{report.name}</h2>
                  <p className="text-xs text-muted flex items-center gap-1.5 font-mono tabular-nums mb-5">
                    <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{new Date(report.date).toLocaleString()}</span>
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void downloadReport(report)}
                  disabled={isDownloading}
                  className="w-full border border-border bg-white text-foreground hover:bg-slate-50 hover:border-blue-300 font-medium text-xs px-4 py-2 rounded-md flex justify-center items-center gap-2 transition-colors disabled:opacity-50"
                >
                  {isDownloading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-primary" aria-hidden="true" />
                  ) : (
                    <Download className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  )}
                  <span>{isDownloading ? "Downloading..." : "Download Markdown"}</span>
                </button>
              </HoverCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
