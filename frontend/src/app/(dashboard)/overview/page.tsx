"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import Link from "next/link";
import { API_URL, WS_URL, apiFetch, getCachedData, setCachedData, websocketProtocols } from "@/lib/api";
import { TrafficSimulator } from "@/components/TrafficSimulator";
import { HoverCard } from "@/components/ui/HoverCard";
import {
  Activity,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Info,
  ScanLine,
  Copy,
  FlaskConical,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { SecuritySummary, ActivityDetails } from "./SecuritySummary";
import type { OverviewData } from "./overview";

function SeverityDot({ severity }: { severity: string }) {
  const sev = (severity || "").toUpperCase();
  const style =
    sev === "CRITICAL"
      ? { dot: "bg-red-600", text: "text-red-700" }
      : sev === "HIGH"
      ? { dot: "bg-amber-500", text: "text-amber-700" }
      : sev === "MEDIUM"
      ? { dot: "bg-primary", text: "text-blue-700" }
      : { dot: "bg-slate-400", text: "text-muted-foreground" };

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide ${style.text}`}>
      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${style.dot}`} />
      {sev || "INFO"}
    </span>
  );
}

function formatSyncTime(iso?: string): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  } catch {
    return "";
  }
}

async function requestOverview(signal?: AbortSignal): Promise<OverviewData> {
  const response = await apiFetch(`${API_URL}/api/overview`, { signal });
  if (!response.ok) throw new Error("Overview unavailable");
  const data: OverviewData = await response.json();
  if (!data.stats || !Array.isArray(data.threat_distribution)) throw new Error("Missing metrics");
  return data;
}

