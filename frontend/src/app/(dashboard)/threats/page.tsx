"use client";

import { API_URL, apiFetch as fetch, getCachedData, setCachedData } from "@/lib/api";
import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { TrafficSimulator } from "@/components/TrafficSimulator";
import {
  ShieldAlert,
  Shield,
  AlertTriangle,
  CheckCircle2,
  Copy,
  Check,
  Search,
  X,
  RefreshCw,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Radio,
  Server,
  Loader2,
  Cpu,
  Activity,
} from "lucide-react";

interface ThreatModelTelemetry {
  model_name: string;
  version: string;
  status: string;
  algorithm: string;
  dataset: string;
  source: "local_csv" | "synthetic";
  metrics: {
    accuracy: number;
    precision: number;
    recall: number;
    f1_score: number;
    latency_ms: number;
    false_alarms: number;
    benign_flows: number;
    missed_attacks: number;
    attack_flows: number;
  };
  features: {
    name: string;
    importance: number;
    description: string;
  }[];
  sample_count: number;
  classes: string[];
  confusion_matrix: {
    actual: string;
    predicted: Record<string, number>;
  }[];
}

interface ThreatData {
  id: string;
  time: string;
  type: string;
  source: string;
  destination: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";
  status: string;
  confidence: number | null;
  simulated: boolean;
}

