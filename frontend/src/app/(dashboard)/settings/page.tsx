"use client";

import { useSearchParams } from "next/navigation";
import { settingsSections } from "@/components/layout/navigation";
import { AccountSettings, type UserProfile, type AlertPolicies } from "./AccountSettings";
import Link from "next/link";
import { API_URL, apiFetch as fetch, getCachedData, setCachedData } from "@/lib/api";
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Cloud,
  Copy,
  Cpu,
  Eye,
  EyeOff,
  Key,
  Layers,
  Plus,
  RefreshCw,
  Search,
  Sliders,
  Sparkles,
  Terminal,
  Trash2,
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
  tree_count: number;
  accuracy: number | null;
  dataset: string;
  classifier: string;
}

interface SettingsData {
  integrations: Integration[];
  ai_config: AIConfig;
  policies: AlertPolicies;
  ml_engine?: MLEngineInfo | null;
  user: UserProfile;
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

type IntegrationFilter = "All" | "Connected" | "Disconnected";
type ResponseMode = "deep" | "executive" | "concise";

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

export default function SettingsPage() {
  const section = useSearchParams().get("section");
  const activeTab = settingsSections.find(item => item.id === section)?.id ?? "general";
  const [settings, setSettings] = useState<SettingsData | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [integrationSearch, setIntegrationSearch] = useState("");
  const [integrationFilter, setIntegrationFilter] = useState<IntegrationFilter>("All");
  const [syncingAll, setSyncingAll] = useState(false);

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
  const [apiTokens, setApiTokens] = useState<ApiTokenItem[]>([]);

  const [editName, setEditName] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [prefs, setPrefs] = useState<AlertPolicies | null>(null);
  const [savingPrefs, setSavingPrefs] = useState(false);

  const showToast = useCallback((message: string, type: "success" | "info" | "error" = "success") => {
    setToast({ message, type });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  }, []);

  const loadSettings = useCallback(async (signal?: AbortSignal) => {
    setToast(null);
    setLoading(true);
    setLoadError(false);
    try {
      const cached = signal && getCachedData<SettingsData>("/api/settings", 30000);
      const data = cached || await fetch(`${API_URL}/api/settings`, { signal }).then(async response => {
        if (!response.ok) throw new Error("Settings unavailable");
        return await response.json() as SettingsData;
      });
      if (!data?.user || !data.ai_config || !data.policies || !Array.isArray(data.integrations)) {
        throw new Error("Incomplete settings");
      }
      if (signal?.aborted) return;
      setSettings(data);
      setEditName(data.user.name);
      setPrefs(data.policies);
      if (!signal) showToast("Settings refreshed.", "info");
    } catch {
      if (!signal?.aborted) setLoadError(true);
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    const controller = new AbortController();
    async function initialize() {
      await loadSettings(controller.signal);
      if (controller.signal.aborted) return;
      try {
        const savedMode = localStorage.getItem(MODE_STORAGE_KEY);
        if (savedMode === "deep" || savedMode === "executive" || savedMode === "concise") {
          setDefaultAssistantMode(savedMode);
        }
        const savedTokens = localStorage.getItem(TOKENS_STORAGE_KEY);
        if (savedTokens) {
          const parsed = JSON.parse(savedTokens);
          if (Array.isArray(parsed)) setApiTokens(parsed);
        }
      } catch {
        showToast("Could not read this browser’s preferences.", "error");
      }
    }
    void initialize();
    return () => controller.abort();
  }, [loadSettings, showToast]);

  useEffect(() => {
    if (settings) setCachedData("/api/settings", settings);
  }, [settings]);

  if (!settings || !prefs) {
    return (
      <div className="mx-auto max-w-7xl">
        <h1 className="ds-page-heading">Settings</h1>
        {loadError ? (
          <div role="alert" className="ds-panel mt-6 space-y-4 p-8 text-center">
            <p>We couldn’t load your settings. Check your connection and try again.</p>
            <button type="button" className="ds-button ds-button-primary" onClick={() => void loadSettings()}>Try again</button>
          </div>
        ) : (
          <div role="status" className="mt-8 grid gap-6 xl:grid-cols-2">
            <span className="sr-only">Loading settings…</span>
            <div className="h-96 animate-pulse rounded-xl bg-muted" />
            <div className="h-96 animate-pulse rounded-xl bg-muted" />
          </div>
        )}
      </div>
    );
  }

  const { user: userProfile, ai_config: aiConfig, integrations, ml_engine: mlEngine } = settings;
  const connectedCount = integrations.filter(item => item.status === "Connected").length;
  const busy = loading || savingPrefs || savingProfile || syncingAll || !!busyIntegration || savingAiKey || testingAiKey;
  const unsaved = editName !== userProfile.name || (Object.keys(prefs) as (keyof AlertPolicies)[]).some(key => prefs[key] !== settings.policies[key]);
  const updateSettings = (changes: Partial<SettingsData>) => {
    setSettings(current => current && { ...current, ...changes });
  };

  const persistTokens = (tokens: ApiTokenItem[]) => {
    try {
      if (typeof window !== "undefined") {
        const sanitized = tokens.map((item) => {
          const rest = { ...item };
          delete rest.token;
          return rest;
        });
        localStorage.setItem(TOKENS_STORAGE_KEY, JSON.stringify(sanitized));
        setApiTokens(sanitized);
        return true;
      }
    } catch {
      showToast("Could not save to this browser.", "error");
    }
  };

  const copyText = async (text: string, id: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      showToast("Copied to clipboard", "info");
      setTimeout(() => setCopiedId(cur => cur === id ? null : cur), 2000);
    } catch {
      showToast("Couldn’t copy. Select the text and copy it manually.", "error");
    }
  };

  const handleAssistantModeChange = (mode: ResponseMode) => {
    try {
      localStorage.setItem(MODE_STORAGE_KEY, mode);
      setDefaultAssistantMode(mode);
    } catch {
      showToast("Could not save the response style in this browser.", "error");
      return;
    }
    showToast("Response style saved in this browser.", "info");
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
      if (!res.ok) throw new Error("Key update failed");
      updateSettings({ ai_config: {
        ...aiConfig,
        configured: !!data.configured,
        key_present: true,
        masked_key: data.masked_key || aiConfig.masked_key,
        provider: data.provider || aiConfig.provider,
        available_providers: Array.isArray(data.available_providers) ? data.available_providers : aiConfig.available_providers,
        engine: data.engine || aiConfig.engine,
      } });
      setShowKeyInput(false);
      setNewAiKey("");
      if (data.configured) {
        showToast(`${data.provider || "AI"} key verified.`);
      } else {
        showToast("The key was saved but could not be verified. Check your provider settings.", "error");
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
      if (!res.ok) throw new Error("Status unavailable");
      const isOk = !!data.gemini_api_key_configured;
      const providerName = typeof data.provider === "string" ? data.provider : isOk ? "AI Engine" : "Local Summary Mode";
      const engineName =
        typeof data.engine === "string"
          ? data.engine
          : isOk
          ? `${providerName} Active`
          : "Local recorded-data summary";
      updateSettings({ ai_config: {
        ...aiConfig,
        configured: isOk,
        key_present: !!data.key_present,
        provider: providerName,
        available_providers: Array.isArray(data.available_providers) ? data.available_providers : aiConfig.available_providers,
        engine: engineName,
      } });
      if (isOk) {
        showToast(`Connected to ${providerName}.`, "success");
      } else {
        showToast("No provider is available. The assistant is using local summaries.", "error");
      }
    } catch {
      showToast("Failed to reach AI status endpoint.", "error");
    } finally {
      setTestingAiKey(false);
    }
  };

  const handleIntegrationAction = async (name: string, action: "toggle" | "sync") => {
    if (action === "toggle" && integrations.some(item => item.name === name && item.status === "Connected") &&
      !window.confirm(`Disconnect ${name}?`)) return;
    setBusyIntegration(`${name}-${action}`);
    try {
      const res = await fetch(`${API_URL}/api/settings/integrations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, action }),
      });
      if (!res.ok) throw new Error("Update failed");
      const data = await res.json();
      if (!Array.isArray(data.integrations)) throw new Error("Missing connections");
      updateSettings({ integrations: data.integrations });
      showToast(
        action === "sync"
          ? `Updated the sync time for ${name}.`
          : `Updated connection status for ${name}.`,
        "success"
      );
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
      if (!res.ok) throw new Error("Update failed");
      const data = await res.json();
      if (!Array.isArray(data.integrations)) throw new Error("Missing connections");
      updateSettings({ integrations: data.integrations });
      showToast(`Updated sync times for ${data.synced ?? connectedCount} connections.`, "success");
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
    const randomHex = Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, "0")).join("");
    const fullToken = `sample_${randomHex}`;
    const prefix = `sample_${randomHex.slice(0, 6)}••••••••••${randomHex.slice(-4)}`;
    const newItem: ApiTokenItem = {
      id: `tok-${Date.now()}`,
      label,
      prefix,
      scopes: [...selectedScopes],
      created: new Date().toLocaleDateString(),
      lastUsed: "Never",
    };
    if (!persistTokens([newItem, ...apiTokens])) return;
    setLatestCreatedToken({ label, token: fullToken });
    setNewTokenLabel("");
    showToast(`Created a local example for "${label}".`, "success");
  };

  const handleRevokeToken = (id: string, label: string) => {
    if (!window.confirm(`Remove the example token “${label}” from this browser?`)) return;
    if (latestCreatedToken?.label === label) setLatestCreatedToken(null);
    if (!persistTokens(apiTokens.filter(t => t.id !== id))) return;
    showToast(`Removed example token "${label}".`, "info");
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
      if (!res.ok) throw new Error("Update failed");
      const data = await res.json();
      updateSettings({ user: { ...userProfile, name: data.user.name } });
      setEditName(data.user.name);
      try {
        localStorage.setItem("sentinelx_user", JSON.stringify(data.user));
        window.dispatchEvent(new CustomEvent("sentinelx-user-updated"));
      } catch {
        showToast("Name saved. Sign in again to see it in the navigation bar.", "info");
        return;
      }
      showToast("Display name saved.", "success");
    } catch {
      showToast("Couldn’t save your name. Please try again.", "error");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSavePreferences = async () => {
    setSavingPrefs(true);
    try {
      const res = await fetch(`${API_URL}/api/settings/policies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(prefs),
      });
      if (!res.ok) throw new Error("Update failed");
      const data = await res.json();
      if (!data.policies) throw new Error("Missing preferences");
      setPrefs(data.policies);
      updateSettings({ policies: data.policies });
      showToast("Alert preferences saved until the server restarts.", "success");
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
            <h2 className="text-base font-bold text-foreground">AI provider</h2>
            <p className="text-xs text-muted-foreground">
              The assistant uses local summaries when no provider is available.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleVerifyAiConnection}
          disabled={busy}
          className="ds-button ds-button-secondary"
        >
          <Activity aria-hidden="true" className={`w-3.5 h-3.5 text-primary ${testingAiKey ? "animate-spin" : ""}`} />
          {testingAiKey ? "Verifying..." : "Test connection"}
        </button>
      </div>

      <div className="space-y-5 p-4 sm:p-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-background border border-border rounded-xl p-3.5 text-xs">
          <div>
            <span className="text-xs text-muted-foreground block">Provider</span>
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
                  Local summary
                </>
              )}
            </span>
          </div>
          <div>
            <span className="text-xs text-muted-foreground block">Saved key</span>
            <span className="font-mono font-semibold text-foreground mt-1 block truncate">{aiConfig.masked_key}</span>
          </div>
          <div>
            <span className="text-xs text-muted-foreground block">Model</span>
            <span className="font-mono font-semibold text-primary mt-1 block truncate">{aiConfig.engine}</span>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
              <Layers aria-hidden="true" className="w-3.5 h-3.5 text-primary" /> Available providers
            </span>
            <span className="text-muted-foreground">
              {(aiConfig.available_providers?.length || 0) > 0
                ? `${aiConfig.available_providers?.length} configured key(s) detected`
                : "No provider key in use"}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {providerChain.map((item, idx) => (
              <div key={item.name} className="flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg border ${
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
                  {item.active && <span className="text-xs uppercase font-bold opacity-80">• Primary</span>}
                </span>
                {idx < providerChain.length - 1 && <ArrowRight aria-hidden="true" className="w-3 h-3 text-muted-foreground" />}
              </div>
            ))}
            <ArrowRight aria-hidden="true" className="w-3 h-3 text-muted-foreground" />
            <span
              className={`inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-lg border ${
                !aiConfig.configured
                  ? "bg-warning/10 text-warning-foreground border-warning/25"
                  : "bg-background text-muted-foreground border-border"
              }`}
            >
              Local summary
            </span>
          </div>
        </div>

        <form onSubmit={handleUpdateAiKey} className="space-y-2.5 border-t border-border pt-3">
          <label htmlFor="runtime-provider-key" className="block text-xs font-semibold text-foreground">
            Provider API key
          </label>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative min-w-0 flex-1">
              <input
                id="runtime-provider-key"
                type={showKeyInput ? "text" : "password"}
                value={newAiKey}
                onChange={(e) => setNewAiKey(e.target.value)}
                autoComplete="off"
                placeholder="Paste a provider API key"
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
              disabled={!newAiKey.trim() || busy}
              className="ds-button ds-button-primary shrink-0"
            >
              {savingAiKey ? "Validating..." : "Save and verify"}
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            SentinelX identifies the provider from the key. Changes last until the server restarts.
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
          <h2 className="text-base font-bold text-foreground">Response style</h2>
          <p className="text-xs text-muted-foreground">Choose how the assistant answers on this device.</p>
        </div>
      </div>

      <div className="space-y-2">
        {[
          {
            id: "deep" as const,
            title: "Detailed",
            desc: "Technical details and steps to check a fix.",
          },
          {
            id: "executive" as const,
            title: "Business summary",
            desc: "Business impact and key priorities.",
          },
          {
            id: "concise" as const,
            title: "Quick answers",
            desc: "Short, practical next steps.",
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
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-primary text-on-primary">
                    Default
                  </span>
                )}
              </div>
              <p className="text-xs text-muted-foreground mt-1">{modeOpt.desc}</p>
            </button>
          );
        })}
      </div>

      <Link
        href="/assistant"
        className="ds-button ds-button-secondary w-full"
      >
        Open AI assistant <ArrowRight aria-hidden="true" className="w-3.5 h-3.5" />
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
              <h2 className="text-base font-bold text-foreground">Connected services</h2>
              <p className="text-xs text-muted-foreground">
                Demo connections only. These controls update the list until the server restarts.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-muted text-foreground">
              {connectedCount} / {integrations.length} Active
            </span>
            <button
              type="button"
              onClick={handleSyncAllIntegrations}
              disabled={busy || connectedCount === 0}
              className="ds-button ds-button-secondary"
            >
              <RefreshCw aria-hidden="true" className={`w-3.5 h-3.5 text-primary ${syncingAll ? "animate-spin" : ""}`} />
              {syncingAll ? "Syncing…" : "Sync all"}
            </button>
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="relative flex-1 max-w-sm">
            <Search aria-hidden="true" className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              aria-label="Search connectors"
              value={integrationSearch}
              onChange={(e) => setIntegrationSearch(e.target.value)}
              placeholder="Search by service, region or account"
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

          <div className="inline-flex items-center gap-1 bg-muted p-1 rounded-lg border border-border flex-wrap text-xs font-semibold self-start sm:self-auto">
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
            No services match these filters.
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
                className="p-4 sm:px-5 flex flex-col xl:flex-row xl:items-center justify-between gap-3 hover:bg-background transition-colors"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl border font-mono text-xs font-bold flex items-center justify-center shrink-0 ${badge.badgeClass}`}
                  >
                    {badge.code}
                  </div>
                  <div className="space-y-1 min-w-0 wrap-anywhere">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-semibold text-foreground">{int.name}</h3>
                      {int.category && (
                        <span className="text-xs font-semibold uppercase tracking-wide px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border">
                          {int.category}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5 text-xs text-muted-foreground flex-wrap">
                      {int.account && (
                        <span className="max-w-full break-all rounded bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground">
                          {int.account}
                        </span>
                      )}
                      {int.region && <span>Region: {int.region}</span>}
                      <span>• Last sync: {int.last_sync}</span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 xl:self-center">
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
                      disabled={busy}
                      aria-label={`Sync ${int.name}`}
                      title="Update sync time"
                      className="ds-button ds-button-quiet min-h-8 min-w-8 p-1.5"
                    >
                      <RefreshCw aria-hidden="true" className={`w-3.5 h-3.5 ${isSyncing ? "animate-spin text-primary" : ""}`} />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleIntegrationAction(int.name, "toggle")}
                    disabled={busy}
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
            <h2 className="text-base font-bold text-foreground">Developer tools</h2>
            <p className="text-xs text-muted-foreground">
              Test the GitHub webhook or preview token permissions.
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-primary/5 text-primary border border-primary/20 shrink-0">
          {apiTokens.length} examples
        </span>
      </div>

      <div className="space-y-6 p-4 sm:p-5">
        <div className="p-4 rounded-xl bg-background border border-border space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
              <Webhook aria-hidden="true" className="w-4 h-4 text-primary" />
              GitHub push webhook
            </span>
            <button
              type="button"
              onClick={handleTriggerWebhookTest}
              disabled={testingWebhook}
              className="ds-button ds-button-secondary"
            >
              <Zap aria-hidden="true" className={`w-3.5 h-3.5 text-primary ${testingWebhook ? "animate-spin" : ""}`} />
              {testingWebhook ? "Dispatching..." : "Send test event"}
            </button>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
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
              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-medium ${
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
              <span className="min-w-0 text-xs font-bold text-success-foreground wrap-anywhere">
                <CheckCircle2 aria-hidden="true" className="w-4 h-4 text-success-foreground" />
                Example token for {latestCreatedToken.label}
              </span>
              <button
                type="button"
                onClick={() => setLatestCreatedToken(null)}
                className="text-xs font-semibold text-success-foreground hover:underline"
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
                {copiedId === "latest-secret-token" ? "Copied" : "Copy example"}
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleGenerateToken} className="space-y-3">
          <p className="rounded-lg bg-muted p-3 text-sm leading-6">These example tokens are saved only in this browser. They don’t grant API access.</p>
          <label htmlFor="new-token-description" className="block text-xs font-semibold text-foreground">Example token name</label>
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
              Create example
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-muted-foreground mr-1">Permissions</span>
            {ALL_TOKEN_SCOPES.map((scope) => {
              const selected = selectedScopes.includes(scope);
              return (
                <button
                  key={scope}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => toggleScope(scope)}
                  className={`inline-flex items-center gap-1 text-xs font-mono min-h-7 px-2 rounded-md border transition-colors ${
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
          <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Saved examples</h3>
          <div className="divide-y divide-border border border-border rounded-xl overflow-hidden">
            {apiTokens.length === 0 ? (
              <div className="p-6 text-center text-xs text-muted-foreground bg-card">
                No examples saved on this device.
              </div>
            ) : (
              apiTokens.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 bg-card hover:bg-background flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                >
                  <div className="space-y-1 min-w-0 wrap-anywhere">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="wrap-anywhere text-xs font-bold text-foreground">{item.label}</span>
                      {item.scopes.map((scope) => (
                        <span
                          key={scope}
                          className="text-xs font-mono px-1.5 py-0.5 rounded bg-primary/5 text-primary border border-primary/20"
                        >
                          {scope}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-3 text-xs text-muted-foreground flex-wrap">
                      <code className="max-w-full break-all rounded bg-muted px-1.5 py-0.5 font-mono text-foreground">
                        {item.prefix}
                      </code>
                      <span>Created: {item.created}</span>
                      <span>• Last used: {item.lastUsed}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-end xl:self-center shrink-0">
                    <button
                      type="button"
                      onClick={() => copyText(item.prefix, item.id)}
                      className="ds-button ds-button-quiet"
                      aria-label={`Copy masked preview of ${item.label}`}
                    >
                      {copiedId === item.id ? (
                        <>
                          <Check aria-hidden="true" className="w-3 h-3 text-success-foreground" />
                          <span className="text-success-foreground">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy aria-hidden="true" className="w-3 h-3" />
                          <span>Copy preview</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRevokeToken(item.id, item.label)}
                      className="ds-button ds-button-danger min-h-8 min-w-8 p-1.5"
                      aria-label={`Remove ${item.label}`}
                      title="Remove example"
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
            <h2 className="text-base font-bold text-foreground">Webhook examples</h2>
            <p className="text-xs text-muted-foreground">For the command line or GitHub Actions</p>
          </div>
        </div>
      </div>

      <div className="inline-flex items-center gap-1 bg-muted p-1 rounded-lg border border-border text-xs font-semibold">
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

  return (
    <div className="mx-auto min-w-0 max-w-7xl space-y-6 pb-8">
      <header className="flex items-start justify-between gap-4 sm:items-center">
        <div>
          <h1 className="ds-page-heading">Settings</h1>
          <p className="mt-2 text-sm text-muted-foreground">Manage your account, alerts and connected services.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!unsaved || window.confirm("Discard unsaved changes and reload settings?")) void loadSettings();
          }}
          disabled={busy}
          aria-label="Refresh settings"
          className="ds-button ds-button-quiet shrink-0 max-sm:px-3"
        >
          <RefreshCw aria-hidden="true" className={`size-4 ${loading ? "animate-spin" : ""}`} />
          <span className="hidden sm:inline">{loading ? "Refreshing…" : "Refresh"}</span>
        </button>
      </header>
      <nav aria-label="Settings sections" className="grid grid-cols-2 gap-x-2 border-b border-border sm:flex sm:gap-6">
        {settingsSections.map(({ id, label, href, icon: Icon }) => (
          <Link key={id} href={href} scroll={false}
            aria-current={activeTab === id ? "page" : undefined}
            className={`flex min-h-12 items-center gap-2 border-b-2 text-sm font-semibold transition-colors ${
              activeTab === id ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:border-border hover:text-foreground"
            }`}>
            <Icon aria-hidden="true" className="size-[18px] shrink-0" />
            {label}
            {id === "general" && unsaved && <span className="size-2 rounded-full bg-warning" title="Unsaved changes" />}
          </Link>
        ))}
      </nav>
      {loadError && <p role="alert" className="text-sm text-critical-foreground">Couldn’t refresh settings. Your previous settings are still displayed.</p>}
      <fieldset className="min-w-0" disabled={loading}>
        {activeTab === "general" && (
          <AccountSettings
            user={userProfile}
            name={editName}
            setName={setEditName}
            saveProfile={handleSaveProfile}
            savingProfile={savingProfile}
            policies={prefs}
            setPolicies={setPrefs}
            savedPolicies={settings.policies}
            savingPolicies={savingPrefs}
            savePolicies={handleSavePreferences}
          />
        )}
        {activeTab === "ai" && (
          <div className="grid items-start gap-6 xl:grid-cols-3">
            <div className="min-w-0 space-y-6 xl:col-span-2">
              {aiCopilotCard}
              {mlEngine && (
                <Link href="/threats" className="ds-panel flex flex-wrap items-center gap-3 p-5 transition-colors hover:border-primary">
                  <Cpu className="size-5 text-primary" aria-hidden="true" />
                  <span className="flex-1 text-sm font-semibold">Detection model · {mlEngine.name}{mlEngine.tree_count ? ` · ${mlEngine.tree_count} trees` : ""}</span>
                  <span className="flex items-center gap-1 text-sm font-bold text-primary">View details <ArrowRight className="size-4" aria-hidden="true" /></span>
                </Link>
              )}
            </div>
            {aiPreferencesSideCard}
          </div>
        )}
        {activeTab === "integrations" && integrationsCard}
        {activeTab === "api" && (
          <div className="grid items-start gap-6 xl:grid-cols-3">
            <div className="min-w-0 xl:col-span-2">{apiWebhooksCard}</div>
            {webhookSnippetsCard}
          </div>
        )}
      </fieldset>

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed inset-x-4 bottom-4 z-50 sm:inset-x-auto sm:right-5 sm:bottom-5 sm:max-w-md flex items-center justify-between gap-3 px-4 py-3 rounded-xl border bg-card text-sm font-semibold shadow-sm animate-slide-in-right ${
            toast.type === "success"
              ? "border-success/25 text-success-foreground"
              : toast.type === "error"
              ? "border-destructive/25 text-critical-foreground"
              : "border-primary/20 text-info-foreground"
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
