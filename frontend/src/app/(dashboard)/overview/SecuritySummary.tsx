import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Bell, ChevronRight, CloudCheck, ShieldAlert, TriangleAlert } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { OverviewData } from "./overview";

function MetricCards({ data }: { data: OverviewData }) {
  const { stats, alerts, cspm } = data;
  const cards = [
    {
      href: "/threats",
      label: "Total threats",
      value: stats.threats.toLocaleString(),
      detail: [stats.open_threats != null && `${stats.open_threats} open`, stats.threats_24h != null && `${stats.threats_24h} in 24h`].filter(Boolean).join(" · ") || "All recorded events",
      icon: ShieldAlert,
      tone: "bg-primary/10 text-primary",
    },
    {
      href: "/threats?severity=CRITICAL#detected-threats",
      label: "Critical threats",
      value: stats.critical.toLocaleString(),
      detail: stats.open_critical == null ? "All critical events" : `${stats.open_critical} still open`,
      icon: TriangleAlert,
      tone: stats.open_critical ? "bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground",
    },
    {
      href: "/alerts",
      label: "Active alerts",
      value: alerts?.active ?? stats.active_alerts ?? "—",
      detail: alerts?.by_severity ? `${alerts.by_severity.CRITICAL ?? 0} critical · ${alerts.by_severity.HIGH ?? 0} high` : "View alert queue",
      icon: Bell,
      tone: "bg-warning/10 text-warning-foreground",
    },
    {
      href: "/cspm",
      label: "Cloud security",
      value: stats.cloud_security_score == null ? "—" : `${stats.cloud_security_score}%`,
      detail: !cspm?.last_scan ? "No complete scan" : cspm.scan_status !== "complete"
        ? "Last complete scan" : `${cspm.open} open · ${cspm.resolved} resolved`,
      icon: CloudCheck,
      tone: "bg-primary/10 text-primary",
    },
  ];

  return (
    <section aria-label="Key security metrics" className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4">
      {cards.map(({ href, label, value, detail, icon: Icon, tone }) => (
        <Link key={label} href={href} className="ds-panel @container group flex flex-col p-3 shadow-sm transition-colors hover:border-primary/50 sm:p-4 xl:px-5">
          <div className="flex flex-wrap items-center gap-1.5 text-[13px] font-semibold text-muted-foreground @min-[10rem]:gap-2.5 @min-[10rem]:text-sm">
            <span className={`grid size-7 place-items-center rounded-lg @min-[10rem]:size-8 ${tone}`}>
              <Icon aria-hidden="true" className="size-4.5" />
            </span>
            <span className="@max-[8rem]:w-full">{label}</span>
            <ArrowUpRight aria-hidden="true" className="ml-auto hidden size-4 text-muted-foreground/75 transition-colors group-hover:text-primary @min-[11.5rem]:block" />
          </div>
          <span className="mt-2 text-2xl leading-8 font-extrabold tracking-tight tabular-nums sm:text-[1.875rem]">{value}</span>
          <span className="mt-1 text-xs leading-5 text-muted-foreground sm:text-[13px]">{detail}</span>
        </Link>
      ))}
    </section>
  );
}

