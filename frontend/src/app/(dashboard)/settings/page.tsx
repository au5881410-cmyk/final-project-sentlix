"use client";

import Link from "next/link";
import { API_URL, apiFetch as fetch, getCachedData, setCachedData } from "@/lib/api";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  Key,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Shield,
  Sliders,
  Sparkles,
  Terminal,
  Trash2,
  User as UserIcon,
  Webhook,
  X,
  XCircle,
  Zap,
} from "lucide-react";

interface Integration {
  id?: string;
  name: string;
  category?: string;
  account?: string;
  region?: string;
  status: string;
  last_sync: string;
}

interface AIConfig {
  configured: boolean;
  key_present: boolean;
  masked_key: string;
  provider?: string;
  available_providers?: string[];
  engine: string;
  model: string;
}

interface MLEngineInfo {
  name: string;
  version: string;
  accuracy: number;
  classifier: string;
}

interface AlertPolicies {
  emailCritical: boolean;
  slackWebhook: boolean;
  autoAlertIds: boolean;
  weeklyDigest: boolean;
  strictCspmDrift: boolean;
}

interface UserProfile {
  id: number;
  name: string;
  email: string;
  role: string;
  created_at?: string | null;
  active_sessions: number;
}

interface ApiTokenItem {
  id: string;
  label: string;
  prefix: string;
  token?: string;
  scopes: string[];
  created: string;
  lastUsed: string;
}

type SettingsTab = "overview" | "ai" | "integrations" | "api" | "profile";
type IntegrationFilter = "All" | "Connected" | "Disconnected";
type ResponseMode = "deep" | "executive" | "concise";

const DEFAULT_POLICIES: AlertPolicies = {
  emailCritical: true,
  slackWebhook: true,
  autoAlertIds: true,
  weeklyDigest: false,
  strictCspmDrift: true,
};

const DEFAULT_TOKENS: ApiTokenItem[] = [
  {
    id: "tok-1",
    label: "GitHub Actions CI/CD Runner",
    prefix: "sx_live_94f8a2••••••••••c71e",
    scopes: ["ci:scan", "findings:write"],
    created: "14 days ago",
    lastUsed: "2 mins ago",
  },
  {
    id: "tok-2",
    label: "Terraform CSPM State Collector",
    prefix: "sx_live_31b0e4••••••••••89a2",
    scopes: ["cspm:read", "cspm:remediate"],
    created: "30 days ago",
    lastUsed: "1 hour ago",
  },
];

const ALL_TOKEN_SCOPES = ["ci:scan", "findings:write", "threats:write", "cspm:read", "cspm:remediate"];
const TOKENS_STORAGE_KEY = "sentinelx_api_tokens_v1";
const MODE_STORAGE_KEY = "sentinelx_assistant_mode";

function getProviderMonogram(int: Integration): { code: string; badgeClass: string } {
  const lower = `${int.id || ""} ${int.name}`.toLowerCase();
  if (lower.includes("aws") || lower.includes("amazon")) {
    return { code: "AWS", badgeClass: "bg-warning/10 text-warning-foreground border-warning/25" };
  }
  if (lower.includes("gcp") || lower.includes("google")) {
    return { code: "GCP", badgeClass: "bg-primary/5 text-primary border-primary/20" };
  }
  if (lower.includes("github")) {
    return { code: "GH", badgeClass: "bg-muted text-foreground border-border" };
  }
  if (lower.includes("slack")) {
    return { code: "SLK", badgeClass: "bg-muted text-foreground border-border" };
  }
  if (lower.includes("azure")) {
    return { code: "AZ", badgeClass: "bg-info/10 text-info-foreground border-info/25" };
  }
  return { code: "API", badgeClass: "bg-primary/5 text-primary border-primary/20" };
}

