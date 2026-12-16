"use client";

import { API_URL, apiFetch as fetch, getCachedData, setCachedData } from "@/lib/api";
import { StatCard } from "@/components/ui/StatCard";

import { useEffect, useState } from "react";
import { Activity, Cpu, HardDrive, Network, Pause, Play, Server, Zap } from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";

interface SystemMetric {
  time: string;
  cpu_usage: number;
  memory_usage: number;
  network_rx: number;
  network_tx: number;
  api_latency: number;
}

interface SystemHealth {
  uptime: string;
  active_containers: number;
  error_rate: string;
  status: string;
}

export default function MonitoringPage() {
  const [metrics, setMetrics] = useState<SystemMetric[]>(() => getCachedData<SystemMetric[]>("/api/monitoring/metrics") ?? []);
  const [health, setHealth] = useState<SystemHealth | null>(() => getCachedData<SystemHealth>("/api/monitoring/health"));
  const [streamPaused, setStreamPaused] = useState(false);

  useEffect(() => {
    const fetchData = () => {
      if (typeof document !== "undefined" && document.hidden) return;
      fetch(`${API_URL}/api/monitoring/metrics`)
        .then((res) => res.json())
        .then((data) => {
          const formatted = data.metrics.map((m: SystemMetric) => ({
            ...m,
            timeLabel: new Date(m.time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
          }));
          setCachedData("/api/monitoring/metrics", formatted);
          setMetrics(formatted);
        })
        .catch(console.error);

      fetch(`${API_URL}/api/monitoring/health`)
        .then((res) => res.json())
        .then((data) => {
          setCachedData("/api/monitoring/health", data);
          setHealth(data);
        })
        .catch(console.error);
    };

    if (!streamPaused) {
      fetchData();
      const interval = setInterval(fetchData, 8000);
      return () => clearInterval(interval);
    }
    return undefined;
  }, [streamPaused]);

  const latest = metrics[metrics.length - 1];

  return (
    <div className="mx-auto max-w-7xl space-y-panel pb-12">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
            <Activity className="size-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="ds-page-heading">Infrastructure Monitoring</h1>
            <p className="mt-0.5 text-xs text-muted-foreground">Track system health, resource usage, network traffic, and API latency.</p>
          </div>
        </div>
        {latest && health && (
          <div className="flex flex-wrap items-center gap-2">
            <span
              role="status"
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                streamPaused
                  ? "border-warning/25 bg-warning/5 text-warning-foreground"
                  : "border-success/25 bg-success/5 text-success-foreground"
              }`}
            >
              <span aria-hidden="true" className={`size-2 rounded-full ${streamPaused ? "bg-warning" : "bg-success"}`} />
              {streamPaused ? "Stream paused" : "Live · 8s refresh"}
            </span>
            <button type="button" onClick={() => setStreamPaused((prev) => !prev)} className="ds-button ds-button-secondary">
              {streamPaused ? (
                <>
                  <Play className="size-4" aria-hidden="true" />
                  Resume stream
                </>
              ) : (
                <>
                  <Pause className="size-4" aria-hidden="true" />
                  Pause stream
                </>
              )}
            </button>
          </div>
        )}
      </header>

      {latest && health ? (
        <>
          <section aria-label="System health metrics" className="grid gap-3 min-[30rem]:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="System status"
              value={health.status}
              icon={<Server className="size-4 text-success-foreground" />}
              subtitle={`Uptime: ${health.uptime}`}
            />
            <StatCard
              title="API latency"
              value={`${latest.api_latency} ms`}
              icon={<Zap className="size-4 text-warning-foreground" />}
              subtitle="Average response time"
            />
            <StatCard
              title="Active containers"
              value={health.active_containers}
              icon={<HardDrive className="size-4 text-primary" />}
              subtitle="Docker services"
            />
            <StatCard
              title="Error rate"
              value={health.error_rate}
              icon={<Activity className="size-4 text-critical-foreground" />}
              subtitle="Last 5 minutes"
            />
          </section>

          <div className="grid gap-4 xl:grid-cols-2">
            <MetricChart
              headingId="resource-usage-heading"
              title="Resource usage"
              icon={<Cpu className="size-4" />}
              metrics={metrics}
              unit="%"
              domain={[0, 100]}
              series={[
                { key: "cpu_usage", label: "CPU", color: "var(--color-primary)" },
                { key: "memory_usage", label: "Memory", color: "var(--color-info-foreground)", dash: "5 3" },
              ]}
            />
            <MetricChart
              headingId="network-traffic-heading"
              title="Network traffic"
              icon={<Network className="size-4" />}
              metrics={metrics}
              unit=" MB/s"
              series={[
                { key: "network_rx", label: "Received", color: "var(--color-success-foreground)" },
                { key: "network_tx", label: "Transmitted", color: "var(--color-warning-foreground)", dash: "5 3" },
              ]}
            />
          </div>
        </>
      ) : (
        <div role="status" className="ds-panel flex items-center justify-center gap-2 p-8 text-sm text-muted-foreground">
          <Activity className="size-5 text-primary motion-safe:animate-pulse" aria-hidden="true" />
          Loading monitoring telemetry…
        </div>
      )}
    </div>
  );
}

interface MetricSeries {
  key: Exclude<keyof SystemMetric, "time">;
  label: string;
  color: string;
  dash?: string;
}

function MetricChart({
  headingId,
  title,
  icon,
  metrics,
  unit,
  domain,
  series,
}: {
  headingId: string;
  title: string;
  icon: React.ReactNode;
  metrics: SystemMetric[];
  unit: string;
  domain?: [number, number];
  series: MetricSeries[];
}) {
  const latest = metrics[metrics.length - 1];

  return (
    <section aria-labelledby={headingId} className="ds-panel min-w-0 p-control sm:p-panel">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <h2 id={headingId} className="flex items-center gap-2 text-sm font-semibold">
          <span className="grid size-8 place-items-center rounded-lg bg-primary/10 text-primary" aria-hidden="true">{icon}</span>
          {title}
        </h2>
        <ul className="flex flex-wrap items-center gap-2">
          {series.map(({ key, label, color }) => (
            <li key={key} className="rounded-md border border-border bg-muted px-2 py-1 text-xs font-semibold" style={{ color }}>
              {label} <span className="font-mono tabular-nums">{latest[key]}{unit}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="h-64 min-w-0 sm:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={metrics} margin={{ top: 4, right: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" vertical={false} />
            <XAxis dataKey="timeLabel" stroke="var(--color-muted-foreground)" fontSize={11} tickMargin={8} minTickGap={20} />
            <YAxis stroke="var(--color-muted-foreground)" fontSize={11} width={54} domain={domain} tickFormatter={(value) => `${value}${unit}`} />
            <Tooltip
              contentStyle={{ backgroundColor: "var(--color-card)", borderRadius: 8, border: "1px solid var(--color-border)", fontSize: 12 }}
            />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            {series.map(({ key, label, color, dash }) => (
              <Line
                key={key}
                type="monotone"
                name={label}
                dataKey={key}
                stroke={color}
                strokeDasharray={dash}
                strokeWidth={2}
                unit={unit}
                dot={false}
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    </section>
  );
}