function RiskGauge({ data }: { data: OverviewData }) {
  const { posture, stats } = data;
  const score = Math.max(0, Math.min(100, stats.risk_score));
  const tone = score >= 80 ? "text-destructive" : score >= 40 ? "text-warning" : score >= 20 ? "text-primary" : "text-success";
  const breakdown = posture?.breakdown;
  const categories = [
    { label: "Threats", value: breakdown?.threat_risk, href: "/threats" },
    { label: "Cloud settings", value: breakdown?.cloud_risk, href: "/cspm" },
    { label: "Security audits", value: breakdown?.audit_risk, href: "/devsecops" },
  ];
  return (
    <section className="ds-panel flex flex-col p-4 shadow-sm @min-[52rem]:px-5">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold tracking-tight">Risk score</h2>
        <Link href="/analytics" className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
          Analytics <ArrowUpRight className="size-4" aria-hidden="true" />
        </Link>
      </header>
      <div className="relative mx-auto mt-3 mb-2 w-48 max-w-full">
        <svg aria-hidden="true" viewBox="0 0 210 136" className={tone}>
          <g fill="none" strokeWidth="14" strokeLinecap="round" transform="rotate(165 105 103)">
            <circle cx="105" cy="103" r="86" pathLength="360" stroke="var(--color-muted)" strokeDasharray="210 360" />
            {score > 0 && <circle cx="105" cy="103" r="86" pathLength="360" stroke="currentColor" strokeDasharray={`${score * 2.1} 360`} />}
            <circle cx="191" cy="103" r="7" transform={`rotate(${score * 2.1} 105 103)`} stroke="currentColor" fill="var(--color-card)" strokeWidth="4" />
          </g>
        </svg>
        <div className="absolute inset-x-0 bottom-0 text-center">
          <div className="leading-none">
            <span className="text-4xl font-extrabold tracking-tight tabular-nums">{score}</span>
            <span className="text-sm font-semibold text-muted-foreground"> / 100</span>
          </div>
          {posture && <p className="mt-1 text-sm font-bold">{posture.label}</p>}
        </div>
      </div>
      <p className="mb-3 text-center text-xs text-muted-foreground">{posture ? `Grade ${posture.grade} · ` : ""}Based on open issues</p>
      {breakdown && (
        <div className="mt-auto divide-y divide-border border-t border-border">
          {categories.map(({ label, value, href }) => (
            <Link href={href} key={label} className="flex min-h-10 items-center gap-2 text-sm font-medium transition-colors hover:text-primary">
              <span className="w-28">{label}</span>
              <span aria-hidden="true" className="mx-1 h-1.5 flex-1 rounded-full bg-muted">
                <span className="block h-full max-w-full rounded-full bg-primary" style={{ width: `${((value ?? 0) / 50) * 100}%` }} />
              </span>
              <span className="min-w-14 text-right font-bold tabular-nums">{value} <span className="font-medium text-muted-foreground">/ 50</span></span>
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden="true" />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

const series = [
  { key: "critical", name: "Critical", color: "var(--color-destructive)" },
  { key: "high", name: "High", color: "var(--color-warning)" },
  { key: "medium", name: "Medium", color: "var(--color-primary)" },
  { key: "low", name: "Low", color: "var(--color-muted-foreground)" },
] as const;

function ThreatActivity({ data }: { data: OverviewData }) {
  const [days, setDays] = useState(14);
  const rows = data.timeline?.slice(-days) ?? [];
  const total = rows.reduce((sum, row) => sum + row.total, 0);
  const trend = data.trends?.threats;
  const critical = data.trends?.critical;
  return (
    <section className="ds-panel flex flex-col p-4 shadow-sm @min-[52rem]:px-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight">Threat activity</h2>
          <p className="mt-1 text-[13px] text-muted-foreground" role="status">
            {rows.length > 0 && `${total.toLocaleString()} events over ${rows.length} days`}
          </p>
        </div>
        <div role="group" aria-label="Threat activity period" className="flex gap-1 rounded-lg border border-border bg-background p-1">
          {[7, 14].map(period => (
            <button key={period} type="button" aria-pressed={period === days} onClick={() => setDays(period)}
              className={`min-h-8 rounded-md px-3 text-xs font-bold transition-colors ${period === days ? "bg-primary text-on-primary" : "text-muted-foreground hover:bg-muted"}`}>
              {period} days
            </button>
          ))}
        </div>
      </header>
      <div className="my-3.5 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-muted-foreground">
        {series.map(({ name, color }) => (
          <span className="flex items-center gap-2" key={name}><span className="size-2.5 rounded-[3px]" style={{ backgroundColor: color }} />{name}</span>
        ))}
      </div>
      {total > 0 ? (
        <div className="min-h-44 w-full flex-1">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={rows} margin={{ top: 6, right: 4, left: 0, bottom: 0 }} barCategoryGap="23%" title="Daily threat counts by severity">
              <CartesianGrid strokeDasharray="4 4" vertical={false} stroke="var(--color-border)" />
              <XAxis dataKey="label" tickMargin={10} minTickGap={14} stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis width="auto" stroke="var(--color-muted-foreground)" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
              <Tooltip cursor={{ fill: "var(--color-background)" }} contentStyle={{ borderRadius: 10, borderColor: "var(--color-border)", fontSize: 13 }} itemStyle={{ color: "var(--color-foreground)" }} />
              {[...series].reverse().map(({ key, name, color }) => (
                <Bar key={key} name={name} dataKey={key} fill={color} stackId="threats" maxBarSize={40} isAnimationActive={false} />
              ))}
            </BarChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="grid min-h-40 flex-1 place-items-center rounded-lg bg-background p-4 text-center text-sm text-muted-foreground">
          {rows.length ? "No threats recorded during this period." : "Daily activity is unavailable."}
        </p>
      )}
      {trend?.value && (
        <p className="mt-3 flex flex-wrap justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
          Last 7 days vs. previous week
          <span className="font-semibold text-foreground tabular-nums">{trend.value} total{critical?.value && ` · ${critical.value} critical`}</span>
        </p>
      )}
    </section>
  );
}

export function SecuritySummary({ data }: { data: OverviewData }) {
  return (
    <>
      <MetricCards data={data} />
      <div className="grid gap-4 @min-[44rem]:grid-cols-[minmax(19rem,2fr)_minmax(0,3fr)]">
        <RiskGauge data={data} />
        <ThreatActivity data={data} />
      </div>
    </>
  );
}

export function ActivityDetails({ data }: { data: OverviewData }) {
  const { system, pipeline, audit, ai, stats } = data;
  const latest = pipeline?.recent?.[0];
  const passRate = pipeline?.pass_rate ?? stats.pipeline_pass_rate;
  const total = data.threat_distribution.reduce((sum, entry) => sum + entry.count, 0);
  const checks = [
    { name: "CPU usage", value: system && `${system.cpu_usage}%`, href: "/monitoring" },
    { name: "Memory usage", value: system && `${system.memory_usage}%`, href: "/monitoring" },
    { name: "API response time", value: system && `${system.api_latency} ms`, href: "/monitoring" },
    { name: "Traffic in / out", value: system?.network_rx != null && system.network_tx != null ? `${system.network_rx} / ${system.network_tx} KB/s` : null, href: "/monitoring" },
    { name: "Latest audit", value: audit?.latest_report?.target ?? "No audit recorded", href: "/devsecops" },
    { name: "Open audit findings", value: stats.open_audit_findings ?? audit?.open, href: "/devsecops" },
    { name: "Pipeline checks passed", value: passRate == null ? "No runs recorded" : `${passRate}%${pipeline ? ` · ${pipeline.passed} of ${pipeline.total}` : ""}`, href: "/devsecops" },
    { name: "Latest pipeline run", value: latest && `${latest.commit_sha.slice(0,7)} · ${latest.status}`, href: "/devsecops" },
    { name: "AI assistant", value: ai && (ai.configured ? ai.provider || ai.engine : "Local summary"), href: "/assistant" },
  ];
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <section className="ds-panel p-5 sm:p-6">
        <h2 className="text-lg font-bold">Threats by type</h2>
        <p className="mt-2 text-sm text-muted-foreground">{total ? `${total.toLocaleString()} recorded threats` : "No recorded threats"}</p>
        <div className="mt-6 space-y-5">
          {data.threat_distribution.map(({ label, count }) => (
            <div key={label} className="text-sm">
              <div className="mb-2 flex items-center justify-between gap-4">
                <span className="font-semibold wrap-anywhere">{label}</span>
                <span className="font-mono tabular-nums">{count.toLocaleString()}</span>
              </div>
              <div className="h-2 rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: total ? `${100 * count / total}%` : 0 }} />
              </div>
            </div>
          ))}
        </div>
      </section>
      <section className="ds-panel p-5 sm:p-6">
        <h2 className="mb-3 text-lg font-bold">System and audit activity</h2>
        <div className="divide-y divide-border">
          {checks.map(({ name, value, href }) => (
            <Link key={name} href={href} className="flex min-h-11 items-center justify-between gap-4 py-2 text-[13px] transition-colors hover:text-primary">
              <span className="text-muted-foreground">{name}</span>
              <span className="min-w-0 text-right font-semibold wrap-anywhere tabular-nums">{value ?? "Unavailable"}</span>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
