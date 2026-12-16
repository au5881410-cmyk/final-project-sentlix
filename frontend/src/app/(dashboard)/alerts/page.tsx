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
import { HoverCard } from "@/components/ui/HoverCard";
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
        <div className="ds-panel h-20 animate-pulse" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="ds-panel h-24 animate-pulse" />
          ))}
        </div>
        <div className="ds-panel h-80 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-panel pb-12">
      <header className="flex flex-col justify-between gap-4 md:flex-row md:items-start">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
            <Bell className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="ds-page-heading">
              Alert & Notification Stream
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Triage and resolve live security alerts.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            aria-live="polite"
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium"
          >
            <Radio
              className={`w-3.5 h-3.5 ${wsConnected ? "text-success" : "text-muted-foreground"}`}
              aria-hidden="true"
            />
            <span className={wsConnected ? "text-success-foreground" : "text-muted-foreground"}>
              {wsConnected ? "Live WebSocket Stream" : "Reconnecting Stream..."}
            </span>
          </div>

          <button
            type="button"
            onClick={handleManualRefresh}
            disabled={refreshing}
            className="ds-button ds-button-secondary"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin text-primary" : ""}`} aria-hidden="true" />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      <div role="group" aria-label="Filter alerts" className="ds-panel p-control sm:p-panel">
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:flex-nowrap">
          <div className="relative min-w-0 basis-full sm:basis-auto sm:flex-1 lg:max-w-sm">
            <Search
              className="pointer-events-none w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search alerts"
              placeholder="Search title, source or ID"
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
            aria-label="Filter by alert severity"
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            className="ds-input min-w-0 flex-1 sm:flex-none"
          >
            <option value="ALL">All severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <select
            aria-label="Filter by alert status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="ds-input min-w-0 flex-1 sm:flex-none"
          >
            <option value="ALL">All statuses</option>
            <option value="Active">Active</option>
            <option value="Resolved">Resolved</option>
          </select>
        </div>
      </div>

      <dl aria-label="Alert summary metrics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          {
            label: "Total Logged",
            value: alerts.length,
            sub: "Tracked alert events",
            tone: "text-foreground",
          },
          {
            label: "Active Queue",
            value: activeAlerts.length,
            sub: `${highCount} high priority`,
            tone: "text-warning-foreground",
          },
          {
            label: "Critical Open",
            value: criticalCount,
            sub: "Immediate triage required",
            tone: criticalCount > 0 ? "text-critical-foreground" : "text-foreground",
          },
          {
            label: "Resolved",
            value: resolvedAlerts.length,
            sub: "Closed incident alerts",
            tone: "text-success-foreground",
          },
        ].map((tile) => (
          <div key={tile.label} className="ds-panel min-w-0 space-y-1 p-control sm:p-panel">
            <dt className="text-xs font-semibold text-muted-foreground">{tile.label}</dt>
            <dd className={`font-mono text-2xl font-semibold tabular-nums ${tile.tone}`}>{tile.value}</dd>
            <dd className="text-xs text-muted-foreground">{tile.sub}</dd>
          </div>
        ))}
      </dl>

      {lastNotification && (
        <div
          role="status"
          aria-live="polite"
          className={`p-3 rounded-lg border text-xs flex flex-wrap items-center justify-between gap-3 ${
            lastNotification.kind === "threat"
              ? "bg-destructive/5 border-destructive/25 text-critical-foreground"
              : "bg-success/5 border-success/25 text-success-foreground"
          }`}
        >
          <div className="flex items-center gap-2 font-medium min-w-0">
            {lastNotification.kind === "threat" ? (
              <ShieldAlert className="w-4 h-4 text-critical-foreground shrink-0" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-success-foreground shrink-0" aria-hidden="true" />
            )}
            <span className="[overflow-wrap:anywhere]">{lastNotification.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setLastNotification(null)}
            aria-label="Dismiss notification"
            className="ds-button ds-button-quiet shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/25 bg-destructive/5 px-4 py-3 text-xs text-critical-foreground"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button type="button" onClick={handleManualRefresh} className="ds-button ds-button-quiet">
            Retry
          </button>
        </div>
      )}

      <HoverCard ariaLabelledBy="alerts-heading">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-control sm:p-panel">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="alerts-heading" className="text-sm font-semibold">Incident queue</h2>
            <span role="status" className="rounded border border-border bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground tabular-nums">
              {filteredAlerts.length} of {alerts.length}
            </span>
          </div>
          {(searchQuery || severityFilter !== "ALL" || statusFilter !== "ALL") && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSeverityFilter("ALL");
                setStatusFilter("ALL");
              }}
              className="ds-button ds-button-quiet"
            >
              Reset filters
            </button>
          )}
        </div>

        {filteredAlerts.length === 0 && !error ? (
          <div className="p-10 text-center flex flex-col items-center justify-center gap-2">
            <CheckCircle2 className="w-6 h-6 text-success-foreground" aria-hidden="true" />
            <p className="text-sm font-semibold text-foreground">
              {alerts.length === 0 ? "No security alerts logged" : "No alerts match your active filters"}
            </p>
            <p className="text-xs text-muted-foreground max-w-md">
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
                  className={`flex flex-col justify-between gap-3 p-control transition-colors sm:p-panel md:flex-row md:items-center ${
                    isResolved ? "bg-background" : "hover:bg-background"
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={normalizeSeverity(alert.severity)} />
                      <h3 className="text-sm font-semibold text-foreground [overflow-wrap:anywhere]">{alert.title}</h3>
                    </div>
                    <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">{alert.message}</p>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-xs text-muted-foreground tabular-nums [overflow-wrap:anywhere]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                        {new Date(alert.time).toLocaleString()}
                      </span>
                      <span>Source: {alert.source}</span>
                      <span>ID: {alert.id}</span>
                    </div>
                  </div>

                  <div className="shrink-0">
                    {!isResolved ? (
                      <button
                        type="button"
                        onClick={() => resolveAlert(alert.id)}
                        disabled={resolvingId !== null}
                        className="ds-button ds-button-secondary"
                      >
                        {isResolving ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5 text-success-foreground" aria-hidden="true" />
                        )}
                        <span>{isResolving ? "Resolving..." : "Resolve alert"}</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-success-foreground text-xs font-semibold bg-success/5 px-2.5 py-1 rounded-md border border-success/25 whitespace-nowrap">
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
