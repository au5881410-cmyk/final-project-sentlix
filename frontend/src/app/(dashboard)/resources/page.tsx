"use client";

import { API_URL, apiFetch as fetch } from "@/lib/api";
import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, Cloud, RefreshCw, Search, Server, X } from "lucide-react";
import { HoverCard, HoverTileOverlay, handleSpotlightMove } from "@/components/ui/HoverCard";

interface Resource {
  id: string;
  provider: string;
  type: string;
  compliance: string;
  risk: string;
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
    <div className="max-w-7xl mx-auto space-y-5 pb-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-lg bg-cyan-50 border border-cyan-200 flex items-center justify-center text-cyan-700 shrink-0">
            <Server className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold text-foreground tracking-tight">Cloud Resources</h1>
            <p className="text-xs text-muted mt-0.5">
              Multi-cloud asset inventory, compliance posture, and risk classification
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 self-start sm:self-auto px-3 py-1.5 rounded-md border border-border bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors shadow-xs disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-primary" : ""}`} aria-hidden="true" />
          <span>Refresh inventory</span>
        </button>
      </div>

      <section
        aria-label="Cloud inventory metrics"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-border rounded-lg border border-border bg-white shadow-xs hover:shadow-md transition-shadow duration-300 overflow-hidden"
      >
        {[
          { label: "Resources Scanned", value: resources.length, sub: "Tracked cloud assets", accent: "blue" as const, tone: "text-foreground" },
          { label: "Compliant", value: compliantCount, sub: "Passing baseline policy", accent: "emerald" as const, tone: "text-emerald-700" },
          { label: "Non-Compliant", value: nonCompliantCount, sub: "Policy drift detected", accent: "amber" as const, tone: "text-amber-700" },
          { label: "High Risk", value: highRiskCount, sub: "Elevated exposure assets", accent: "rose" as const, tone: highRiskCount > 0 ? "text-red-700" : "text-foreground" },
        ].map((tile) => (
          <div
            key={tile.label}
            onMouseMove={handleSpotlightMove}
            className="relative overflow-hidden group p-4"
          >
            <HoverTileOverlay accent={tile.accent} />
            <div className="relative z-10 flex flex-col gap-1.5">
              <span className="text-xs font-medium text-muted">{tile.label}</span>
              <span className={`text-2xl font-semibold font-mono tabular-nums ${tile.tone}`}>
                {loading ? "—" : tile.value}
              </span>
              <span className="text-[11px] text-muted">{tile.sub}</span>
            </div>
          </div>
        ))}
      </section>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            {error}
          </span>
          <button type="button" onClick={handleRefresh} className="font-semibold underline">
            Retry
          </button>
        </div>
      )}

      <HoverCard accent="cyan">
        <div className="px-5 py-3.5 border-b border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/60">
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-foreground">Asset Inventory</h2>
            <span className="text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded bg-slate-100 border border-border text-slate-700 tabular-nums">
              {filteredResources.length} / {resources.length}
            </span>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search cloud resources"
                placeholder="Filter ID, provider, type..."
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

            <select
              aria-label="Filter by compliance status"
              value={complianceFilter}
              onChange={(e) => setComplianceFilter(e.target.value)}
              className="text-xs bg-white border border-border rounded-md px-2.5 py-1.5 text-slate-700 focus:outline-none focus:border-primary"
            >
              <option value="ALL">All compliance</option>
              <option value="Compliant">Compliant</option>
              <option value="Non-Compliant">Non-Compliant</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-xs sm:text-sm text-left">
            <thead className="text-[11px] text-muted uppercase tracking-wider bg-slate-50/80 border-b border-border">
              <tr>
                <th scope="col" className="px-5 py-3 font-semibold whitespace-nowrap">Resource ID</th>
                <th scope="col" className="px-5 py-3 font-semibold whitespace-nowrap">Provider</th>
                <th scope="col" className="px-5 py-3 font-semibold whitespace-nowrap">Type</th>
                <th scope="col" className="px-5 py-3 font-semibold whitespace-nowrap">Compliance</th>
                <th scope="col" className="px-5 py-3 font-semibold whitespace-nowrap">Risk Level</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border bg-white">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-xs text-muted">
                    Loading cloud asset inventory...
                  </td>
                </tr>
              ) : filteredResources.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-5 py-10 text-center text-xs text-muted">
                    {resources.length === 0
                      ? "No cloud resources discovered yet."
                      : "No resources match your active filters."}
                  </td>
                </tr>
              ) : (
                filteredResources.map((res) => (
                  <tr key={res.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-5 py-3.5 font-mono text-xs font-medium text-foreground whitespace-nowrap">
                      {res.id}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700">
                        <Cloud className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                        {res.provider}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-700 whitespace-nowrap">{res.type}</td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      {res.compliance === "Compliant" ? (
                        <span className="inline-flex items-center gap-1 text-emerald-700 text-[11px] font-semibold bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          Compliant
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-red-700 text-[11px] font-semibold bg-red-50 px-2.5 py-0.5 rounded-full border border-red-200">
                          <AlertCircle className="w-3 h-3" aria-hidden="true" />
                          Non-Compliant
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                          res.risk === "High"
                            ? "bg-red-50 text-red-700 border-red-200"
                            : res.risk === "Medium"
                            ? "bg-amber-50 text-amber-800 border-amber-200"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        }`}
                      >
                        {res.risk}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </HoverCard>
    </div>
  );
}