export default function ThreatDetectionPage() {
  const cachedThreats = getCachedData<ThreatData[]>("/api/threats");
  const cachedModel = getCachedData<ThreatModelTelemetry>("/api/threats/model");
  const [threats, setThreats] = useState<ThreatData[]>(cachedThreats ?? []);
  const [loading, setLoading] = useState(cachedThreats === null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [modelTelemetry, setModelTelemetry] = useState<ThreatModelTelemetry | null>(cachedModel);
  const [modelError, setModelError] = useState("");
  const [showModelDetails, setShowModelDetails] = useState(true);
  const [copiedIp, setCopiedIp] = useState<string | null>(null);
  const [updatingThreatId, setUpdatingThreatId] = useState<string | null>(null);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const searchParams = useSearchParams();
  const severityParam = searchParams.get("severity")?.toUpperCase() ?? "";
  const severityFilter = ["CRITICAL", "HIGH", "MEDIUM", "LOW"].includes(severityParam) ? severityParam : "ALL";
  const setSeverityFilter = (severity: string) => {
    const url = new URL(window.location.href);
    if (severity === "ALL") url.searchParams.delete("severity");
    else url.searchParams.set("severity", severity);
    window.history.replaceState(null, "", url);
  };
  const [trafficFilter, setTrafficFilter] = useState<string>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  const copyToClipboard = (text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedIp(text);
    setTimeout(() => setCopiedIp((cur) => (cur === text ? null : cur)), 2000);
  };

  const fetchThreats = async () => {
    try {
      const res = await fetch(`${API_URL}/api/threats`);
      if (!res.ok) throw new Error("Threats endpoint unavailable");
      const data = await res.json();
      setCachedData("/api/threats", data);
      setThreats(data);
    } catch (error) {
      console.error("Failed to fetch threats:", error);
    } finally {
      setLoading(false);
      setIsRefreshing(false);
    }
  };

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    void fetchThreats();
  };

  useEffect(() => {
    let isCancelled = false;

    const loadInitialData = async () => {
      try {
        const [threatsRes, modelRes] = await Promise.all([
          fetch(`${API_URL}/api/threats`),
          fetch(`${API_URL}/api/threats/model`),
        ]);

        if (threatsRes.ok && !isCancelled) {
          const threatsJson = await threatsRes.json();
          setCachedData("/api/threats", threatsJson);
          setThreats(threatsJson);
        }

        if (modelRes.ok && !isCancelled) {
          const modelJson: ThreatModelTelemetry | null = await modelRes.json();
          if (modelJson?.metrics && Array.isArray(modelJson.classes) && Array.isArray(modelJson.features) && Array.isArray(modelJson.confusion_matrix)) {
            setCachedData("/api/threats/model", modelJson);
            setModelTelemetry(modelJson);
            setModelError("");
          } else {
            setModelTelemetry(null);
            setModelError("The model evaluation response was incomplete.");
          }
        } else if (!isCancelled) {
          const failure: { detail?: string } = await modelRes.json();
          setModelTelemetry(null);
          setModelError(typeof failure.detail === "string" ? failure.detail : "Model evaluation is unavailable.");
        }
      } catch (err) {
        if (!isCancelled) {
          setModelTelemetry(null);
          setModelError("Could not refresh the model evaluation.");
        }
        console.error("Initial data load error:", err);
      } finally {
        if (!isCancelled) {
          setLoading(false);
        }
      }
    };

    void loadInitialData();

    const timer = setInterval(() => {
      void fetchThreats();
    }, 10000);

    return () => {
      isCancelled = true;
      clearInterval(timer);
    };
  }, []);

  const handleUpdateThreatStatus = async (threatId: string, newStatus: string) => {
    setUpdatingThreatId(threatId);
    try {
      const res = await fetch(`${API_URL}/api/threats/${encodeURIComponent(threatId)}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: newStatus }),
      });
      if (res.ok) {
        setThreats((prev) =>
          prev.map((t) => (t.id === threatId ? { ...t, status: newStatus } : t))
        );
        setActionFeedback(`Incident ${threatId} status updated to ${newStatus}`);
        setTimeout(() => setActionFeedback(null), 3500);
      }
    } catch (err) {
      console.error("Status update error:", err);
    } finally {
      setUpdatingThreatId(null);
    }
  };

  const criticalCount = useMemo(
    () => threats.filter((t) => t.severity === "CRITICAL").length,
    [threats]
  );
  const highCount = useMemo(
    () => threats.filter((t) => t.severity === "HIGH").length,
    [threats]
  );
  const openCount = useMemo(
    () => threats.filter((t) => t.status.toLowerCase() === "open").length,
    [threats]
  );
  const uniqueSources = useMemo(
    () => new Set(threats.map((t) => t.source)).size,
    [threats]
  );
  const simulatedCount = useMemo(
    () => threats.filter((t) => t.simulated).length,
    [threats]
  );
  const avgConfidence = useMemo(() => {
    const valid = threats.filter((t) => typeof t.confidence === "number");
    if (!valid.length) return null;
    const sum = valid.reduce((acc, t) => {
      const c = t.confidence ?? 0;
      return acc + (c > 1 ? c : c * 100);
    }, 0);
    return Math.round(sum / valid.length);
  }, [threats]);

  const filteredThreats = useMemo(() => {
    return threats.filter((item) => {
      const query = searchQuery.trim().toLowerCase();
      const matchesSearch =
        query === "" ||
        item.id.toLowerCase().includes(query) ||
        item.type.toLowerCase().includes(query) ||
        item.source.toLowerCase().includes(query) ||
        item.destination.toLowerCase().includes(query);

      const matchesSeverity =
        severityFilter === "ALL" || item.severity.toUpperCase() === severityFilter;

      const matchesTraffic =
        trafficFilter === "ALL" ||
        (trafficFilter === "SIMULATED" && item.simulated) ||
        (trafficFilter === "RECORDED" && !item.simulated);

      const matchesStatus =
        statusFilter === "ALL" || item.status.toLowerCase() === statusFilter.toLowerCase();

      return matchesSearch && matchesSeverity && matchesTraffic && matchesStatus;
    });
  }, [threats, searchQuery, severityFilter, trafficFilter, statusFilter]);

  return (
    <div className="min-w-0 max-w-[1440px] mx-auto space-y-6 pb-12">
      {actionFeedback && (
        <div role="status" className="flex items-center justify-between gap-2 rounded-xl border border-primary/20 bg-primary/5 px-4 py-2.5 text-xs font-medium text-foreground">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
            <span>{actionFeedback}</span>
          </div>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setActionFeedback(null)}
            className="shrink-0 rounded p-1.5 text-primary transition-colors duration-200 hover:bg-muted"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <header
        className="flex min-w-0 flex-col justify-between gap-4 border-b border-border pb-4 xl:flex-row xl:items-end"
      >
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <div className="p-3 bg-rose-50 border border-rose-200/80 rounded-xl text-critical-foreground shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="ds-page-heading">
                Threat detection
              </h1>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border bg-emerald-50 text-emerald-700 border-emerald-200 whitespace-nowrap">
                <Radio className="w-3 h-3 text-emerald-500" />
                Event history
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary/5 px-2.5 py-0.5 text-xs font-medium text-primary">
                <Shield className="w-3 h-3 shrink-0" aria-hidden="true" />
                Random Forest IDS
              </span>
            </div>
            <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
              Review the latest 50 events and compare model predictions with labeled data.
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
            <span>{isRefreshing ? "Refreshing..." : "Refresh Stream"}</span>
          </button>

          <Link
            href="/assistant?q=Analyze current active threats, check if any persistent attacking IPs should be blacklisted, and prioritize containment rules."
            className="ds-button ds-button-primary"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Ask Copilot</span>
          </Link>
        </div>
      </header>

      <TrafficSimulator onComplete={fetchThreats} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div
          className="ds-panel min-w-0 overflow-hidden p-4 flex flex-col justify-between"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Total Events</span>
            <div className="p-2 bg-blue-50 text-primary rounded-lg">
              <Shield className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-2xl font-bold font-mono text-foreground">
                {threats.length}
              </span>
              <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                {openCount} Open
              </span>
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-1 text-xs text-muted-foreground">
              <span>{threats.length - simulatedCount} recorded</span>
              <span>•</span>
              <span className="text-primary font-medium">{simulatedCount} simulated</span>
            </div>
          </div>
        </div>

        <div
          className="ds-panel min-w-0 overflow-hidden p-4 flex flex-col justify-between"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Critical Threats</span>
            <div className="p-2 bg-red-50 text-critical-foreground rounded-lg">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-2xl font-bold font-mono text-critical-foreground">
                {criticalCount}
              </span>
              <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200">
                {highCount} High
              </span>
            </div>
            <div className="mt-2 text-xs text-muted-foreground">
              <span className="text-critical-foreground font-semibold">{criticalCount + highCount} prioritized</span> for triage
            </div>
          </div>
        </div>

        <div
          className="ds-panel min-w-0 overflow-hidden p-4 flex flex-col justify-between"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Unique Sources</span>
            <div className="p-2 bg-amber-50 text-warning-foreground rounded-lg">
              <Server className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-2xl font-bold font-mono text-foreground">
                {uniqueSources}
              </span>
              <span className="text-xs text-muted-foreground">IPs</span>
            </div>
            <div className="mt-2 text-xs text-muted-foreground">
              Ingress IPs monitored across perimeter
            </div>
          </div>
        </div>

        <div
          className="ds-panel min-w-0 overflow-hidden p-4 flex flex-col justify-between"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">AI Confidence</span>
            <div className="p-2 bg-emerald-50 text-success-foreground rounded-lg">
              <CheckCircle2 className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-2xl font-bold font-mono text-success-foreground">
                {avgConfidence == null ? "—" : `${avgConfidence}%`}
              </span>
              <span className="text-xs text-emerald-700 font-semibold">Ensemble</span>
            </div>
            <div className="mt-2 text-xs text-muted-foreground">
              Events with recorded confidence
            </div>
          </div>
        </div>

        <div
          className="ds-panel min-w-0 overflow-hidden p-4 flex flex-col justify-between"
        >
          <div className="mb-3 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {modelTelemetry ? modelTelemetry.source === "local_csv" ? "Local sample accuracy" : "Synthetic accuracy" : "Model accuracy"}
            </span>
            <div className="p-2 bg-purple-50 text-purple-600 rounded-lg">
              <Cpu className="w-4 h-4" />
            </div>
          </div>
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="text-2xl font-bold font-mono text-purple-700">
                {modelTelemetry ? `${modelTelemetry.metrics.accuracy}%` : "—"}
              </span>
              <span className="text-xs font-mono font-semibold text-indigo-700">
                {modelTelemetry ? `${modelTelemetry.metrics.latency_ms}ms` : "—"}
              </span>
            </div>
            <div className="mt-2 text-xs text-muted-foreground">
              {modelTelemetry ? `Macro F1 ${modelTelemetry.metrics.f1_score}% · ${modelTelemetry.sample_count.toLocaleString()} flows` : loading ? "Loading model details…" : "Model details unavailable"}
            </div>
          </div>
        </div>
      </div>

      {modelError && <p role="alert" className="ds-panel p-panel text-sm text-critical-foreground">{modelError}</p>}

      {modelTelemetry && (
        <section
          className="ds-panel min-w-0 overflow-hidden p-5 sm:p-6"
        >

          <div className="space-y-5">
            <div className={`flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${showModelDetails ? "border-b border-border/60 pb-3.5" : ""}`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 bg-indigo-50 border border-indigo-200/80 text-indigo-600 rounded-xl shrink-0">
                  <Cpu className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-base font-bold text-foreground">
                      {modelTelemetry.model_name}
                    </h2>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 whitespace-nowrap">
                      v{modelTelemetry.version} · {modelTelemetry.status}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground mt-0.5">{modelTelemetry.dataset}</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs font-mono shrink-0">
                <span className="px-2.5 py-1 rounded-lg bg-background border border-border whitespace-nowrap">
                  Accuracy: <strong className="text-emerald-700">{modelTelemetry.metrics.accuracy}%</strong>
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-background border border-border whitespace-nowrap">
                  Macro precision <strong className="text-blue-700">{modelTelemetry.metrics.precision}%</strong>
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-background border border-border whitespace-nowrap">
                  Macro recall <strong className="text-primary">{modelTelemetry.metrics.recall}%</strong>
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-background border border-border whitespace-nowrap">
                  Macro F1 <strong className="text-indigo-700">{modelTelemetry.metrics.f1_score}%</strong>
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-background border border-border whitespace-nowrap">
                  Batch average <strong className="text-foreground">{modelTelemetry.metrics.latency_ms}ms</strong>
                </span>
                <button
                  type="button"
                  onClick={() => setShowModelDetails((prev) => !prev)}
                  aria-expanded={showModelDetails}
                  aria-controls="threat-model-details"
                  className="ds-button ds-button-quiet px-2.5 py-1.5 font-sans"
                >
                  {showModelDetails ? (
                    <>
                      <span>Collapse</span>
                      <ChevronUp className="w-3.5 h-3.5" />
                    </>
                  ) : (
                    <>
                      <span>Inspect</span>
                      <ChevronDown className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>

            <div id="threat-model-details" hidden={!showModelDetails}>
              {showModelDetails && (
              <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Activity className="w-3.5 h-3.5 text-indigo-600" />
                  Feature Attribution Weights
                </h3>
                <div className="space-y-2.5">
                  {modelTelemetry.features.map((feat) => (
                    <div key={feat.name} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-semibold text-foreground">{feat.name}</span>
                        <span className="font-mono font-bold text-indigo-700">{feat.importance}%</span>
                      </div>
                      <div className="h-2 rounded-full bg-muted overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary transition-[width] duration-200"
                          style={{ width: `${Math.min(100, feat.importance)}%` }}
                        />
                      </div>
                      <p className="text-[11px] text-muted-foreground">{feat.description}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  {modelTelemetry.source === "local_csv" ? "Local evaluation" : "Synthetic evaluation"} · {modelTelemetry.sample_count.toLocaleString()} flows
                </h3>
                <dl className="grid gap-2 text-xs sm:grid-cols-2">
                  <div className="rounded-lg bg-muted p-3">
                    <dt className="font-semibold">False alarms</dt>
                    <dd className="mt-1 text-muted-foreground tabular-nums">
                      {modelTelemetry.metrics.benign_flows
                        ? `${modelTelemetry.metrics.false_alarms} of ${modelTelemetry.metrics.benign_flows} benign flows`
                        : "No benign flows in this sample"}
                    </dd>
                  </div>
                  <div className="rounded-lg bg-muted p-3">
                    <dt className="font-semibold">Missed attacks</dt>
                    <dd className="mt-1 text-muted-foreground tabular-nums">
                      {modelTelemetry.metrics.attack_flows
                        ? `${modelTelemetry.metrics.missed_attacks} of ${modelTelemetry.metrics.attack_flows} attack flows`
                        : "No attack flows in this sample"}
                    </dd>
                  </div>
                </dl>
                <div className="overflow-x-auto border border-border rounded-xl bg-card">
                  <table className="w-full text-xs text-left">
                    <thead className="bg-background text-[11px] uppercase text-muted-foreground border-b border-border">
                      <tr>
                        <th scope="col" className="px-3.5 py-2.5 font-semibold">Actual / predicted</th>
                        {modelTelemetry.classes.map((label) => (
                          <th key={label} scope="col" className="px-3.5 py-2.5 font-semibold text-right">{label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {modelTelemetry.confusion_matrix.map((row) => (
                        <tr key={row.actual} className="hover:bg-background/70">
                          <th scope="row" className="px-3.5 py-2.5 font-semibold text-foreground">{row.actual}</th>
                          {modelTelemetry.classes.map((label) => (
                            <td key={label} className={`px-3.5 py-2.5 font-mono text-right tabular-nums ${
                              label === row.actual ? "bg-success/5 text-success-foreground font-bold"
                                : row.predicted[label] ? "text-critical-foreground font-bold" : "text-muted-foreground"
                            }`}>
                              {row.predicted[label]}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
              </div>
              )}
            </div>
          </div>
        </section>
      )}

      <section aria-labelledby="detected-threats" className="ds-panel min-w-0 overflow-hidden">
        <div>
          <div className="p-5 border-b border-border/70 bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 id="detected-threats" className="text-base font-bold text-foreground">Detected Threat Stream</h2>
                <span className="inline-flex items-center whitespace-nowrap shrink-0 text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                  {filteredThreats.length} of {threats.length} shown
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Real-time classification records from SentinelX inspection engine. Click status badges to triage.
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700 whitespace-nowrap">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                {modelTelemetry ? "Model evaluated" : "Evaluation unavailable"}
              </span>
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3 border-b border-border bg-background px-5 py-3 xl:flex-row xl:items-center">
            <div className="relative w-full xl:w-72">
              <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 w-3.5 h-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                aria-label="Search detected threats"
                placeholder="Search IP, event ID, type..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="ds-input w-full py-2 pl-9 pr-8 text-sm"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="Clear threat search"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1.5 text-muted-foreground transition-colors duration-200 hover:text-foreground"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div role="group" aria-label="Threat severity" className="flex flex-wrap items-center rounded-lg border border-border bg-card p-0.5 text-xs font-medium">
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
                aria-label="Filter threats by traffic source"
                value={trafficFilter}
                onChange={(e) => setTrafficFilter(e.target.value)}
                className="ds-input min-w-0 max-w-full py-2 text-sm"
              >
                <option value="ALL">All Traffic</option>
                <option value="RECORDED">Recorded Only</option>
                <option value="SIMULATED">Simulated Only</option>
              </select>

              <select
                aria-label="Filter threats by status"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="ds-input min-w-0 max-w-full py-2 text-sm"
              >
                <option value="ALL">All Statuses</option>
                <option value="Open">Open</option>
                <option value="Investigating">Investigating</option>
                <option value="Resolved">Resolved</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table aria-labelledby="detected-threats" className="w-full text-left text-xs tabular-nums">
              <thead className="text-[11px] text-muted-foreground uppercase bg-background/70 border-b border-border">
                <tr>
                  <th scope="col" className="pl-5 pr-2.5 py-3 font-semibold whitespace-nowrap">Event ID & Time</th>
                  <th scope="col" className="px-2.5 py-3 font-semibold whitespace-nowrap">Classification</th>
                  <th scope="col" className="px-2.5 py-3 font-semibold whitespace-nowrap">Source IP</th>
                  <th scope="col" className="px-2.5 py-3 font-semibold whitespace-nowrap">Destination</th>
                  <th scope="col" className="px-2.5 py-3 font-semibold whitespace-nowrap">Confidence</th>
                  <th scope="col" className="px-2.5 py-3 font-semibold whitespace-nowrap">Severity</th>
                  <th scope="col" className="px-2.5 py-3 font-semibold whitespace-nowrap">Triage Status</th>
                  <th scope="col" className="pl-2.5 pr-5 py-3 font-semibold text-right whitespace-nowrap">Copilot</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loading ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-muted-foreground">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Loader2 className="w-6 h-6 animate-spin text-primary" />
                        <span className="text-xs font-semibold">Aggregating live threat telemetry...</span>
                      </div>
                    </td>
                  </tr>
                ) : filteredThreats.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-muted-foreground">
                      <p className="text-xs font-semibold text-foreground">No events match your current filter.</p>
                      <button
                        onClick={() => {
                          setSearchQuery("");
                          setSeverityFilter("ALL");
                          setTrafficFilter("ALL");
                          setStatusFilter("ALL");
                        }}
                        className="mt-2 text-xs text-primary hover:underline font-medium"
                      >
                        Reset all filters
                      </button>
                    </td>
                  </tr>
                ) : (
                  filteredThreats.map((row) => {
                    const isUpdating = updatingThreatId === row.id;
                    const conf =
                      typeof row.confidence === "number"
                        ? row.confidence > 1
                          ? row.confidence
                          : row.confidence * 100
                        : NaN;

                    return (
                      <tr key={row.id} className="hover:bg-background/80 transition-colors">
                        <td className="pl-5 pr-2.5 py-2.5 whitespace-nowrap">
                          <div className="font-mono font-bold text-foreground">{row.id}</div>
                          <div className="text-[11px] text-muted-foreground mt-0.5">{row.time}</div>
                        </td>

                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          <div className="font-semibold text-foreground flex items-center gap-1.5">
                            <span>{row.type}</span>
                            {row.simulated && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
                                Simulated
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setSearchQuery(row.source)}
                              className="font-mono font-medium text-foreground cursor-pointer hover:text-primary transition-colors"
                              title="Click to filter by this IP"
                            >
                              {row.source}
                            </button>
                            <button
                              onClick={() => copyToClipboard(row.source)}
                              className="p-1 text-muted-foreground hover:text-foreground rounded"
                              title="Copy IP"
                            >
                              {copiedIp === row.source ? (
                                <Check className="w-3 h-3 text-success-foreground" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          </div>
                        </td>

                        <td className="px-2.5 py-2.5 whitespace-nowrap font-mono text-muted-foreground text-[11px] max-w-[130px] truncate" title={row.destination}>
                          {row.destination}
                        </td>

                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono font-semibold text-foreground text-[11px] w-10">
                              {Number.isNaN(conf) ? "—" : `${conf.toFixed(1)}%`}
                            </span>
                            <div className="w-12 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                              <div
                                className={`h-full ${
                                  conf > 90
                                    ? "bg-emerald-500"
                                    : conf > 70
                                    ? "bg-amber-500"
                                    : "bg-rose-500"
                                }`}
                                style={{ width: `${Number.isNaN(conf) ? 0 : Math.min(100, conf)}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          <span
                            className={`inline-block px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                              row.severity.toUpperCase() === "CRITICAL"
                                ? "bg-rose-50 text-rose-700 border-rose-200"
                                : row.severity.toUpperCase() === "HIGH"
                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                : row.severity.toUpperCase() === "MEDIUM"
                                ? "bg-blue-50 text-blue-700 border-blue-200"
                                : "bg-emerald-50 text-emerald-700 border-emerald-200"
                            }`}
                          >
                            {row.severity}
                          </span>
                        </td>

                        <td className="px-2.5 py-2.5 whitespace-nowrap">
                          <div className="inline-flex items-center rounded-lg border border-border bg-card p-0.5">
                            {(["Open", "Investigating", "Resolved"] as const).map((st) => {
                              const isCurrent = row.status?.toLowerCase() === st.toLowerCase();
                              return (
                                <button
                                  key={st}
                                  type="button"
                                  disabled={isUpdating}
                                  aria-pressed={isCurrent}
                                  onClick={() => handleUpdateThreatStatus(row.id, st)}
                                  className={`px-1.5 py-0.5 text-[10px] font-medium rounded transition-all ${
                                    isCurrent
                                      ? st === "Open"
                                        ? "bg-rose-100 text-rose-800 font-bold"
                                        : st === "Investigating"
                                        ? "bg-amber-100 text-amber-800 font-bold"
                                        : "bg-emerald-100 text-emerald-800 font-bold"
                                      : "text-muted-foreground hover:text-foreground hover:bg-muted"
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

                        <td className="pl-2.5 pr-5 py-2.5 whitespace-nowrap text-right">
                          <Link
                            href={`/assistant?q=Analyze attack event ${row.id} of type ${row.type} from IP ${row.source} directed at ${row.destination} and suggest immediate mitigation.`}
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold bg-primary/5 hover:bg-primary hover:text-white text-primary border border-primary/20 rounded-md transition-all"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>Ask AI</span>
                          </Link>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <div className="p-4 border-t border-border bg-background/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-muted-foreground">
            <span>
              Displaying {filteredThreats.length} of {threats.length} recorded threat incidents
            </span>
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px]">{modelTelemetry ? "Model evaluated" : "Evaluation unavailable"}</span>
              <button
                onClick={handleManualRefresh}
                className="text-primary hover:underline font-semibold flex items-center gap-1"
              >
                Sync Stream <RefreshCw className="w-3 h-3" />
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
