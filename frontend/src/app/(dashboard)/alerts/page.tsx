"use client";

import { API_URL, WS_URL, apiFetch as fetch, getCachedData, setCachedData, websocketProtocols } from "@/lib/api";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Bell,
  CheckCircle2,
  Clock,
  Loader2,
  Radio,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from "lucide-react";
import { HoverCard, HoverTileOverlay, handleSpotlightMove } from "@/components/ui/HoverCard";
import { SeverityBadge } from "@/components/ui/SeverityBadge";

interface AlertData {
  id: string;
  time: string;
  title: string;
  severity: string;
  source: string;
  message: string;
  status: string;
}

interface LiveBanner {
  kind: "threat" | "policy";
  text: string;
}

function normalizeSeverity(value: string): "CRITICAL" | "HIGH" | "MEDIUM" | "LOW" {
  const upper = (value || "").toUpperCase();
  if (upper === "CRITICAL" || upper === "HIGH" || upper === "MEDIUM" || upper === "LOW") return upper;
  return "LOW";
}

export default function AlertsPage() {
  const cachedAlerts = getCachedData<{ alerts?: AlertData[] }>("/api/alerts")?.alerts ?? null;
  const [alerts, setAlerts] = useState<AlertData[]>(Array.isArray(cachedAlerts) ? cachedAlerts : []);
  const [loading, setLoading] = useState(!Array.isArray(cachedAlerts));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [resolvingId, setResolvingId] = useState<string | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [lastNotification, setLastNotification] = useState<LiveBanner | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [severityFilter, setSeverityFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const wsRef = useRef<WebSocket | null>(null);

  const fetchAlerts = () => {
    fetch(`${API_URL}/api/alerts`)
      .then((res) => {
        if (!res.ok) throw new Error("Could not load alerts");
        return res.json();
      })
      .then((data) => {
        setCachedData("/api/alerts", data);
        setAlerts(Array.isArray(data.alerts) ? data.alerts : []);
        setError("");
      })
      .catch(() => {
        setError("Could not load alerts. Check the backend connection.");
      })
      .finally(() => {
        setLoading(false);
        setRefreshing(false);
      });
  };

  const handleManualRefresh = () => {
    setRefreshing(true);
    fetchAlerts();
  };

  useEffect(() => {
    fetchAlerts();
    const interval = setInterval(() => {
      if (typeof document === "undefined" || !document.hidden) fetchAlerts();
    }, 10000);
    let closed = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

    const connectWs = () => {
      try {
        const ws = new WebSocket(WS_URL, websocketProtocols());
        wsRef.current = ws;

        ws.onopen = () => setWsConnected(true);

        ws.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === "NEW_THREAT") {
              setLastNotification({
                kind: "threat",
                text: `Real-time alert: ${data.threat.type} detected from ${data.threat.source}`,
              });
              fetchAlerts();
            } else if (data.type === "ALERT_RESOLVED") {
              setAlerts((prev) => prev.map((a) => (a.id === data.alert_id ? { ...a, status: "Resolved" } : a)));
            } else if (data.type === "AUDIT_FINDING_RESOLVED") {
              fetchAlerts();
            } else if (data.type === "CSPM_REMEDIATED") {
              setLastNotification({
                kind: "policy",
                text: `Policy resolved for resource: ${data.finding_id}`,
              });
              fetchAlerts();
            }
          } catch (e) {
            console.error("Failed to parse ws event:", e);
          }
        };

        ws.onclose = () => {
          setWsConnected(false);
          if (!closed) reconnectTimer = setTimeout(connectWs, 3000);
        };

        ws.onerror = () => setWsConnected(false);
      } catch (err) {
        console.error("WS error:", err);
      }
    };

    connectWs();

    return () => {
      closed = true;
      clearInterval(interval);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, []);

  const resolveAlert = (id: string) => {
    setResolvingId(id);
    fetch(`${API_URL}/api/alerts/resolve/${encodeURIComponent(id)}`, { method: "POST" })
      .then((response) => {
        if (!response.ok) throw new Error("Could not resolve alert");
        setAlerts((prev) => prev.map((a) => (a.id === id ? { ...a, status: "Resolved" } : a)));
      })
      .catch(() => setError("Could not resolve the alert. Please try again."))
      .finally(() => setResolvingId(null));
  };

  const activeAlerts = useMemo(() => alerts.filter((a) => a.status === "Active"), [alerts]);
  const resolvedAlerts = useMemo(() => alerts.filter((a) => a.status !== "Active"), [alerts]);
  const criticalCount = useMemo(
    () => activeAlerts.filter((a) => a.severity.toLowerCase() === "critical").length,
    [activeAlerts]
  );
  const highCount = useMemo(
    () => activeAlerts.filter((a) => a.severity.toLowerCase() === "high").length,
    [activeAlerts]
  );

  const filteredAlerts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return alerts.filter((alert) => {
      const matchesStatus = statusFilter === "ALL" || alert.status.toLowerCase() === statusFilter.toLowerCase();
      const matchesSeverity = severityFilter === "ALL" || alert.severity.toUpperCase() === severityFilter;
      const matchesSearch =
        !q ||
        [alert.title, alert.message, alert.source, alert.id, alert.severity].some((v) =>
          (v || "").toLowerCase().includes(q)
        );
      return matchesStatus && matchesSeverity && matchesSearch;
    });
  }, [alerts, searchQuery, severityFilter, statusFilter]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto space-y-5" role="status" aria-label="Loading alert center">
        <div className="h-20 rounded-lg bg-white border border-border animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-24 rounded-lg bg-white border border-border animate-pulse" />
          ))}
        </div>
        <div className="h-80 rounded-lg bg-white border border-border animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-5 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-600 shrink-0">
            <Bell className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">
              Alert & Notification Stream
            </h1>
            <p className="text-xs text-muted mt-0.5">
              Real-time event-driven incident broadcast and SOC response queue
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div
            aria-live="polite"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium border border-border bg-white shadow-xs whitespace-nowrap"
          >
            <Radio
              className={`w-3.5 h-3.5 ${wsConnected ? "text-emerald-600 animate-pulse" : "text-slate-400"}`}
              aria-hidden="true"
            />
            <span className={wsConnected ? "text-emerald-700" : "text-muted"}>
              {wsConnected ? "Live WebSocket Stream" : "Reconnecting Stream..."}
            </span>
          </div>

          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-border bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors shadow-xs disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-primary" : ""}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      <section
        aria-label="Alert summary metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border rounded-lg border border-border bg-white shadow-xs hover:shadow-md transition-shadow duration-300 overflow-hidden"
      >
        {[
          {
            label: "Total Logged",
            value: alerts.length,
            sub: "Tracked alert events",
            accent: "blue" as const,
            tone: "text-foreground",
          },
          {
            label: "Active Queue",
            value: activeAlerts.length,
            sub: `${highCount} high priority`,
            accent: "amber" as const,
            tone: "text-amber-700",
          },
          {
            label: "Critical Open",
            value: criticalCount,
            sub: "Immediate triage required",
            accent: "rose" as const,
            tone: criticalCount > 0 ? "text-red-700" : "text-foreground",
          },
          {
            label: "Resolved",
            value: resolvedAlerts.length,
            sub: "Closed incident alerts",
            accent: "emerald" as const,
            tone: "text-emerald-700",
          },
        ].map((tile) => (
          <div
            key={tile.label}
            onMouseMove={handleSpotlightMove}
            className="relative overflow-hidden group p-4 transition-colors"
          >
            <HoverTileOverlay accent={tile.accent} />
            <div className="relative z-10 flex flex-col justify-between gap-1.5">
              <span className="text-xs font-medium text-muted">{tile.label}</span>
              <span className={`text-2xl font-semibold font-mono tabular-nums ${tile.tone}`}>{tile.value}</span>
              <span className="text-[11px] text-muted">{tile.sub}</span>
            </div>
          </div>
        ))}
      </section>

      {lastNotification && (
        <div
          role="status"
          aria-live="polite"
          className={`p-3 rounded-lg border text-xs flex items-center justify-between gap-3 shadow-xs ${
            lastNotification.kind === "threat"
              ? "bg-red-50 border-red-200 text-red-900"
              : "bg-emerald-50 border-emerald-200 text-emerald-900"
          }`}
        >
          <div className="flex items-center gap-2 font-medium min-w-0">
            {lastNotification.kind === "threat" ? (
              <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
            )}
            <span className="truncate">{lastNotification.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setLastNotification(null)}
            aria-label="Dismiss notification"
            className="text-xs font-semibold underline shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button type="button" onClick={handleManualRefresh} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      <HoverCard accent="rose">
        <div className="px-5 py-3.5 border-b border-border flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/60">
          <div className="relative flex-1 max-w-md">
            <Search
              className="pointer-events-none w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search alerts"
              placeholder="Filter by title, source, message, or ID..."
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

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-md border border-border">
              {["ALL", "CRITICAL", "HIGH", "MEDIUM", "LOW"].map((sev) => (
                <button
                  key={sev}
                  type="button"
                  aria-pressed={severityFilter === sev}
                  onClick={() => setSeverityFilter(sev)}
                  className={`px-2 py-1 rounded text-[11px] font-medium transition-colors whitespace-nowrap ${
                    severityFilter === sev
                      ? "bg-white text-foreground shadow-xs"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {sev === "ALL" ? "All" : sev.charAt(0) + sev.slice(1).toLowerCase()}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter by alert status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-xs bg-white border border-border rounded-md px-2.5 py-1.5 text-slate-700 focus:outline-none focus:border-primary"
            >
              <option value="ALL">All statuses</option>
              <option value="Active">Active</option>
              <option value="Resolved">Resolved</option>
            </select>
          </div>
        </div>

        <div className="px-5 py-2.5 border-b border-border bg-white flex items-center justify-between text-xs text-muted tabular-nums">
          <span>
            Showing {filteredAlerts.length} of {alerts.length} alerts
          </span>
          {(searchQuery || severityFilter !== "ALL" || statusFilter !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSeverityFilter("ALL");
                setStatusFilter("ALL");
              }}
              className="text-primary font-medium hover:underline"
            >
              Reset filters
            </button>
          )}
        </div>

        {filteredAlerts.length === 0 && !error ? (
          <div className="p-10 text-center flex flex-col items-center justify-center gap-2">
            <CheckCircle2 className="w-6 h-6 text-emerald-600" aria-hidden="true" />
            <p className="text-sm font-semibold text-foreground">
              {alerts.length === 0 ? "No security alerts logged" : "No alerts match your active filters"}
            </p>
            <p className="text-xs text-muted max-w-md">
              {alerts.length === 0
                ? "All monitored streams are currently quiet. Real-time events will appear here automatically."
                : "Try adjusting your search query, severity filter, or status selection."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {filteredAlerts.map((alert) => {
              const isResolved = alert.status !== "Active";
              const isResolving = resolvingId === alert.id;
              return (
                <div
                  key={alert.id}
                  className={`px-5 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                    isResolved ? "bg-slate-50/70 opacity-75" : "hover:bg-slate-50/70"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={normalizeSeverity(alert.severity)} />
                      <h2 className="text-sm font-semibold text-foreground break-words">{alert.title}</h2>
                    </div>
                    <p className="text-xs text-muted max-w-3xl leading-relaxed">{alert.message}</p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                        {new Date(alert.time).toLocaleString()}
                      </span>
                      <span>Source: {alert.source}</span>
                      <span className="text-slate-500">ID: {alert.id}</span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {!isResolved ? (
                      <button
                        type="button"
                        onClick={() => resolveAlert(alert.id)}
                        disabled={resolvingId !== null}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-white border border-border hover:border-emerald-300 hover:bg-emerald-50 text-slate-700 hover:text-emerald-800 rounded-md text-xs font-semibold transition-colors shadow-xs disabled:opacity-50"
                      >
                        {isResolving ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                        )}
                        <span>{isResolving ? "Resolving..." : "Resolve alert"}</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-emerald-700 text-xs font-semibold bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200 whitespace-nowrap">
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                        Resolved
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </HoverCard>
    </div>
  );
}