function formatAiBadgeLabel(aiConfig: AIConfig): string {
  if (!aiConfig.configured) return "Local Summary Mode";
  const provider = aiConfig.provider && aiConfig.provider !== "Local Summary Mode" ? aiConfig.provider : "AI Engine";
  return `${provider} Active`;
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full border-2 transition-colors duration-200 ease-in-out ${
        checked ? "border-primary bg-primary" : "border-muted-foreground/60 bg-muted"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full transition-[transform,background-color] duration-200 ease-in-out ${
          checked ? "translate-x-4.5 bg-on-primary" : "translate-x-0.5 bg-muted-foreground"
        }`}
      />
    </button>
  );
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<SettingsTab>("overview");
  const [integrations, setIntegrations] = useState<Integration[]>([]);
  const [integrationSearch, setIntegrationSearch] = useState("");
  const [integrationFilter, setIntegrationFilter] = useState<IntegrationFilter>("All");
  const [syncingAll, setSyncingAll] = useState(false);

  const [aiConfig, setAiConfig] = useState<AIConfig>({
    configured: false,
    key_present: false,
    masked_key: "Loading...",
    provider: "Checking...",
    available_providers: [],
    engine: "Checking...",
    model: "gemini-2.5-flash",
  });
  const [mlEngine, setMlEngine] = useState<MLEngineInfo>({
    name: "RF-IDS",
    version: "1.0.4",
    accuracy: 94.2,
    classifier: "Random Forest Classifier Active",
  });
  const [userProfile, setUserProfile] = useState<UserProfile>({
    id: 1,
    name: "Security Administrator",
    email: "admin@sentinelx.io",
    role: "Lead Security Administrator",
    active_sessions: 1,
  });

  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState<{ message: string; type: "success" | "info" | "error" } | null>(null);

  const [newAiKey, setNewAiKey] = useState("");
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [savingAiKey, setSavingAiKey] = useState(false);
  const [testingAiKey, setTestingAiKey] = useState(false);
  const [defaultAssistantMode, setDefaultAssistantMode] = useState<ResponseMode>("deep");

  const [busyIntegration, setBusyIntegration] = useState<string | null>(null);

  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [newTokenLabel, setNewTokenLabel] = useState("");
  const [selectedScopes, setSelectedScopes] = useState<string[]>(["ci:scan", "threats:write", "cspm:read"]);
  const [latestCreatedToken, setLatestCreatedToken] = useState<{ label: string; token: string } | null>(null);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [webhookLastResult, setWebhookLastResult] = useState<{
    ok: boolean;
    message: string;
    timestamp: string;
  } | null>(null);
  const [snippetTab, setSnippetTab] = useState<"curl" | "github">("curl");
  const [apiTokens, setApiTokens] = useState<ApiTokenItem[]>(DEFAULT_TOKENS);

  const [editName, setEditName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [prefs, setPrefs] = useState<AlertPolicies>(DEFAULT_POLICIES);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const connectedCount = integrations.filter((i) => i.status === "Connected").length;
  const connectorPct = integrations.length > 0 ? Math.round((connectedCount / integrations.length) * 100) : 0;
  const enabledPoliciesCount = Object.values(prefs).filter(Boolean).length;

  const showToast = useCallback((message: string, type: "success" | "info" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const applySettingsPayload = useCallback((data: Record<string, unknown>) => {
    if (Array.isArray(data.integrations)) {
      setIntegrations(data.integrations as Integration[]);
    }
    if (data.ai_config && typeof data.ai_config === "object") {
      setAiConfig(data.ai_config as AIConfig);
    }
    if (data.ml_engine && typeof data.ml_engine === "object") {
      setMlEngine(data.ml_engine as MLEngineInfo);
    }
    if (data.policies && typeof data.policies === "object") {
      setPrefs(data.policies as AlertPolicies);
    }
    if (data.user && typeof data.user === "object") {
      const u = data.user as UserProfile;
      setUserProfile(u);
      setEditName(u.name);
    }
  }, []);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/api/settings`);
      if (res.ok) {
        const data = await res.json();
        setCachedData("/api/settings", data);
        applySettingsPayload(data);
        showToast("Control plane telemetry refreshed.", "info");
      }
    } catch (err) {
      console.error("Failed to fetch settings:", err);
      showToast("Failed to refresh settings telemetry.", "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let isCancelled = false;

    const loadInitial = async () => {
      const cached = getCachedData<Record<string, unknown>>("/api/settings");
      if (cached && !isCancelled) {
        applySettingsPayload(cached);
        setLoading(false);
      }

      try {
        if (typeof window !== "undefined") {
          const savedTokens = localStorage.getItem(TOKENS_STORAGE_KEY);
          if (savedTokens) {
            const parsed = JSON.parse(savedTokens);
            if (Array.isArray(parsed)) setApiTokens(parsed as ApiTokenItem[]);
          }
          const savedMode = localStorage.getItem(MODE_STORAGE_KEY);
          if (savedMode === "deep" || savedMode === "executive" || savedMode === "concise") {
            setDefaultAssistantMode(savedMode);
          }
        }
      } catch {
        setApiTokens(DEFAULT_TOKENS);
      }

      try {
        const res = await fetch(`${API_URL}/api/settings`);
        if (!isCancelled && res.ok) {
          const data = await res.json();
          setCachedData("/api/settings", data);
          applySettingsPayload(data);
        }
      } catch (err) {
        console.error("Failed to fetch settings:", err);
      } finally {
        if (!isCancelled) setLoading(false);
      }
    };

    void loadInitial();
    return () => {
      isCancelled = true;
    };
  }, [applySettingsPayload]);

  const persistTokens = (tokens: ApiTokenItem[]) => {
    setApiTokens(tokens);
    try {
      if (typeof window !== "undefined") {
        const sanitized = tokens.map((item) => {
          const rest = { ...item };
          delete rest.token;
          return rest;
        });
        localStorage.setItem(TOKENS_STORAGE_KEY, JSON.stringify(sanitized));
      }
    } catch {
      return;
    }
  };

  const copyText = (text: string, id: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    showToast("Copied to clipboard", "info");
    setTimeout(() => setCopiedId((cur) => (cur === id ? null : cur)), 2000);
  };

  const handleAssistantModeChange = (mode: ResponseMode) => {
    setDefaultAssistantMode(mode);
    try {
      if (typeof window !== "undefined") {
        localStorage.setItem(MODE_STORAGE_KEY, mode);
      }
    } catch {
      return;
    }
    showToast(`Default Copilot mode set to "${mode}".`, "info");
  };

  const handleUpdateAiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newAiKey.trim()) return;
    setSavingAiKey(true);
    try {
      const res = await fetch(`${API_URL}/api/settings/ai-key`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ api_key: newAiKey.trim() }),
      });
      const data = await res.json();
      if (res.ok) {
        setAiConfig((prev) => ({
          ...prev,
          configured: !!data.configured,
          key_present: true,
          masked_key: data.masked_key || prev.masked_key,
          provider: data.provider || prev.provider,
          available_providers: Array.isArray(data.available_providers) ? data.available_providers : prev.available_providers,
          engine: data.engine || prev.engine,
        }));
        setNewAiKey("");
        if (data.configured) {
          showToast(`${data.provider || "AI"} key verified & activated! Copilot is now live.`, "success");
        } else {
          showToast("Key saved, but provider verification failed. Failover / Local Summary active.", "error");
        }
      }
    } catch {
      showToast("Could not update AI key.", "error");
    } finally {
      setSavingAiKey(false);
    }
  };

  const handleVerifyAiConnection = async () => {
    setTestingAiKey(true);
    try {
      const res = await fetch(`${API_URL}/api/assistant/status?force=true`);
      const data = await res.json();
      const isOk = !!data.gemini_api_key_configured;
      const providerName = typeof data.provider === "string" ? data.provider : isOk ? "AI Engine" : "Local Summary Mode";
      const engineName =
        typeof data.engine === "string"
          ? data.engine
          : isOk
          ? `${providerName} Active`
          : "Local recorded-data summary";
      setAiConfig((prev) => ({
        ...prev,
        configured: isOk,
        key_present: !!data.key_present,
        provider: providerName,
        available_providers: Array.isArray(data.available_providers) ? data.available_providers : prev.available_providers,
        engine: engineName,
      }));
      if (isOk) {
        showToast(`AI Copilot connection verified — ${providerName} (${engineName}) is healthy & reachable.`, "success");
      } else {
        showToast("No reachable AI provider key detected — running in Local Summary Mode.", "error");
      }
    } catch {
      showToast("Failed to reach AI status endpoint.", "error");
    } finally {
      setTestingAiKey(false);
    }
  };

  const handleIntegrationAction = async (name: string, action: "toggle" | "sync") => {
    setBusyIntegration(`${name}-${action}`);
    try {
      const res = await fetch(`${API_URL}/api/settings/integrations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, action }),
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.integrations)) {
          setIntegrations(data.integrations);
        }
        showToast(
          action === "sync"
            ? `Synchronized live telemetry with ${name}.`
            : `Updated connection status for ${name}.`,
          "success"
        );
      }
    } catch {
      showToast(`Failed to update ${name}.`, "error");
    } finally {
      setBusyIntegration(null);
    }
  };

  const handleSyncAllIntegrations = async () => {
    setSyncingAll(true);
    try {
      const res = await fetch(`${API_URL}/api/settings/integrations/sync-all`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.integrations)) {
          setIntegrations(data.integrations);
        }
        showToast(`Synchronized ${data.synced ?? connectedCount} connected connector(s).`, "success");
      }
    } catch {
      showToast("Failed to batch-sync connectors.", "error");
    } finally {
      setSyncingAll(false);
    }
  };

  const toggleScope = (scope: string) => {
    setSelectedScopes((prev) =>
      prev.includes(scope) ? (prev.length > 1 ? prev.filter((s) => s !== scope) : prev) : [...prev, scope]
    );
  };

  const handleGenerateToken = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newTokenLabel.trim() || `CI/CD Pipeline Key #${apiTokens.length + 1}`;
    const randomHex = Array.from({ length: 24 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
    const fullToken = `sx_live_${randomHex}`;
    const prefix = `sx_live_${randomHex.slice(0, 6)}••••••••••${randomHex.slice(-4)}`;
    const newItem: ApiTokenItem = {
      id: `tok-${Date.now()}`,
      label,
      prefix,
      token: fullToken,
      scopes: [...selectedScopes],
      created: "Just now",
      lastUsed: "Never",
    };
    persistTokens([newItem, ...apiTokens]);
    setLatestCreatedToken({ label, token: fullToken });
    setNewTokenLabel("");
    showToast(`Generated scoped API token "${label}". Copy it now — secret shown once.`, "success");
  };

  const handleRevokeToken = (id: string, label: string) => {
    persistTokens(apiTokens.filter((t) => t.id !== id));
    showToast(`Revoked API token "${label}".`, "info");
  };

  const handleTriggerWebhookTest = async () => {
    setTestingWebhook(true);
    try {
      const res = await fetch(`${API_URL}/api/devsecops/webhook`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pusher: { email: userProfile.email },
          ref: "refs/heads/main",
          head_commit: { id: "9677d11", message: "Manual webhook verification from Settings" },
        }),
      });
      const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      if (res.ok) {
        setWebhookLastResult({
          ok: true,
          message: `HTTP ${res.status} OK — CI/CD pipeline trigger recorded`,
          timestamp: now,
        });
        showToast("Test CI/CD webhook dispatched! Pipeline scan recorded.", "success");
      } else {
        setWebhookLastResult({
          ok: false,
          message: `HTTP ${res.status} — Webhook test rejected`,
          timestamp: now,
        });
        showToast("Webhook test returned an error.", "error");
      }
    } catch {
      const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
      setWebhookLastResult({
        ok: false,
        message: "Connection failed while dispatching test webhook",
        timestamp: now,
      });
      showToast("Failed to trigger test webhook.", "error");
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) return;
    setSavingProfile(true);
    try {
      const res = await fetch(`${API_URL}/api/auth/profile`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: editName.trim() }),
      }); 
      if (res.ok) {
        const data = await res.json();
        setUserProfile((prev) => ({ ...prev, name: data.user.name }));
        if (typeof window !== "undefined") {
          const existing = localStorage.getItem("sentinelx_user");
          const parsed = existing ? JSON.parse(existing) : {};
          localStorage.setItem("sentinelx_user", JSON.stringify({ ...parsed, name: data.user.name }));
          window.dispatchEvent(new CustomEvent("sentinelx-user-updated"));
        }
        showToast("Operator display identity updated across workspace.", "success");
      }
    } catch {
      showToast("Failed to update operator profile.", "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePreferences = async (nextPolicies?: AlertPolicies) => {
    const payload = nextPolicies ?? prefs;
    setSavingPrefs(true);
    try {
      const res = await fetch(`${API_URL}/api/settings/policies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.policies) setPrefs(data.policies as AlertPolicies);
        showToast("Security & notification policies saved to control plane.", "success");
      } else {
        showToast("Could not persist policies on server.", "error");
      }
    } catch {
      showToast("Failed to update alerting policies.", "error");
    } finally {
      setSavingPrefs(false);
    }
  };

  const query = integrationSearch.trim().toLowerCase();
  const filteredIntegrations = integrations.filter((item) => {
    if (integrationFilter !== "All" && item.status !== integrationFilter) return false;
    if (!query) return true;
    return [item.name, item.category || "", item.account || "", item.region || ""].some((v) =>
      v.toLowerCase().includes(query)
    );
  });

  const webhookEndpoint = `${API_URL}/api/devsecops/webhook`;
  const curlSnippet = `curl -X POST "${webhookEndpoint}" \\\n  -H "Content-Type: application/json" \\\n  -d '{"ref":"refs/heads/main","pusher":{"email":"${userProfile.email}"},"head_commit":{"id":"HEAD","message":"CI security scan"}}'`;
  const githubYamlSnippet = `- name: Trigger SentinelX DevSecOps Audit\n  run: |\n    curl -fsSL -X POST "${webhookEndpoint}" \\\n      -H "Content-Type: application/json" \\\n      -d '{"ref":"refs/heads/main","pusher":{"email":"\${{ github.actor }}@users.noreply.github.com"}}'`;

  const detectedProviders = aiConfig.available_providers || [];
  const baseProviders = ["Groq", "Google Gemini", "xAI Grok", "OpenAI"];
  const providerChain = [...detectedProviders, ...baseProviders.filter((p) => !detectedProviders.includes(p))].map(
    (name) => ({
      name,
      detected: detectedProviders.includes(name),
      active: aiConfig.configured && aiConfig.provider === name,
    })
  );


  const aiCopilotCard = (
    <div className="ds-panel min-w-0">
      <div className="border-b border-border px-4 py-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-warning/10 border border-warning/25 flex items-center justify-center shrink-0">
            <Sparkles aria-hidden="true" className="w-4 h-4 text-warning-foreground" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-foreground">AI Copilot & Multi-Provider LLM Engine</h2>
            <p className="text-[11px] text-muted-foreground">
              Automatic key failover across Groq, Google Gemini, xAI Grok & OpenAI before Local Summary fallback
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleVerifyAiConnection}
          disabled={testingAiKey}
          className="ds-button ds-button-secondary"
        >
          <Activity aria-hidden="true" className={`w-3.5 h-3.5 text-primary ${testingAiKey ? "animate-spin" : ""}`} />
          {testingAiKey ? "Verifying..." : "Test Live Connection"}
        </button>
      </div>

      <div className="space-y-5 p-4 sm:p-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-background border border-border rounded-xl p-3.5 text-xs">
          <div>
            <span className="text-[11px] text-muted-foreground block">Active Provider Status</span>
            <span
              className={`inline-flex items-center gap-1.5 font-bold mt-1 ${
                aiConfig.configured ? "text-success-foreground" : "text-warning-foreground"
              }`}
            >
              {aiConfig.configured ? (
                <>
                  <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5 text-success-foreground shrink-0" />
                  {formatAiBadgeLabel(aiConfig)}
                </>
              ) : (
                <>
                  <AlertCircle aria-hidden="true" className="w-3.5 h-3.5 text-warning-foreground shrink-0" />
                  Local Summary Mode
                </>
              )}
            </span>
          </div>
          <div>
            <span className="text-[11px] text-muted-foreground block">Active Key (Masked)</span>
            <span className="font-mono font-semibold text-foreground mt-1 block truncate">{aiConfig.masked_key}</span>
          </div>
          <div>
            <span className="text-[11px] text-muted-foreground block">Inference Engine</span>
            <span className="font-mono font-semibold text-primary mt-1 block truncate">{aiConfig.engine}</span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Layers aria-hidden="true" className="w-3.5 h-3.5 text-primary" /> Provider Failover Chain
            </span>
            <span className="text-muted-foreground">
              {(aiConfig.available_providers?.length || 0) > 0
                ? `${aiConfig.available_providers?.length} configured key(s) detected`
                : "No live cloud API key active"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {providerChain.map((item, idx) => (
              <div key={item.name} className="flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg border ${
                    item.active
                      ? "bg-success/10 text-success-foreground border-success/25"
                      : item.detected
                      ? "bg-primary/5 text-primary border-primary/20"
                      : "bg-background text-muted-foreground border-border"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      item.active ? "bg-success" : item.detected ? "bg-primary" : "bg-muted-foreground"
                    }`}
                  />
                  {item.name}
                  {item.active && <span className="text-[9px] uppercase font-bold opacity-80">• Primary</span>}
                </span>
                {idx < providerChain.length - 1 && <ArrowRight aria-hidden="true" className="w-3 h-3 text-muted-foreground" />}
              </div>
            ))}
            <ArrowRight aria-hidden="true" className="w-3 h-3 text-muted-foreground" />
            <span
              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg border ${
                !aiConfig.configured
                  ? "bg-warning/10 text-warning-foreground border-warning/25"
                  : "bg-background text-muted-foreground border-border"
              }`}
            >
              Local Summary Fallback
            </span>
          </div>
        </div>

        <form onSubmit={handleUpdateAiKey} className="space-y-2.5 border-t border-border pt-3">
          <label htmlFor="runtime-provider-key" className="block text-xs font-semibold text-foreground">
            Configure Runtime Provider Key (
            <code className="px-1 py-0.5 rounded bg-muted text-primary font-mono">GROQ</code> /{" "}
            <code className="px-1 py-0.5 rounded bg-muted text-primary font-mono">GEMINI</code> /{" "}
            <code className="px-1 py-0.5 rounded bg-muted text-primary font-mono">XAI</code> /{" "}
            <code className="px-1 py-0.5 rounded bg-muted text-primary font-mono">OPENAI</code>)
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative min-w-0 flex-1">
              <input
                id="runtime-provider-key"
                type={showKeyInput ? "text" : "password"}
                value={newAiKey}
                onChange={(e) => setNewAiKey(e.target.value)}
                placeholder="Paste Groq (gsk_...), AI Studio (AIza...), Vertex (AQ...), xAI (xai-...), or OpenAI (sk-...) key"
                className="ds-input w-full pr-12 font-mono"
              />
              <button
                type="button"
                onClick={() => setShowKeyInput((v) => !v)}
                aria-label={showKeyInput ? "Hide key" : "Reveal key"}
                aria-pressed={showKeyInput}
                className="absolute right-1.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {showKeyInput ? <EyeOff aria-hidden="true" className="w-4 h-4" /> : <Eye aria-hidden="true" className="w-4 h-4" />}
              </button>
            </div>
            <button
              type="submit"
              disabled={!newAiKey.trim() || savingAiKey}
              className="ds-button ds-button-primary shrink-0"
            >
              {savingAiKey ? "Validating..." : "Save & Verify Key"}
            </button>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Keys are routed automatically by prefix without overwriting secondary backup providers in runtime failover.
          </p>
        </form>
      </div>
    </div>
  );

  const aiPreferencesSideCard = (
    <div className="ds-panel min-w-0 space-y-4 p-4 sm:p-5">
      <div className="flex items-center gap-2.5">
        <div className="w-8 h-8 shrink-0 rounded-lg bg-primary/5 border border-primary/20 flex items-center justify-center">
          <Sliders aria-hidden="true" className="w-4 h-4 text-primary" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-foreground">Default Copilot Brief Style</h2>
          <p className="text-[11px] text-muted-foreground">Applied automatically when opening AI Assistant</p>
        </div>
      </div>

      <div className="space-y-2">
        {[
          {
            id: "deep" as const,
            title: "Deep Technical Analysis",
            desc: "Full mitigation configs, CLI verification steps & MITRE ATT&CK mapping",
          },
          {
            id: "executive" as const,
            title: "Executive Security Brief",
            desc: "Risk posture summary, business impact & prioritized action plan",
          },
          {
            id: "concise" as const,
            title: "Concise Triage",
            desc: "High-signal bullet remediation for fast SOC response",
          },
        ].map((modeOpt) => {
          const active = defaultAssistantMode === modeOpt.id;
          return (
            <button
              key={modeOpt.id}
              type="button"
              onClick={() => handleAssistantModeChange(modeOpt.id)}
              aria-pressed={active}
              className={`w-full text-left p-3 rounded-xl border transition-colors ${
                active
                  ? "bg-primary/5 border-primary/40"
                  : "bg-background border-border hover:bg-muted hover:border-primary/20"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className={`text-xs font-bold ${active ? "text-primary" : "text-foreground"}`}>
                  {modeOpt.title}
                </span>
                {active && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary text-on-primary">
                    Default
                  </span>
                )}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1">{modeOpt.desc}</p>
            </button>
          );
        })}
      </div>

      <Link
        href="/assistant"
        className="ds-button ds-button-secondary w-full"
      >
        Launch AI Copilot <ArrowRight aria-hidden="true" className="w-3.5 h-3.5" />
      </Link>
    </div>
  );

  const integrationsCard = (
    <div className="ds-panel min-w-0">
      <div className="border-b border-border px-4 py-4 sm:px-5 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/5 border border-primary/20 flex items-center justify-center shrink-0">
              <Cloud aria-hidden="true" className="w-4 h-4 text-primary" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-foreground">Cloud CSPM & DevSecOps Connectors</h2>
              <p className="text-[11px] text-muted-foreground">
                Active telemetry streams for cloud posture checks, container scanning, and incident alerting
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-success/10 text-success-foreground border border-success/25">
              {connectedCount} / {integrations.length || 5} Active
            </span>
            <button
              type="button"
              onClick={handleSyncAllIntegrations}
              disabled={syncingAll || connectedCount === 0}
              className="ds-button ds-button-secondary"
            >
              <RefreshCw aria-hidden="true" className={`w-3.5 h-3.5 text-primary ${syncingAll ? "animate-spin" : ""}`} />
              {syncingAll ? "Syncing All..." : "Sync All Active"}
            </button>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="relative flex-1 max-w-sm">
            <Search aria-hidden="true" className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Search connectors"
              value={integrationSearch}
              onChange={(e) => setIntegrationSearch(e.target.value)}
              placeholder="Filter connectors by name, region, account..."
              className="ds-input w-full pl-9 pr-10 [&::-webkit-search-cancel-button]:hidden"
            />
            {integrationSearch && (
              <button
                type="button"
                onClick={() => setIntegrationSearch("")}
                aria-label="Clear search"
                className="absolute right-1.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X aria-hidden="true" className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="inline-flex items-center gap-1 bg-muted p-1 rounded-lg border border-border text-[11px] font-semibold self-start sm:self-auto">
            {(["All", "Connected", "Disconnected"] as const).map((statusOpt) => (
              <button
                key={statusOpt}
                type="button"
                onClick={() => setIntegrationFilter(statusOpt)}
                aria-pressed={integrationFilter === statusOpt}
                className={`min-h-7 px-2.5 py-1 rounded-md transition-colors ${
                  integrationFilter === statusOpt
                    ? "bg-card text-primary"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {statusOpt}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="divide-y divide-border">
        {filteredIntegrations.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted-foreground">
            No connectors match the current filter criteria.
          </div>
        ) : (
          filteredIntegrations.map((int, i) => {
            const isConnected = int.status === "Connected";
            const isSyncing = busyIntegration === `${int.name}-sync`;
            const isToggling = busyIntegration === `${int.name}-toggle`;
            const badge = getProviderMonogram(int);
            return (
              <div
                key={int.id || i}
                className="p-4 sm:px-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-background transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl border font-mono text-[11px] font-bold flex items-center justify-center shrink-0 ${badge.badgeClass}`}
                  >
                    {badge.code}
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-semibold text-foreground">{int.name}</h3>
                      {int.category && (
                        <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border">
                          {int.category}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5 text-xs text-muted-foreground flex-wrap">
                      {int.account && (
                        <span className="max-w-full break-all rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground">
                          {int.account}
                        </span>
                      )}
                      {int.region && <span>Region: {int.region}</span>}
                      <span>• Last sync: {int.last_sync}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:self-center">
                  {isConnected ? (
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-success/10 text-success-foreground border border-success/25">
                      <span className="w-1.5 h-1.5 rounded-full bg-success" />
                      Connected
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-muted text-muted-foreground border border-border">
                      <XCircle aria-hidden="true" className="w-3.5 h-3.5 text-muted-foreground" /> Disconnected
                    </span>
                  )}

                  {isConnected && (
                    <button
                      type="button"
                      onClick={() => handleIntegrationAction(int.name, "sync")}
                      disabled={isSyncing}
                      aria-label={`Sync ${int.name} telemetry`}
                      title="Sync telemetry now"
                      className="ds-button ds-button-quiet min-h-8 min-w-8 p-1.5"
                    >
                      <RefreshCw aria-hidden="true" className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin text-primary" : ""}`} />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleIntegrationAction(int.name, "toggle")}
                    disabled={isToggling}
                    className={`ds-button ${
                      isConnected
                        ? "ds-button-danger"
                        : "ds-button-secondary"
                    }`}
                  >
                    {isToggling ? "Updating..." : isConnected ? "Disconnect" : "Connect"}
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  const apiWebhooksCard = (
    <div className="ds-panel min-w-0">
      <div className="border-b border-border px-4 py-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-primary/5 border border-primary/20 flex items-center justify-center shrink-0">
            <Key aria-hidden="true" className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-foreground">API Tokens & GitHub CI/CD Webhook</h2>
            <p className="text-[11px] text-muted-foreground">
              Authenticate external scanners, GitHub Actions workflows, and automated telemetry ingestion
            </p>
          </div>
        </div>
        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-primary/5 text-primary border border-primary/20 shrink-0">
          {apiTokens.length} Scoped Key(s)
        </span>
      </div>

      <div className="space-y-6 p-4 sm:p-5">
        <div className="p-4 rounded-xl bg-background border border-border space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <Webhook aria-hidden="true" className="w-4 h-4 text-primary" />
              GitHub Push Webhook Endpoint
            </span>
            <button
              type="button"
              onClick={handleTriggerWebhookTest}
              disabled={testingWebhook}
              className="ds-button ds-button-secondary"
            >
              <Zap aria-hidden="true" className={`w-3.5 h-3.5 text-primary ${testingWebhook ? "animate-spin" : ""}`} />
              {testingWebhook ? "Dispatching..." : "Trigger Test Scan"}
            </button>
          </div>
          <div className="flex items-center gap-2">
            <code className="min-w-0 flex-1 rounded-lg border border-border bg-card px-3 py-2 font-mono text-xs text-foreground wrap-anywhere">
              {webhookEndpoint}
            </code>
            <button
              type="button"
              onClick={() => copyText(webhookEndpoint, "webhook-url")}
              className="ds-button ds-button-quiet shrink-0"
            >
              {copiedId === "webhook-url" ? (
                <>
                  <Check aria-hidden="true" className="w-3.5 h-3.5 text-success-foreground" />
                  <span className="text-success-foreground">Copied</span>
                </>
              ) : (
                <>
                  <Copy aria-hidden="true" className="w-3.5 h-3.5" />
                  <span>Copy URL</span>
                </>
              )}
            </button>
          </div>
          {webhookLastResult && (
            <div
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-[11px] font-medium ${
                webhookLastResult.ok
                  ? "bg-success/10 border-success/25 text-success-foreground"
                  : "bg-destructive/5 border-destructive/25 text-critical-foreground"
              }`}
            >
              <span className="flex items-center gap-1.5">
                {webhookLastResult.ok ? (
                  <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5 text-success-foreground shrink-0" />
                ) : (
                  <AlertCircle aria-hidden="true" className="w-3.5 h-3.5 text-destructive shrink-0" />
                )}
                {webhookLastResult.message}
              </span>
              <span className="font-mono opacity-75">{webhookLastResult.timestamp}</span>
            </div>
          )}
        </div>

        {latestCreatedToken && (
          <div className="p-3.5 rounded-xl bg-success/10 border border-success/25 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-success-foreground flex items-center gap-1.5">
                <CheckCircle2 aria-hidden="true" className="w-4 h-4 text-success-foreground" />
                New Token Created: {latestCreatedToken.label}
              </span>
              <button
                type="button"
                onClick={() => setLatestCreatedToken(null)}
                className="text-[11px] font-semibold text-success-foreground hover:underline"
              >
                Done
              </button>
            </div>
            <div className="flex items-center gap-2">
              <code className="min-w-0 flex-1 rounded-lg border border-success/25 bg-card px-3 py-2 font-mono text-xs text-success-foreground wrap-anywhere">
                {latestCreatedToken.token}
              </code>
              <button
                type="button"
                onClick={() => copyText(latestCreatedToken.token, "latest-secret-token")}
                className="ds-button ds-button-secondary shrink-0"
              >
                {copiedId === "latest-secret-token" ? <Check aria-hidden="true" className="w-3.5 h-3.5" /> : <Copy aria-hidden="true" className="w-3.5 h-3.5" />}
                {copiedId === "latest-secret-token" ? "Copied" : "Copy Secret"}
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleGenerateToken} className="space-y-3">
          <label htmlFor="new-token-description" className="block text-xs font-semibold text-foreground">Token description</label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              id="new-token-description"
              type="text"
              value={newTokenLabel}
              onChange={(e) => setNewTokenLabel(e.target.value)}
              placeholder="e.g. Production Kubernetes agent"
              className="ds-input min-w-0 flex-1"
            />
            <button
              type="submit"
              className="ds-button ds-button-primary shrink-0"
            >
              <Plus aria-hidden="true" className="w-4 h-4" />
              Generate New API Key
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] font-semibold text-muted-foreground mr-1">Token Scopes:</span>
            {ALL_TOKEN_SCOPES.map((scope) => {
              const selected = selectedScopes.includes(scope);
              return (
                <button
                  key={scope}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleScope(scope)}
                  className={`inline-flex items-center gap-1 text-[11px] font-mono min-h-7 px-2 rounded-md border transition-colors ${
                    selected
                      ? "bg-primary text-on-primary border-primary"
                      : "bg-background text-muted-foreground border-border hover:border-primary/40"
                  }`}
                >
                  {selected ? (
                    <Check className="w-3 h-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <Plus className="w-3 h-3 shrink-0" aria-hidden="true" />
                  )}
                  <span>{scope}</span>
                </button>
              );
            })}
          </div>
        </form>

        <div className="space-y-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Active Scoped Tokens</h3>
          <div className="divide-y divide-border border border-border rounded-xl overflow-hidden">
            {apiTokens.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground bg-card">
                No active API tokens. Generate one above to authenticate CI/CD runners.
              </div>
            ) : (
              apiTokens.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 bg-card hover:bg-background flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="wrap-anywhere text-xs font-bold text-foreground">{item.label}</span>
                      {item.scopes.map((scope) => (
                        <span
                          key={scope}
                          className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-primary/5 text-primary border border-primary/20"
                        >
                          {scope}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-3 text-[11px] text-muted-foreground flex-wrap">
                      <code className="max-w-full break-all rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">
                        {item.token || item.prefix}
                      </code>
                      <span>Created: {item.created}</span>
                      <span>• Last used: {item.lastUsed}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                    <button
                      type="button"
                      onClick={() => copyText(item.token || item.prefix, item.id)}
                      className="ds-button ds-button-quiet"
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check aria-hidden="true" className="w-3 h-3 text-success-foreground" />
                          <span className="text-success-foreground">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy aria-hidden="true" className="w-3 h-3" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRevokeToken(item.id, item.label)}
                      className="ds-button ds-button-danger min-h-8 min-w-8 p-1.5"
                      aria-label={`Revoke ${item.label}`}
                      title="Revoke token"
                    >
                      <Trash2 aria-hidden="true" className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );

  const webhookSnippetsCard = (
    <div className="ds-panel min-w-0 space-y-4 p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 shrink-0 rounded-lg bg-muted border border-border flex items-center justify-center">
            <Terminal aria-hidden="true" className="w-4 h-4 text-foreground" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-foreground">Webhook Integration Snippet</h2>
            <p className="text-[11px] text-muted-foreground">Drop directly into terminal or GitHub Actions</p>
          </div>
        </div>
      </div>

      <div className="inline-flex items-center gap-1 bg-muted p-1 rounded-lg border border-border text-[11px] font-semibold">
        <button
          type="button"
          onClick={() => setSnippetTab("curl")}
          aria-pressed={snippetTab === "curl"}
          className={`min-h-7 px-2.5 py-1 rounded-md transition-colors ${
            snippetTab === "curl" ? "bg-card text-primary" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          cURL
        </button>
        <button
          type="button"
          onClick={() => setSnippetTab("github")}
          aria-pressed={snippetTab === "github"}
          className={`min-h-7 px-2.5 py-1 rounded-md transition-colors ${
            snippetTab === "github" ? "bg-card text-primary" : "text-muted-foreground hover:text-foreground"
          }`}
        >
          GitHub Actions YAML
        </button>
      </div>

      <pre className="p-3.5 rounded-xl bg-background text-foreground text-xs font-mono whitespace-pre-wrap wrap-anywhere leading-relaxed border border-border">
        {snippetTab === "curl" ? curlSnippet : githubYamlSnippet}
      </pre>

      <button
        type="button"
        onClick={() => copyText(snippetTab === "curl" ? curlSnippet : githubYamlSnippet, `snippet-${snippetTab}`)}
        className="ds-button ds-button-secondary w-full"
      >
        {copiedId === `snippet-${snippetTab}` ? (
          <>
            <Check aria-hidden="true" className="w-3.5 h-3.5 text-success-foreground" /> Copied Snippet
          </>
        ) : (
          <>
            <Copy aria-hidden="true" className="w-3.5 h-3.5" /> Copy {snippetTab === "curl" ? "cURL Command" : "Workflow Step"}
          </>
        )}
      </button>
    </div>
  );

  const operatorProfileCard = (
    <div className="ds-panel min-w-0">
      <div className="border-b border-border px-4 py-4 sm:px-5 flex items-center gap-2.5">
        <div className="w-9 h-9 rounded-xl bg-success/10 border border-success/25 flex items-center justify-center shrink-0">
          <UserIcon aria-hidden="true" className="w-4 h-4 text-success-foreground" />
        </div>
        <div>
          <h2 className="text-sm font-bold text-foreground">Operator Profile</h2>
          <p className="text-[11px] text-muted-foreground">Authenticated SOC identity & active session</p>
        </div>
      </div>

      <form onSubmit={handleSaveProfile} className="space-y-4 p-4 sm:p-5">
        <div>
          <label htmlFor="operator-display-name" className="mb-1.5 block text-xs font-semibold text-foreground">Display name</label>
          <input
            id="operator-display-name"
            type="text"
            autoComplete="name"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            className="ds-input w-full"
          />
        </div>
        <div>
          <label htmlFor="operator-email" className="mb-1.5 block text-xs font-semibold text-foreground">Email address</label>
          <input
            id="operator-email"
            type="email"
            disabled
            value={userProfile.email}
            className="ds-input w-full bg-muted font-mono text-muted-foreground"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-foreground">Clearance role</span>
            <div className="bg-muted border border-border rounded-lg px-3 py-2 text-xs font-semibold text-foreground flex items-center gap-1.5">
              <Lock aria-hidden="true" className="w-3.5 h-3.5 text-success-foreground shrink-0" />
              <span className="truncate">Super Admin</span>
            </div>
          </div>
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-foreground">Active sessions</span>
            <div className="bg-muted border border-border rounded-lg px-3 py-2 text-xs font-mono font-semibold text-foreground">
              {userProfile.active_sessions} Bearer Token(s)
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={savingProfile}
          className="ds-button ds-button-primary w-full"
        >
          {savingProfile ? "Saving Profile..." : "Update Operator Profile"}
        </button>
      </form>
    </div>
  );

  const alertPoliciesCard = (
    <div className="ds-panel min-w-0">
      <div className="border-b border-border px-4 py-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-destructive/5 border border-destructive/25 flex items-center justify-center shrink-0">
            <Bell aria-hidden="true" className="w-4 h-4 text-destructive" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-foreground">Alerting & Detection Policies</h2>
            <p className="text-[11px] text-muted-foreground">SOC notification routing and IDS automation</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            setPrefs(DEFAULT_POLICIES);
            void handleSavePreferences(DEFAULT_POLICIES);
          }}
          title="Restore recommended security defaults"
          className="ds-button ds-button-quiet"
        >
          <RotateCcw aria-hidden="true" className="w-3 h-3" /> Reset
        </button>
      </div>

      <div className="space-y-2.5 p-4 sm:p-5">
        {[
          {
            key: "emailCritical" as const,
            title: "Critical & High Email Dispatch",
            desc: "Immediate notification on CRITICAL or HIGH findings",
          },
          {
            key: "slackWebhook" as const,
            title: "Slack #secops-critical-alerts",
            desc: "Stream real-time IDS & audit events to Slack",
          },
          {
            key: "autoAlertIds" as const,
            title: "Auto-Escalate ML IDS Detections",
            desc: "Automatically open Alert tickets when RF-IDS confidence > 85%",
          },
          {
            key: "strictCspmDrift" as const,
            title: "Continuous CSPM Drift Detection",
            desc: "Flag non-compliant AWS S3, IAM, and RDS resources",
          },
          {
            key: "weeklyDigest" as const,
            title: "Weekly Executive Posture Digest",
            desc: "Send PDF summary of risk trends every Monday",
          },
        ].map((item) => (
          <div
            key={item.key}
            className="flex items-center justify-between gap-3 p-2.5 rounded-xl hover:bg-background border border-transparent hover:border-border transition-colors"
          >
            <div className="min-w-0">
              <div className="text-xs font-semibold text-foreground">{item.title}</div>
              <div className="text-[11px] text-muted-foreground">{item.desc}</div>
            </div>
            <ToggleSwitch
              label={item.title}
              checked={prefs[item.key]}
              onChange={(checked) => setPrefs((prev) => ({ ...prev, [item.key]: checked }))}
            />
          </div>
        ))}

        <button
          type="button"
          onClick={() => handleSavePreferences()}
          disabled={savingPrefs}
          className="ds-button ds-button-primary mt-2 w-full"
        >
          {savingPrefs ? "Saving Policies..." : "Save Alerting Policies"}
        </button>
      </div>
    </div>
  );

  const architectureReferenceCard = (
    <div className="ds-panel min-w-0">
      <div className="border-b border-border px-4 py-4 sm:px-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-primary/5 border border-primary/20 flex items-center justify-center shrink-0">
            <Shield aria-hidden="true" className="w-4 h-4 text-primary" />
          </div>
          <div>
            <h2 className="text-sm font-bold text-foreground">Security Telemetry Architecture</h2>
            <p className="text-[11px] text-muted-foreground">Unified verification pipeline</p>
          </div>
        </div>
        <span className="text-[10px] font-mono font-semibold px-2.5 py-0.5 rounded-full bg-primary/5 text-primary border border-primary/20 shrink-0">
          Zero-Hallucination
        </span>
      </div>

      <div className="space-y-3.5 p-4 sm:p-5">
        <p className="text-xs text-muted-foreground leading-relaxed">
          SentinelX correlates live Random Forest IDS classifications, 8-stage DevSecOps audits, and Cloud CSPM drift checks into a verified evidence context for your AI Copilot.
        </p>
        <div className="pt-1 flex flex-wrap items-center gap-3 text-xs border-t border-border">
          <Link
            href="/assistant"
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline transition-colors pt-2"
          >
            Open AI Copilot <ExternalLink aria-hidden="true" className="w-3 h-3" />
          </Link>
          <span aria-hidden="true" className="text-muted-foreground pt-2">•</span>
          <Link
            href="/devsecops"
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline transition-colors pt-2"
          >
            Launch Audit <ExternalLink aria-hidden="true" className="w-3 h-3" />
          </Link>
          <span aria-hidden="true" className="text-muted-foreground pt-2">•</span>
          <Link
            href="/monitoring"
            className="inline-flex items-center gap-1 font-semibold text-primary hover:underline transition-colors pt-2"
          >
            System Health <ExternalLink aria-hidden="true" className="w-3 h-3" />
          </Link>
        </div>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl min-w-0 space-y-5 pb-8">
      <header className="flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h1 className="ds-page-heading">Platform settings</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
            Manage AI providers, cloud connectors, API keys, webhooks, and alerting policies.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleSyncAllIntegrations}
            disabled={syncingAll || connectedCount === 0}
            className="ds-button ds-button-secondary"
          >
            <Cloud aria-hidden="true" className="size-4" />
            {syncingAll ? "Syncing..." : "Sync connectors"}
          </button>
          <button
            type="button"
            onClick={loadSettings}
            className="ds-button ds-button-quiet"
          >
            <RefreshCw aria-hidden="true" className={`size-4 ${loading ? "animate-spin" : ""}`} />
            Refresh status
          </button>
        </div>
      </header>

      <nav aria-label="Settings sections" className="ds-panel flex flex-wrap gap-1.5 p-2">
        {[
          { id: "overview" as const, label: "All Settings", icon: Settings, badge: null },
          {
            id: "ai" as const,
            label: "AI Copilot & Failover",
            icon: Sparkles,
            badge: aiConfig.configured ? aiConfig.provider || "Live" : "Local",
          },
          {
            id: "integrations" as const,
            label: "Cloud & CI Connectors",
            icon: Cloud,
            badge: `${connectedCount}/${integrations.length || 5}`,
          },
          {
            id: "api" as const,
            label: "API Keys & Webhooks",
            icon: Key,
            badge: String(apiTokens.length),
          },
          {
            id: "profile" as const,
            label: "Operator & Policies",
            icon: UserIcon,
            badge: `${enabledPoliciesCount}/5`,
          },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              aria-pressed={isActive}
              className={`flex items-center gap-2 min-h-9 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors ${
                isActive
                  ? "bg-primary text-on-primary"
                  : "text-muted-foreground hover:text-foreground hover:bg-muted"
              }`}
            >
              <Icon aria-hidden="true" className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.badge && (
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                    isActive ? "bg-on-primary text-primary" : "bg-muted text-foreground"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="ds-panel min-w-0 p-4 h-full">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">AI Copilot Engine</span>
              <div className="mt-1.5 flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                    aiConfig.configured
                      ? "bg-success/10 text-success-foreground border-success/25"
                      : "bg-warning/10 text-warning-foreground border-warning/25"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      aiConfig.configured ? "bg-success" : "bg-warning"
                    }`}
                  />
                  {formatAiBadgeLabel(aiConfig)}
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground mt-1.5 font-mono truncate max-w-full">{aiConfig.engine}</p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-warning/10 border border-warning/25 flex items-center justify-center shrink-0">
              <Sparkles aria-hidden="true" className="w-4 h-4 text-warning-foreground" />
            </div>
          </div>
        </div>

        <div className="ds-panel min-w-0 p-4 h-full">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Cloud & CI Connectors</span>
              <div className="mt-1.5 text-lg font-bold tabular-nums text-foreground">
                {connectedCount}{" "}
                <span className="text-xs font-normal text-muted-foreground">/ {integrations.length || 5} Connected</span>
              </div>
              <div className="mt-2 h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-primary transition-[width] duration-200"
                  style={{ width: `${connectorPct}%` }}
                />
              </div>
            </div>
            <div className="w-9 h-9 rounded-lg bg-primary/5 border border-primary/20 flex items-center justify-center shrink-0">
              <Cloud aria-hidden="true" className="w-4 h-4 text-primary" />
            </div>
          </div>
        </div>

        <div className="ds-panel min-w-0 p-4 h-full">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">ML Intrusion Engine</span>
              <div className="mt-1.5 text-sm font-bold text-foreground flex items-center gap-1.5 flex-wrap">
                {mlEngine.name} v{mlEngine.version}
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-success/10 text-success-foreground border border-success/25 font-semibold">
                  {mlEngine.accuracy}% ACC
                </span>
              </div>
              <Link
                href="/threats"
                className="text-[11px] font-semibold text-primary hover:underline inline-flex items-center gap-1 mt-1.5"
              >
                Inspect Model Telemetry <ArrowRight aria-hidden="true" className="w-3 h-3" />
              </Link>
            </div>
            <div className="w-9 h-9 rounded-lg bg-primary/5 border border-primary/20 flex items-center justify-center shrink-0">
              <Cpu aria-hidden="true" className="w-4 h-4 text-primary" />
            </div>
          </div>
        </div>

        <div className="ds-panel min-w-0 p-4 h-full">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">Authenticated Operator</span>
              <div className="mt-1.5 text-sm font-bold text-foreground truncate max-w-full">{userProfile.name}</div>
              <p className="text-[11px] text-muted-foreground mt-1 truncate max-w-full font-mono">
                {userProfile.email} • {userProfile.active_sessions}{" "}
                {userProfile.active_sessions === 1 ? "session" : "sessions"}
              </p>
            </div>
            <div className="w-9 h-9 rounded-lg bg-success/10 border border-success/25 flex items-center justify-center shrink-0">
              <Shield aria-hidden="true" className="w-4 h-4 text-success-foreground" />
            </div>
          </div>
        </div>
      </div>

      {activeTab === "overview" && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          <div className="xl:col-span-2 space-y-6">
            {aiCopilotCard}
            {integrationsCard}
            {apiWebhooksCard}
          </div>
          <div className="space-y-6">
            {operatorProfileCard}
            {alertPoliciesCard}
            {architectureReferenceCard}
          </div>
        </div>
      )}

      {activeTab === "ai" && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          <div className="xl:col-span-2 space-y-6">{aiCopilotCard}</div>
          <div className="space-y-6">
            {aiPreferencesSideCard}
            {architectureReferenceCard}
          </div>
        </div>
      )}

      {activeTab === "integrations" && <div className="space-y-6">{integrationsCard}</div>}

      {activeTab === "api" && (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          <div className="xl:col-span-2 space-y-6">{apiWebhooksCard}</div>
          <div className="space-y-6">{webhookSnippetsCard}</div>
        </div>
      )}

      {activeTab === "profile" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="space-y-6">
            {operatorProfileCard}
            {architectureReferenceCard}
          </div>
          <div className="space-y-6">{alertPoliciesCard}</div>
        </div>
      )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed inset-x-4 bottom-4 z-50 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:max-w-md flex items-center justify-between gap-3 px-4 py-3 rounded-xl border text-xs font-medium shadow-lg animate-slide-in-right ${
            toast.type === "success"
              ? "bg-success/10 border-success/25 text-success-foreground"
              : toast.type === "error"
              ? "bg-destructive/5 border-destructive/25 text-critical-foreground"
              : "bg-primary/5 border-primary/20 text-info-foreground"
          }`}
        >
          <div className="flex min-w-0 items-center gap-2">
            {toast.type === "success" ? (
              <CheckCircle2 aria-hidden="true" className="w-4 h-4 text-success-foreground shrink-0" />
            ) : toast.type === "error" ? (
              <AlertCircle aria-hidden="true" className="w-4 h-4 text-destructive shrink-0" />
            ) : (
              <Sparkles aria-hidden="true" className="w-4 h-4 text-primary shrink-0" />
            )}
            <span className="wrap-anywhere">{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="shrink-0 rounded px-1 py-1 text-xs font-semibold underline underline-offset-2"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}