export default function OverviewPage() {
  const [data, setData] = useState<OverviewData | null>(() => getCachedData<OverviewData>("/api/overview"));
  const [loadError, setLoadError] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [showAttackLab, setShowAttackLab] = useState(false);
  const [lastNotification, setLastNotification] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);
  const [updatingThreatId, setUpdatingThreatId] = useState<string | null>(null);
  const [resolvingAlertId, setResolvingAlertId] = useState<string | null>(null);
  const [remediatingCspmId, setRemediatingCspmId] = useState<string | null>(null);
  const [scanningCspm, setScanningCspm] = useState(false);
  const [copiedIp, setCopiedIp] = useState<string | null>(null);
  const wsRef = useRef<WebSocket | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [severityFilter, setSeverityFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  const showFeedback = useCallback((msg: string) => {
    setActionFeedback(msg);
    setTimeout(() => {
      setActionFeedback((current) => (current === msg ? null : current));
    }, 4000);
  }, []);

  const fetchOverview = useCallback((signal?: AbortSignal) =>
    requestOverview(signal).then(result => {
      if (signal?.aborted) return false;
      setCachedData("/api/overview", result);
      setData(result);
      setLoadError(false);
      return true;
    }).catch(() => {
      if (!signal?.aborted) {
        setActionFeedback(message => message === "Overview updated." ? null : message);
        setLoadError(true);
      }
      return false;
    }), []);

  const handleManualRefresh = async () => {
    setActionFeedback(null);
    setIsRefreshing(true);
    const refreshed = await fetchOverview();
    setIsRefreshing(false);
    if (refreshed) showFeedback("Overview updated.");
  };

  useEffect(() => {
    let isCancelled = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    void fetchOverview(controller.signal);

    const connectWs = () => {
      try {
        const ws = new WebSocket(WS_URL, websocketProtocols());
        wsRef.current = ws;

        ws.onopen = () => {
          if (!isCancelled) setWsConnected(true);
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data);
            if (
              msg.type === "NEW_THREAT" ||
              msg.type === "CSPM_REMEDIATED" ||
              msg.type === "NEW_PIPELINE_RUN" ||
              msg.type === "AUDIT_FINDING_RESOLVED" ||
              msg.type === "ALERT_RESOLVED" ||
              msg.type === "THREAT_STATUS_UPDATED"
            ) {
              if (msg.type === "NEW_THREAT") {
                setLastNotification(
                  `New event detected: ${msg.threat?.type || "Anomaly"} from ${msg.threat?.source || "external source"}`
                );
              }
              void fetchOverview(controller.signal);
            }
          } catch {
            return;
          }
        };

        ws.onclose = () => {
          if (!isCancelled) {
            setWsConnected(false);
            reconnectTimer = setTimeout(connectWs, 3500);
          }
        };

        ws.onerror = () => {
          if (!isCancelled) setWsConnected(false);
        };
      } catch {
        if (!isCancelled) setWsConnected(false);
      }
    };

    connectWs();
    const interval = setInterval(() => void fetchOverview(controller.signal), 10000);

    return () => {
      isCancelled = true;
      controller.abort();
      clearInterval(interval);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, [fetchOverview]);

  const handleUpdateThreatStatus = async (threatId: string, newStatus: "Open" | "Investigating" | "Resolved") => {
    setUpdatingThreatId(threatId);
    try {
      const res = await apiFetch(`${API_URL}/api/threats/${threatId}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (!res.ok) throw new Error("Failed to update status");

      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          recent_events: prev.recent_events.map((evt) =>
            evt.id === threatId ? { ...evt, status: newStatus } : evt
          ),
        };
      });

      showFeedback(`Incident ${threatId} updated to ${newStatus}.`);
      void fetchOverview();
    } catch {
      showFeedback(`Unable to update incident ${threatId}.`);
    } finally {
      setUpdatingThreatId(null);
    }
  };

  const handleResolveAlert = async (alertId: string, alertTitle: string) => {
    setResolvingAlertId(alertId);
    try {
      const res = await apiFetch(`${API_URL}/api/alerts/resolve/${encodeURIComponent(alertId)}`, {
        method: "POST",
      });
      if (!res.ok) throw new Error("Failed to resolve alert");

      setData((prev) => {
        if (!prev || !prev.alerts) return prev;
        return {
          ...prev,
          alerts: {
            ...prev.alerts,
            active: Math.max(0, prev.alerts.active - 1),
            recent: prev.alerts.recent.filter((a) => a.id !== alertId),
          },
        };
      });

      showFeedback(`Resolved alert: ${alertTitle}`);
      void fetchOverview();
    } catch {
      showFeedback(`Unable to resolve alert ${alertId}.`);
    } finally {
      setResolvingAlertId(null);
    }
  };

  const handleRemediateCspm = async (findingId: string, resource: string) => {
    if (!window.confirm(`Apply the suggested policy to ${resource}?`)) return;
    setRemediatingCspmId(findingId);
    try {
      const res = await apiFetch(`${API_URL}/api/cspm/remediate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ finding_id: findingId }),
      });
      if (!res.ok) throw new Error("Remediation failed");

      showFeedback(`Marked ${resource} resolved in SentinelX. AWS was unchanged.`);
      void fetchOverview();
    } catch {
      showFeedback(`Unable to mark resolved for ${resource}.`);
    } finally {
      setRemediatingCspmId(null);
    }
  };

  const handleRunCspmScan = async () => {
    setScanningCspm(true);
    try {
      const res = await apiFetch(`${API_URL}/api/cspm/scan`, { method: "POST" });
      const outcome: { message?: string; detail?: string } = await res.json();
      if (!res.ok) {
        showFeedback(outcome.detail || "Cloud scan could not start.");
        return;
      }
      showFeedback(outcome.message || "Review the latest scan in Cloud Security.");
      await fetchOverview();
    } catch {
      showFeedback("Cloud posture scan could not complete.");
    } finally {
      setScanningCspm(false);
    }
  };

  const copyToClipboard = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedIp(text);
      setTimeout(() => setCopiedIp(cur => cur === text ? null : cur), 2000);
    } catch {
      showFeedback("Couldn’t copy this address. Select and copy it manually.");
    }
  };

  if (!data?.stats) {
    return (
      <div className="mx-auto max-w-[1440px]">
        <h1 className="ds-page-heading sm:text-[1.75rem]">Security overview</h1>
        {loadError ? (
          <div role="alert" className="ds-panel mt-6 space-y-4 p-8 text-center">
            <p>We couldn’t load your security overview. Check your connection and try again.</p>
            <button type="button" onClick={handleManualRefresh} disabled={isRefreshing} className="ds-button ds-button-primary">
              {isRefreshing ? "Trying again…" : "Try again"}
            </button>
          </div>
        ) : (
          <div role="status" className="mt-10 grid animate-pulse grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
            <span className="sr-only">Loading security overview…</span>
            {[1,2,3,4].map(i => <div key={i} className="h-32 rounded-xl bg-muted" />)}
            <div className="col-span-full h-80 rounded-xl bg-muted" />
          </div>
        )}
      </div>
    );
  }

  const recentEvents = data.recent_events ?? [];
  const filteredEvents = recentEvents.filter((evt) => {
    const q = searchQuery.trim().toLowerCase();
    const matchesSearch =
      q === "" ||
      evt.type.toLowerCase().includes(q) ||
      evt.source.toLowerCase().includes(q) ||
      (evt.destination || "").toLowerCase().includes(q) ||
      evt.id.toLowerCase().includes(q);
    const matchesSeverity = severityFilter === "ALL" || evt.severity.toUpperCase() === severityFilter;
    const matchesStatus = statusFilter === "ALL" || evt.status.toLowerCase() === statusFilter.toLowerCase();
    return matchesSearch && matchesSeverity && matchesStatus;
  });

  const syncedAt = formatSyncTime(data.generated_at);
  return (
    <div className="@container mx-auto min-w-0 max-w-[1440px] space-y-4 pb-12">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="ds-page-heading sm:text-[1.75rem]">Security overview</h1>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] leading-5 text-muted-foreground">
            <span className="inline-flex items-center gap-2 font-medium">
              <span className={`size-2 rounded-full ring-3 ${loadError ? "bg-warning ring-warning/10" : wsConnected ? "bg-success ring-success/10" : "bg-primary ring-primary/10"}`} />
              {loadError ? "Updates paused" : wsConnected ? "Live updates" : "Checks every 10 seconds"}
            </span>
            {syncedAt && <span className="border-l border-border pl-3 leading-4 tabular-nums">Updated {syncedAt}</span>}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={handleManualRefresh} disabled={isRefreshing} aria-label="Refresh overview" title="Refresh overview"
            className="ds-button ds-button-quiet px-3">
            <RefreshCw className={`size-4 ${isRefreshing ? "animate-spin" : ""}`} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => setShowAttackLab(v => !v)} aria-expanded={showAttackLab}
            className="ds-button ds-button-quiet max-sm:px-3">
            <FlaskConical className="size-4" aria-hidden="true" />
            {showAttackLab ? "Hide lab" : "Test lab"}
          </button>
          <Link href="/devsecops" className="ds-button ds-button-primary max-sm:px-3">
            <ScanLine className="size-4" aria-hidden="true" />Run audit
          </Link>
        </div>
      </header>
      {loadError && <p role="alert" className="ds-panel p-4 text-sm text-warning-foreground">Couldn’t refresh. Showing the last available results.</p>}

      {(actionFeedback || lastNotification) && (
        <div
          role="status"
          className="fixed inset-x-4 bottom-4 z-40 flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm font-semibold text-foreground shadow-sm sm:left-auto sm:max-w-md"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Info className="size-4 shrink-0 text-primary" aria-hidden="true" />
            <span className="wrap-anywhere">{actionFeedback || lastNotification}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setActionFeedback(null);
              setLastNotification(null);
            }}
            aria-label="Dismiss notification"
            className="p-0.5 text-muted-foreground hover:text-foreground rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {showAttackLab && (
        <TrafficSimulator onComplete={() => void fetchOverview()} />
      )}

      <SecuritySummary data={data} />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4 items-stretch">
        <HoverCard accent="rose" className="flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-5">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-base font-bold text-foreground truncate">Active alerts</h2>
              <span className="text-xs font-mono font-medium px-1.5 py-0.5 rounded bg-muted text-foreground tabular-nums">
                {data.alerts?.active ?? "—"}
              </span>
            </div>
            <Link
              href="/alerts"
              className="text-xs font-medium text-primary hover:text-blue-700 hover:underline shrink-0"
            >
              View all →
            </Link>
          </div>

          <div className="flex-1 divide-y divide-border">
            {!data.alerts?.recent ? (
              <p className="p-6 text-sm text-muted-foreground">Alert details unavailable.</p>
            ) : data.alerts.recent.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground flex flex-col items-center justify-center min-h-[180px]">
                <CheckCircle2 className="w-5 h-5 text-success-foreground mb-2" />
                <p className="text-xs font-medium text-foreground">No open alerts</p>
                <p className="text-xs text-muted-foreground mt-0.5">There are no alerts to review right now.</p>
              </div>
            ) : (
              data.alerts.recent.slice(0, 4).map((alert) => (
                <div
                  key={alert.id}
                  className="px-5 py-3 hover:bg-background/70 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                      <SeverityDot severity={alert.severity} />
                      <h3 className="text-sm font-semibold text-foreground wrap-anywhere">{alert.title}</h3>
                    </div>
                    <p className="text-xs text-muted-foreground truncate">
                      <span className="font-mono text-foreground">{alert.source}</span> · {alert.message}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleResolveAlert(alert.id, alert.title)}
                    disabled={resolvingAlertId === alert.id}
                    className="shrink-0 inline-flex min-h-9 items-center gap-1 px-2.5 py-1 text-xs font-medium bg-card hover:bg-background text-foreground border border-border hover:border-slate-300 rounded-md transition-colors disabled:opacity-50"
                  >
                    {resolvingAlertId === alert.id ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Check className="w-3 h-3 text-success-foreground" />
                    )}
                    <span>Resolve</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </HoverCard>

        <HoverCard accent="emerald" className="flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-5">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-base font-bold text-foreground truncate">Cloud findings</h2>
              <span className="text-xs font-mono font-medium px-1.5 py-0.5 rounded bg-muted text-foreground tabular-nums">
                {data.cspm?.last_scan ? data.cspm.open : "—"} open
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleRunCspmScan}
                disabled={scanningCspm}
                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground disabled:opacity-50"
              >
                <RefreshCw className={`w-3 h-3 ${scanningCspm ? "animate-spin text-primary" : ""}`} />
                <span>{scanningCspm ? "Scanning..." : "Scan"}</span>
              </button>
              <Link
                href="/cspm"
                className="text-xs font-medium text-primary hover:text-blue-700 hover:underline"
              >
                View all →
              </Link>
            </div>
          </div>

          {data.cspm?.scan_status && data.cspm.scan_status !== "complete" && (
            <Link href="/cspm" className="px-5 py-3 text-xs text-warning-foreground bg-warning/5 hover:underline">
              Latest scan {data.cspm.scan_status}. {data.cspm.last_scan && "Showing the last complete scan. "}Review coverage
            </Link>
          )}
          <div className="flex-1 divide-y divide-border">
            {!data.cspm?.last_scan ? (
              <p className="p-6 text-sm text-muted-foreground">No complete AWS scan yet.</p>
            ) : data.cspm.top_open.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground flex flex-col items-center justify-center min-h-[180px]">
                <ShieldCheck className="w-5 h-5 text-success-foreground mb-2" />
                <p className="text-xs font-medium text-foreground">No open cloud findings</p>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Review cloud settings to check for changes.
                </p>
              </div>
            ) : (
              data.cspm.top_open.slice(0, 4).map((finding) => (
                <div
                  key={finding.id}
                  className="px-5 py-3 hover:bg-background/70 transition-colors flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                      <SeverityDot severity={finding.severity} />
                      <h3 className="text-sm font-semibold text-foreground wrap-anywhere">{finding.finding}</h3>
                    </div>
                    <p className="text-xs font-mono text-muted-foreground truncate">{finding.resource}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleRemediateCspm(finding.id, finding.resource)}
                    disabled={remediatingCspmId === finding.id}
                    className="shrink-0 inline-flex min-h-9 items-center gap-1 px-2.5 py-1 text-xs font-medium bg-card hover:bg-background text-blue-700 border border-border hover:border-blue-300 rounded-md transition-colors disabled:opacity-50"
                  >
                    {remediatingCspmId === finding.id ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : null}
                    <span>Mark resolved</span>
                  </button>
                </div>
              ))
            )}
          </div>
        </HoverCard>
      </div>

      <HoverCard accent="blue">
        <div className="px-5 py-4 border-b border-border flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Activity className="w-4 h-4 text-muted-foreground shrink-0" />
              <h2 id="recorded-threats" className="text-sm font-semibold text-foreground">Recent threats</h2>
              <span className="text-xs font-mono font-medium px-1.5 py-0.5 rounded bg-muted text-foreground tabular-nums">
                {filteredEvents.length} / {recentEvents.length}
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Find a recent event or update its status.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-full sm:w-56">
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 w-3.5 h-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                aria-label="Search threat incidents"
                placeholder="Filter IP, event ID, type..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="ds-input w-full py-2 pl-8 pr-8 text-sm"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-muted-foreground transition-colors duration-200 hover:text-foreground"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div role="group" aria-label="Incident severity" className="flex flex-wrap items-center rounded-lg border border-border bg-muted p-0.5 text-xs">
              {["ALL", "CRITICAL", "HIGH", "MEDIUM", "LOW"].map((sev) => (
                <button
                  key={sev}
                  type="button"
                  onClick={() => setSeverityFilter(sev)}
                  aria-pressed={severityFilter === sev}
                  className={`min-h-8 rounded px-2 text-xs font-medium transition-colors duration-200 ${
                    severityFilter === sev
                      ? "bg-card font-semibold text-primary"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {sev === "ALL" ? "All" : sev.charAt(0) + sev.slice(1).toLowerCase()}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="ds-input min-w-0 max-w-full py-2 text-sm"
            >
              <option value="ALL">All statuses</option>
              <option value="Open">Open</option>
              <option value="Investigating">Investigating</option>
              <option value="Resolved">Resolved</option>
            </select>
          </div>
        </div>

        {data.top_sources && data.top_sources.length > 0 && (
          <div className="px-5 py-2.5 border-b border-border bg-background/60 flex flex-wrap items-center gap-2 text-xs">
            <span className="text-xs font-medium text-muted-foreground mr-1">Top source IPs:</span>
            {data.top_sources.slice(0, 5).map((actor) => {
              const active = searchQuery === actor.source;
              return (
                <div
                  key={actor.source}
                  className={`inline-flex items-center gap-1.5 pl-2 pr-1 py-0.5 rounded-md border text-xs transition-colors ${
                    active
                      ? "bg-blue-50 border-blue-300 text-blue-800"
                      : "bg-card border-border text-foreground hover:border-slate-300"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSearchQuery(active ? "" : actor.source)}
                    aria-pressed={active}
                    className="inline-flex items-center gap-1.5 font-mono"
                    title={`Filter events by ${actor.source} (${actor.types.join(", ")})`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        actor.max_severity === "CRITICAL"
                          ? "bg-red-600"
                          : actor.max_severity === "HIGH"
                          ? "bg-amber-500"
                          : "bg-primary"
                      }`}
                    />
                    <span>{actor.source}</span>
                    <span className="text-muted-foreground">({actor.count})</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(actor.source)}
                    className="p-0.5 text-muted-foreground hover:text-foreground rounded"
                    title="Copy IP address"
                  >
                    {copiedIp === actor.source ? (
                      <Check className="w-3 h-3 text-success-foreground" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                  </button>
                </div>
              );
            })}
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="text-xs text-muted-foreground hover:text-foreground underline ml-1"
              >
                Clear
              </button>
            )}
          </div>
        )}

        <div className="overflow-x-auto">
          <table aria-labelledby="recorded-threats" className="w-full text-left text-xs tabular-nums">
            <thead className="text-xs text-muted-foreground uppercase tracking-wider bg-background/70 border-b border-border">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold whitespace-nowrap">Event ID & Time</th>
                <th scope="col" className="px-4 py-2.5 font-semibold whitespace-nowrap">Classification</th>
                <th scope="col" className="px-4 py-2.5 font-semibold whitespace-nowrap">Source IP</th>
                <th scope="col" className="px-4 py-2.5 font-semibold whitespace-nowrap">Destination</th>
                <th scope="col" className="px-4 py-2.5 font-semibold whitespace-nowrap">Severity</th>
                <th scope="col" className="px-4 py-2.5 font-semibold whitespace-nowrap">Status</th>
                <th scope="col" className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredEvents.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted-foreground">
                    <p className="text-xs font-medium text-foreground">No events match the active filters.</p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setSeverityFilter("ALL");
                        setStatusFilter("ALL");
                      }}
                      className="mt-1.5 text-xs text-primary hover:underline font-medium"
                    >
                      Reset filters
                    </button>
                  </td>
                </tr>
              ) : (
                filteredEvents.map((event) => {
                  const isUpdating = updatingThreatId === event.id;
                  return (
                    <tr key={event.id} className="hover:bg-background/80 transition-colors">
                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="font-mono font-medium text-foreground">{event.id}</div>
                        <div className="text-xs font-mono text-muted-foreground tabular-nums">{event.time}</div>
                      </td>

                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="font-medium text-foreground flex items-center gap-1.5">
                          <span>{event.type}</span>
                          {event.simulated && (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-muted text-muted-foreground border border-border">
                              Simulated
                            </span>
                          )}
                        </div>
                        {typeof event.confidence === "number" && (
                          <div className="text-xs font-mono text-muted-foreground tabular-nums">
                            {Math.round(event.confidence * 100)}% confidence
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="font-mono text-foreground">{event.source}</span>
                          <button
                            type="button"
                            onClick={() => copyToClipboard(event.source)}
                            className="p-0.5 text-muted-foreground hover:text-foreground rounded"
                            title="Copy IP"
                          >
                            {copiedIp === event.source ? (
                              <Check className="w-3 h-3 text-success-foreground" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="px-4 py-2.5 whitespace-nowrap font-mono text-xs text-muted-foreground">
                        {event.destination || "api-gateway:443"}
                      </td>

                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <SeverityDot severity={event.severity} />
                      </td>

                      <td className="px-4 py-2.5 whitespace-nowrap">
                        <div className="inline-flex items-center rounded-md border border-border bg-background p-0.5">
                          {(["Open", "Investigating", "Resolved"] as const).map((st) => {
                            const isCurrent = event.status.toLowerCase() === st.toLowerCase();
                            return (
                              <button
                                key={st}
                                type="button"
                                disabled={isUpdating}
                                aria-pressed={isCurrent}
                                onClick={() => handleUpdateThreatStatus(event.id, st)}
                                className={`px-2 py-0.5 text-xs font-medium rounded transition-colors ${
                                  isCurrent
                                    ? st === "Open"
                                      ? "bg-card text-red-700"
                                      : st === "Investigating"
                                      ? "bg-card text-amber-700"
                                      : "bg-card text-emerald-700"
                                    : "text-muted-foreground hover:text-foreground"
                                } disabled:opacity-50`}
                              >
                                {isUpdating && isCurrent ? (
                                  <Loader2 className="w-3 h-3 animate-spin inline" />
                                ) : (
                                  st
                                )}
                              </button>
                            );
                          })}
                        </div>
                      </td>

                      <td className="px-4 py-2.5 whitespace-nowrap text-right">
                        <Link
                          href={`/assistant?q=Analyze attack event ${event.id} of type ${event.type} from IP ${event.source} and suggest immediate remediation.`}
                          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:text-blue-700 hover:underline"
                        >
                          <span>Investigate</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="px-5 py-3 border-t border-border bg-background/50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-muted-foreground">
          <span>
            Showing {filteredEvents.length} of {recentEvents.length} most recent incidents
          </span>
          <Link
            href="/threats"
            className="text-primary hover:text-blue-700 font-medium hover:underline inline-flex items-center gap-1"
          >
            View all threats <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </HoverCard>

      <ActivityDetails data={data} />
    </div>
  );
}
