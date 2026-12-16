"use client";

import { API_URL, apiFetch as fetch } from "@/lib/api";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Cloud, RefreshCw, Search, Server, X } from "lucide-react";
import { HoverCard } from "@/components/ui/HoverCard";
import { SeverityBadge } from "@/components/ui/SeverityBadge";

interface Resource {
  id: string;
  provider: string;
  type: string;
  compliance: string;
  risk: string;
}

function resourceSeverity(risk: string) {
  const value = risk?.toUpperCase();
  return value === "CRITICAL" || value === "HIGH" || value === "MEDIUM" || value === "LOW" ? value : null;
}

export default function ResourcesPage() {
  const [resources, setResources] = useState<Resource[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [complianceFilter, setComplianceFilter] = useState("ALL");

  const fetchResources = useCallback(() => {
    fetch(`${API_URL}/api/resources`)
      .then((res) => {
        if (!res.ok) throw new Error("Unable to load cloud resources");
        return res.json();
      })
      .then((data) => {
        setResources(Array.isArray(data.resources) ? data.resources : []);
        setError("");
      })
      .catch(() => setError("Could not load cloud resources. Check the backend connection."))
      .finally(() => setLoading(false));
  }, []);

  const handleRefresh = () => {
    setLoading(true);
    setError("");
    fetchResources();
  };

  useEffect(() => {
    fetchResources();
  }, [fetchResources]);

  const compliantCount = useMemo(
    () => resources.filter((r) => r.compliance === "Compliant").length,
    [resources]
  );
  const nonCompliantCount = resources.length - compliantCount;
  const highRiskCount = useMemo(
    () => resources.filter((r) => (r.risk || "").toLowerCase() === "high" || (r.risk || "").toLowerCase() === "critical").length,
    [resources]
  );

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return resources.filter((res) => {
      const matchesCompliance =
        complianceFilter === "ALL" ||
        (complianceFilter === "Compliant" ? res.compliance === "Compliant" : res.compliance !== "Compliant");
      const matchesQuery =
        !q ||
        [res.id, res.provider, res.type, res.compliance, res.risk].some((v) => (v || "").toLowerCase().includes(q));
      return matchesCompliance && matchesQuery;
    });
  }, [resources, searchQuery, complianceFilter]);

  return (
    <div className="max-w-7xl mx-auto space-y-panel pb-12">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
            <Server className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="ds-page-heading">Cloud Resources</h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Review cloud assets, compliance, and risk.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          className="ds-button ds-button-secondary shrink-0 self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-primary" : ""}`} aria-hidden="true" />
          <span>Refresh inventory</span>
        </button>
      </header>

      <div role="group" aria-label="Filter assets" className="ds-panel p-control sm:p-panel">
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:flex-nowrap">
          <div className="relative w-full min-w-0 sm:w-64">
            <Search
              className="pointer-events-none w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search cloud resources"
              placeholder="Filter ID, provider, type..."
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
            aria-label="Filter by compliance status"
            value={complianceFilter}
            onChange={(e) => setComplianceFilter(e.target.value)}
            className="ds-input max-w-full"
          >
            <option value="ALL">All compliance</option>
            <option value="Compliant">Compliant</option>
            <option value="Non-Compliant">Non-Compliant</option>
          </select>
        </div>
      </div>

      <dl aria-label="Cloud inventory metrics" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: "Resources scanned", value: resources.length, tone: "text-foreground" },
          { label: "Compliant", value: compliantCount, tone: "text-success-foreground" },
          { label: "Non-compliant", value: nonCompliantCount, tone: "text-warning-foreground" },
          { label: "High or critical risk", value: highRiskCount, tone: highRiskCount > 0 ? "text-critical-foreground" : "text-foreground" },
        ].map((tile) => (
          <div key={tile.label} className="ds-panel min-w-0 space-y-1 p-control sm:p-panel">
            <dt className="text-xs font-semibold text-muted-foreground">{tile.label}</dt>
            <dd className={`font-mono text-2xl font-semibold tabular-nums ${tile.tone}`}>
              {loading ? "—" : tile.value}
            </dd>
          </div>
        ))}
      </dl>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-destructive/25 bg-destructive/5 px-4 py-3 text-xs text-critical-foreground"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button type="button" onClick={handleRefresh} className="ds-button ds-button-quiet">
            Retry
          </button>
        </div>
      )}

      <HoverCard ariaLabelledBy="asset-inventory-heading">
        <div className="border-b border-border p-control sm:p-panel">
          <div className="flex items-center gap-2">
            <h2 id="asset-inventory-heading" className="text-sm font-semibold text-foreground">Asset Inventory</h2>
            <span role="status" className="rounded border border-border bg-muted px-2 py-0.5 font-mono text-xs text-muted-foreground tabular-nums">
              {filteredResources.length} of {resources.length}
            </span>
          </div>

        </div>

        <div className="overflow-x-auto focus-visible:-outline-offset-2" tabIndex={0} role="region" aria-labelledby="asset-inventory-heading">
          <table className="w-full min-w-[36rem] text-left text-xs">
            <thead className="border-b border-border bg-muted text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-panel py-2.5 font-semibold whitespace-nowrap">Resource ID</th>
                <th scope="col" className="px-panel py-2.5 font-semibold whitespace-nowrap">Provider</th>
                <th scope="col" className="px-panel py-2.5 font-semibold whitespace-nowrap">Type</th>
                <th scope="col" className="px-panel py-2.5 font-semibold whitespace-nowrap">Compliance</th>
                <th scope="col" className="px-panel py-2.5 font-semibold whitespace-nowrap">Risk Level</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-card">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-xs text-muted-foreground">
                    Loading cloud asset inventory...
                  </td>
                </tr>
              ) : filteredResources.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-xs text-muted-foreground">
                    {resources.length === 0
                      ? "No cloud resources discovered yet."
                      : "No resources match your active filters."}
                  </td>
                </tr>
              ) : (
                filteredResources.map((res) => {
                  const severity = resourceSeverity(res.risk);
                  return (
                    <tr key={res.id} className="hover:bg-background transition-colors">
                      <td className="px-panel py-2.5 font-mono text-xs font-medium text-foreground whitespace-nowrap">
                        {res.id}
                      </td>
                      <td className="px-panel py-2.5 whitespace-nowrap">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-foreground">
                          <Cloud className="w-3.5 h-3.5 text-muted-foreground shrink-0" aria-hidden="true" />
                          {res.provider}
                        </span>
                      </td>
                      <td className="px-panel py-2.5 text-xs text-foreground whitespace-nowrap">{res.type}</td>
                      <td className="px-panel py-2.5 whitespace-nowrap">
                        {res.compliance === "Compliant" ? (
                          <span className="inline-flex items-center gap-1 text-success-foreground text-[11px] font-semibold bg-success/5 px-2.5 py-0.5 rounded-full border border-success/25">
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            Compliant
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-critical-foreground text-[11px] font-semibold bg-destructive/5 px-2.5 py-0.5 rounded-full border border-destructive/25">
                            <AlertCircle className="w-3 h-3" aria-hidden="true" />
                            Non-Compliant
                          </span>
                        )}
                      </td>
                      <td className="px-panel py-2.5 whitespace-nowrap">
                        {severity ? (
                          <SeverityBadge severity={severity} />
                        ) : (
                          <span className="text-xs text-muted-foreground">{res.risk || "Unknown"}</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </HoverCard>
    </div>
  );
}
