"use client";

import { API_URL, apiFetch as fetch, getCachedData, setCachedData } from "@/lib/api";
import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import {
  BarChart2,
  Shield,
  AlertTriangle,
  CheckCircle2,
  CircleDot,
  Globe,
  Copy,
  Check,
  Search,
  X,
  Sparkles,
  RefreshCw,
  ArrowUpRight,
  ChevronRight,
  ClipboardList,
  TrendingUp,
  Activity,
} from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";

interface AnalyticsData {
  trend: {
    date: string;
    critical: number;
    high: number;
    medium: number;
    low?: number;
  }[];
  severity_distribution: {
    name: string;
    value: number;
  }[];
  audit_distribution: { name: string; value: number }[];
  audit_summary: {
    total: number;
    open: number;
    resolved: number;
    recent: {
      id: string;
      target: string;
      title: string;
      severity: string;
      status: string;
      time: string;
    }[];
  };
}

const COLORS: Record<string, string> = {
  Critical: "var(--color-destructive)",
  High: "var(--color-warning)",
  Medium: "var(--color-primary)",
  Low: "var(--color-muted-foreground)",
};

export default function AnalyticsPage() {
  const cachedAnalytics = getCachedData<AnalyticsData>("/api/analytics");
  const [data, setData] = useState<AnalyticsData | null>(cachedAnalytics);
  const [loading, setLoading] = useState(cachedAnalytics === null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState(false);
  const [copiedTarget, setCopiedTarget] = useState<string | null>(null);

  const [observationSearch, setObservationSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");

  const copyToClipboard = (text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedTarget(text);
    setTimeout(() => setCopiedTarget((cur) => (cur === text ? null : cur)), 2000);
  };

  const fetchAnalytics = async () => {
    try {
      const res = await fetch(`${API_URL}/api/analytics`);
      if (!res.ok) throw new Error("Could not load analytics");
      const json = await res.json();
      setCachedData("/api/analytics", json);
      setData(json);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    void fetchAnalytics();
  };

  useEffect(() => {
    let isCancelled = false;

    const loadInitialData = async () => {
      try {
        const res = await fetch(`${API_URL}/api/analytics`);
        if (!res.ok) throw new Error("Could not load analytics");
        const json = await res.json();
        if (!isCancelled) {
          setCachedData("/api/analytics", json);
          setData(json);
          setError(false);
        }
      } catch {
        if (!isCancelled) setError(true);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    void loadInitialData();

    const timer = setInterval(() => {
      void fetchAnalytics();
    }, 12000);

    return () => {
      isCancelled = true;
      clearInterval(timer);
    };
  }, []);

  const filteredObservations = useMemo(() => {
    if (!data?.audit_summary?.recent) return [];
    return data.audit_summary.recent.filter((obs) => {
      const query = observationSearch.trim().toLowerCase();
      const matchesSearch =
        query === "" ||
        obs.title.toLowerCase().includes(query) ||
        obs.target.toLowerCase().includes(query) ||
        obs.id.toLowerCase().includes(query);

      const matchesSeverity =
        severityFilter === "ALL" || obs.severity.toUpperCase() === severityFilter;

      const matchesStatus =
        statusFilter === "ALL" || obs.status.toLowerCase() === statusFilter.toLowerCase();

      return matchesSearch && matchesSeverity && matchesStatus;
    });
  }, [data, observationSearch, severityFilter, statusFilter]);

  const totalThreatEvents = useMemo(() => {
    if (!data?.severity_distribution) return 0;
    return data.severity_distribution.reduce((acc, curr) => acc + curr.value, 0);
  }, [data]);

  const criticalThreats = useMemo(() => {
    if (!data?.severity_distribution) return 0;
    return (
      data.severity_distribution.find((item) => item.name.toLowerCase() === "critical")?.value ?? 0
    );
  }, [data]);

  const highThreats = useMemo(() => {
    if (!data?.severity_distribution) return 0;
    return (
      data.severity_distribution.find((item) => item.name.toLowerCase() === "high")?.value ?? 0
    );
  }, [data]);

  if (error) {
    return (
      <div className="p-12 text-center" role="alert">
        <div className="w-12 h-12 rounded-full bg-red-50 text-critical-foreground flex items-center justify-center mx-auto mb-3">
          <AlertTriangle className="w-6 h-6" />
        </div>
        <p className="text-sm font-semibold text-foreground">Could not load analytics telemetry.</p>
        <p className="text-xs text-muted-foreground mt-1">Please verify backend service status and retry.</p>
        <button
          className="ds-button ds-button-secondary mt-4"
          onClick={() => void fetchAnalytics()}
        >
          Retry Connection
        </button>
      </div>
    );
  }

  if (loading || !data) {
    return (
      <div className="p-16 text-center text-muted-foreground flex flex-col items-center justify-center gap-3">
        <RefreshCw className="w-8 h-8 text-primary animate-spin" />
        <p className="font-semibold text-sm text-foreground">Synthesizing Security Analytics...</p>
        <p className="text-xs text-muted-foreground max-w-sm">
          Aggregating 30-day threat distributions and DevSecOps audit evidence.
        </p>
      </div>
    );
  }

  return (
    <div className="min-w-0 max-w-[1440px] mx-auto space-y-6 pb-12">
      <header
        className="flex min-w-0 flex-col justify-between gap-4 border-b border-border pb-4 xl:flex-row xl:items-end"
      >
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="p-3 bg-blue-50 border border-blue-200/80 rounded-xl text-primary shrink-0">
            <BarChart2 className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="ds-page-heading">
                Security Analytics & Threat Intelligence
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border bg-blue-50 text-blue-700 border-blue-200 whitespace-nowrap">
                <Activity className="w-3 h-3 text-primary" />
                30-Day Velocity Horizon
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Historical attack vectors, multi-severity incident timelines, and synthesized DevSecOps audit discoveries.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            onClick={handleManualRefresh}
            disabled={isRefreshing}
            className="ds-button ds-button-secondary"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-primary" : "text-muted-foreground"}`} />
            <span>{isRefreshing ? "Refreshing..." : "Sync Analytics"}</span>
          </button>

          <Link
            href="/assistant?q=Provide executive analysis of the 30-day threat trend and prioritize our open audit observations."
            className="ds-button ds-button-primary"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Ask Copilot</span>
          </Link>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div
          className="ds-panel min-w-0 overflow-hidden p-4 flex flex-col justify-between"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Threat Events</span>
            <div className="p-2 bg-blue-50 text-primary rounded-lg">
              <Shield className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-2xl font-bold font-mono text-foreground">
                {totalThreatEvents}
              </span>
              <span className="text-xs font-mono text-muted-foreground">30-day recorded</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
              <span>{criticalThreats + highThreats} Critical/High</span>
              <span>•</span>
              <span className="text-primary font-medium">IDS Classified</span>
            </div>
          </div>
        </div>

        <div
          className="ds-panel min-w-0 overflow-hidden p-4 flex flex-col justify-between"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Critical Incidents</span>
            <div className="p-2 bg-red-50 text-critical-foreground rounded-lg">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-2xl font-bold font-mono text-critical-foreground">
                {criticalThreats}
              </span>
              <span className="text-xs font-mono font-semibold text-warning-foreground">
                +{highThreats} High
              </span>
            </div>
            <div className="mt-2 text-xs text-muted-foreground">
              Immediate containment candidates
            </div>
          </div>
        </div>

        <div
          className="ds-panel min-w-0 overflow-hidden p-4 flex flex-col justify-between"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Open Observations</span>
            <div className="p-2 bg-amber-50 text-warning-foreground rounded-lg">
              <CircleDot className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-2xl font-bold font-mono text-warning-foreground">
                {data.audit_summary.open}
              </span>
              <span className="text-xs font-mono text-muted-foreground">of {data.audit_summary.total}</span>
            </div>
            <div className="mt-2 text-xs text-muted-foreground">
              Candidate findings awaiting resolution
            </div>
          </div>
        </div>

        <div
          className="ds-panel min-w-0 overflow-hidden p-4 flex flex-col justify-between"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Remediated Findings</span>
            <div className="p-2 bg-emerald-50 text-success-foreground rounded-lg">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-2xl font-bold font-mono text-success-foreground">
                {data.audit_summary.resolved}
              </span>
              <span className="text-xs font-semibold text-emerald-700">Verified</span>
            </div>
            <div className="mt-2 text-xs text-muted-foreground">
              Enforced across infrastructure targets
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <div
          className="ds-panel flex min-w-0 flex-col justify-between overflow-hidden p-4 sm:p-5 xl:col-span-8"
        >

          <div>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
              <div>
                <h2 className="text-base font-bold text-foreground flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-primary" />
                  30-Day Threat Incident Velocity
                </h2>
                <p className="text-xs text-muted-foreground">Daily distribution of recorded attack events by severity</p>
              </div>
              <div className="flex items-center gap-3 text-[11px] shrink-0">
                <span className="flex items-center gap-1 font-medium text-foreground">
                  <span className="w-2.5 h-2.5 rounded-xs bg-destructive" /> Critical
                </span>
                <span className="flex items-center gap-1 font-medium text-foreground">
                  <span className="w-2.5 h-2.5 rounded-xs bg-warning" /> High
                </span>
                <span className="flex items-center gap-1 font-medium text-foreground">
                  <span className="w-2.5 h-2.5 rounded-xs bg-primary" /> Medium
                </span>
              </div>
            </div>

            <div className="h-[340px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
                  <XAxis dataKey="date" stroke="var(--color-muted-foreground)" fontSize={11} tickMargin={8} minTickGap={28} tickLine={false} />
                  <YAxis stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} allowDecimals={false} width={28} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--color-card)",
                      borderRadius: "8px",
                      border: "1px solid var(--color-border)",
                      fontSize: "12px",
                      boxShadow: "var(--shadow-sm)",
                    }}
                  />
                  <Area isAnimationActive={false} type="monotone" dataKey="critical" stackId="1" stroke={COLORS.Critical} fill={COLORS.Critical} fillOpacity={0.24} />
                  <Area isAnimationActive={false} type="monotone" dataKey="high" stackId="1" stroke={COLORS.High} fill={COLORS.High} fillOpacity={0.24} />
                  <Area isAnimationActive={false} type="monotone" dataKey="medium" stackId="1" stroke={COLORS.Medium} fill={COLORS.Medium} fillOpacity={0.24} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
            <span>Includes live sensor events & authenticated test traffic</span>
            <Link href="/threats" className="text-primary hover:underline font-medium whitespace-nowrap shrink-0">
              Explore Threat Stream →
            </Link>
          </div>
        </div>

        <div
          className="ds-panel flex min-w-0 flex-col justify-between overflow-hidden p-4 sm:p-5 xl:col-span-4"
        >

          <div>
            <div className="flex items-center justify-between mb-2">
              <h2 className="text-base font-bold text-foreground">Severity Distribution</h2>
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200">
                {totalThreatEvents} Events
              </span>
            </div>
            <p className="text-xs text-muted-foreground mb-4">Breakdown by CVSS severity impact</p>

            <div className="h-[210px] w-full">
              {data.severity_distribution.every((item) => item.value === 0) ? (
                <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                  No threat events recorded in this window.
                </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      isAnimationActive={false}
                      data={data.severity_distribution}
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
                      outerRadius={85}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {data.severity_distribution.map((entry, index) => (
                        <Cell
                          key={`cell-${index}`}
                          fill={COLORS[entry.name as keyof typeof COLORS] || "var(--color-muted-foreground)"}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--color-card)",
                        borderRadius: "8px",
                        border: "1px solid var(--color-border)",
                        fontSize: "12px",
                      }}
                    />
                    <Legend iconSize={8} wrapperStyle={{ fontSize: "11px" }} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </div>

            <div className="mt-4 pt-4 border-t border-border space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Audit Findings by Severity
              </div>
              <div className="grid grid-cols-2 gap-2">
                {data.audit_distribution.map((item) => (
                  <div
                    key={item.name}
                    className="p-2 rounded-lg bg-background border border-border/80 flex items-center justify-between text-xs"
                  >
                    <span className="flex items-center gap-1.5 font-medium text-foreground">
                      <span
                        className="w-2 h-2 rounded-full"
                        style={{ backgroundColor: COLORS[item.name as keyof typeof COLORS] || "var(--color-muted-foreground)" }}
                      />
                      {item.name}
                    </span>
                    <span className="font-mono font-bold text-foreground">{item.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
            <span>Classified with ML Random Forest</span>
            <Link href="/devsecops" className="text-primary hover:underline font-medium whitespace-nowrap shrink-0">
              DevSecOps →
            </Link>
          </div>
        </div>
      </div>

      <section aria-labelledby="analytics-observations" className="ds-panel min-w-0 overflow-hidden">
        <div>
          <div className="p-5 sm:p-6 border-b border-border/70 bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start sm:items-center gap-3 min-w-0">
              <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl border border-purple-100 shrink-0">
                <ClipboardList className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 id="analytics-observations" className="text-base font-bold text-foreground sm:text-lg">
                    Audit Observations & Reconnaissance Evidence
                  </h2>
                  <span className="inline-flex items-center whitespace-nowrap shrink-0 text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-purple-50 text-purple-700 border border-purple-200">
                    {data.audit_summary.total} total
                  </span>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {data.audit_summary.open} open action items • {data.audit_summary.resolved} resolved across all target assessment stages.
                </p>
              </div>
            </div>

            <Link
              href="/devsecops"
              className="ds-button ds-button-secondary shrink-0 self-start sm:self-auto"
            >
              <span>Audit Center</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="px-5 sm:px-6 py-3 border-b border-border bg-background/70 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative w-full lg:w-80">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 w-3.5 h-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                aria-label="Search audit observations"
                placeholder="Search observation, target..."
                value={observationSearch}
                onChange={(e) => setObservationSearch(e.target.value)}
                className="ds-input w-full py-2 pl-9 pr-8 text-sm"
              />
              {observationSearch && (
                <button
                  type="button"
                  aria-label="Clear observation search"
                  onClick={() => setObservationSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-muted-foreground transition-colors duration-200 hover:text-foreground"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Observation severity" className="flex flex-wrap items-center rounded-lg border border-border bg-card p-0.5 text-xs font-medium">
                {["ALL", "CRITICAL", "HIGH", "MEDIUM", "LOW"].map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => setSeverityFilter(sev)}
                    aria-pressed={severityFilter === sev}
                    className={`min-h-8 px-2.5 rounded-md border border-transparent transition-colors duration-200 whitespace-nowrap ${
                      severityFilter === sev
                        ? "bg-primary/10 text-primary border-primary/20 font-semibold"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {sev}
                  </button>
                ))}
              </div>

              <select
                aria-label="Filter observations by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="ds-input min-w-0 max-w-full py-2 text-sm"
              >
                <option value="ALL">All Statuses</option>
                <option value="Open">Open</option>
                <option value="Resolved">Resolved</option>
              </select>

              <span className="text-[11px] font-mono text-muted-foreground px-2 py-1 rounded-md bg-card border border-border/80 whitespace-nowrap">
                {filteredObservations.length} shown
              </span>
            </div>
          </div>

          <div className="p-5 sm:p-6">
            {filteredObservations.length === 0 ? (
              <div className="p-8 text-center text-muted-foreground border border-dashed border-border rounded-xl bg-background/50 flex flex-col items-center justify-center">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto mb-2 opacity-80" />
                <p className="text-xs font-semibold text-foreground">No audit observations match this criteria.</p>
                <p className="text-[11px] text-muted-foreground mt-0.5">Try resetting the search keyword or severity filters.</p>
                {(observationSearch || severityFilter !== "ALL" || statusFilter !== "ALL") && (
                  <button
                    onClick={() => {
                      setObservationSearch("");
                      setSeverityFilter("ALL");
                      setStatusFilter("ALL");
                    }}
                    className="mt-3 text-xs text-primary font-semibold hover:underline"
                  >
                    Reset all filters
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredObservations.map((finding) => {
                  const isResolved = finding.status.toLowerCase() === "resolved";

                  return (
                    <div
                      key={finding.id}
                      className="ds-panel flex min-w-0 flex-col justify-between p-4"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <h4 className="text-xs sm:text-sm font-bold text-foreground leading-snug line-clamp-2">
                            {finding.title}
                          </h4>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wide shrink-0 ${
                              finding.severity.toUpperCase() === "CRITICAL"
                                ? "bg-rose-100 text-rose-700 border border-rose-200"
                                : finding.severity.toUpperCase() === "HIGH"
                                ? "bg-amber-100 text-amber-700 border border-amber-200"
                                : finding.severity.toUpperCase() === "MEDIUM"
                                ? "bg-blue-100 text-blue-700 border border-blue-200"
                                : "bg-emerald-100 text-emerald-700 border border-emerald-200"
                            }`}
                          >
                            {finding.severity}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground mb-3 font-mono bg-background px-2.5 py-1.5 rounded-lg border border-border">
                          <Globe className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                          <span className="truncate flex-1 text-foreground font-medium">{finding.target}</span>
                          <button
                            onClick={() => copyToClipboard(finding.target)}
                            className="p-1 text-muted-foreground hover:text-foreground rounded hover:bg-gray-200/60 transition-colors"
                            title="Copy target URL"
                          >
                            {copiedTarget === finding.target ? (
                              <Check className="w-3 h-3 text-success-foreground" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3 text-xs">
                        <span
                          className={`inline-flex items-center gap-1 font-semibold rounded-full px-2 py-0.5 ${
                            isResolved
                              ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                              : "bg-amber-50 text-amber-700 border border-amber-200"
                          }`}
                        >
                          {isResolved ? (
                            <CheckCircle2 className="w-3 h-3 text-success-foreground" />
                          ) : (
                            <CircleDot className="w-3 h-3 text-warning-foreground" />
                          )}
                          {finding.status}
                        </span>

                        <div className="flex items-center gap-2">
                          <Link
                            href={`/assistant?q=Analyze audit observation '${finding.title}' for target ${finding.target} and generate a defensive remediation plan.`}
                            className="inline-flex min-h-8 items-center gap-1 rounded-lg border border-primary/20 bg-primary/5 px-2.5 py-1 font-semibold text-primary transition-colors duration-200 hover:bg-primary/10"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>Remediate with AI</span>
                          </Link>
                          <Link
                            href="/devsecops"
                            className="p-1 text-muted-foreground hover:text-primary transition-colors"
                            title="Open in DevSecOps assessment"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="p-4 border-t border-border bg-background/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted-foreground">
            <span>
              Displaying {filteredObservations.length} of {data.audit_summary.recent.length} recent audit observations
            </span>
            <Link
              href="/devsecops"
              className="text-primary font-semibold hover:underline flex items-center gap-1 self-start sm:self-auto"
            >
              Open Full Multi-Agent DevSecOps Center <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
