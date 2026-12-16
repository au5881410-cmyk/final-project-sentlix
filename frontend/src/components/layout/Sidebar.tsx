"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  BarChart2,
  Bell,
  Cloud,
  FileText,
  Server,
  Settings,
  Shield,
  ShieldAlert,
  Terminal,
} from "lucide-react";
import { getCachedData, prefetchEndpoint } from "@/lib/api";

const navigation = [
  {
    label: "Overview",
    items: [{ href: "/overview", icon: Activity, label: "Security Overview", endpoint: "/api/overview" }],
  },
  {
    label: "Security Audit",
    items: [{ href: "/devsecops", icon: Shield, label: "DevSecOps AI Audit" }],
  },
  {
    label: "Threat & Operations",
    items: [
      { href: "/threats", icon: ShieldAlert, label: "Threat Detection", endpoint: "/api/threats" },
      { href: "/alerts", icon: Bell, label: "Alert Center", endpoint: "/api/alerts" },
      { href: "/analytics", icon: BarChart2, label: "Analytics", endpoint: "/api/analytics" },
      { href: "/monitoring", icon: Activity, label: "System Health" },
    ],
  },
  {
    label: "Cloud Security",
    items: [
      { href: "/cspm", icon: Cloud, label: "Cloud Posture" },
      { href: "/resources", icon: Server, label: "Cloud Resources" },
    ],
  },
  {
    label: "Intelligence",
    items: [
      { href: "/assistant", icon: Terminal, label: "AI Assistant" },
      { href: "/reports", icon: FileText, label: "Reports", endpoint: "/api/reports" },
    ],
  },
  {
    label: "Administration",
    items: [
      { href: "/audit-logs", icon: FileText, label: "Audit Logs", endpoint: "/api/audit-logs" },
      { href: "/settings", icon: Settings, label: "Settings", endpoint: "/api/settings" },
    ],
  },
];

export function Sidebar({ onNavigate, children }: { onNavigate?: () => void; children?: ReactNode }) {
  const pathname = usePathname();

  return (
    <aside className="flex h-full w-full flex-col border-r border-border bg-card text-card-foreground">
      <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-border px-panel">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-primary">
          <Shield className="size-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <span className="block text-sm font-extrabold leading-tight">SentinelX</span>
          <span className="block text-xs leading-tight text-muted-foreground">Security Console</span>
        </div>
        {children}
      </div>

      <nav aria-label="Main navigation" className="flex-1 space-y-panel overflow-y-auto px-control py-panel">
        {navigation.map((section) => (
          <div key={section.label}>
            <div className="mb-1 px-2 text-xs font-bold text-muted-foreground">{section.label}</div>
            <ul className="space-y-0.5">
              {section.items.map(({ href, icon: Icon, label, endpoint }) => {
                const active = pathname === href || pathname.startsWith(href + "/");
                const prefetch = () => {
                  if (endpoint && !getCachedData(endpoint)) void prefetchEndpoint(endpoint);
                };

                return (
                  <li key={href}>
                    <Link
                      href={href}
                      onMouseEnter={prefetch}
                      onFocus={prefetch}
                      onClick={onNavigate}
                      aria-current={active ? "page" : undefined}
                      className={`relative flex min-h-9 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm leading-tight transition-colors ${
                        active
                          ? "bg-primary/5 font-bold text-primary before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:rounded-full before:bg-primary"
                          : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                      }`}
                    >
                      <Icon className="size-4 shrink-0" aria-hidden="true" />
                      <span>{label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}
