"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { getCachedData, prefetchEndpoint } from "@/lib/api";
import {
  ShieldAlert,
  Activity,
  Bell,
  BarChart2,
  Terminal,
  FileText,
  Settings,
  Shield,
} from "lucide-react";

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <aside className="w-64 bg-sidebar text-sidebar-foreground flex flex-col h-full border-r border-border shrink-0">
      <div className="h-14 flex items-center px-4 font-bold text-base border-b border-border tracking-tight gap-2.5">
        <span className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
          <Shield className="w-4 h-4 text-primary" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <span className="block text-sm font-bold tracking-tight text-slate-900 leading-none">SENTINELX</span>
          <span className="block text-[10px] font-medium text-muted tracking-wide uppercase mt-0.5">
            Security Console
          </span>
        </div>
      </div>

      <nav aria-label="Main navigation" onClick={onNavigate} className="flex-1 overflow-y-auto py-4 px-3 space-y-5">
        <div>
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 px-3">
            Overview
          </div>
          <div className="space-y-0.5">
            <NavItem href="/overview" icon={<Activity aria-hidden="true" />} label="Security Overview" />
          </div>
        </div>

        <div>
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 px-3">
            Security Audit
          </div>
          <div className="space-y-0.5">
            <NavItem href="/devsecops" icon={<Shield className="text-cyan-600" aria-hidden="true" />} label="DevSecOps AI Audit" />
          </div>
        </div>

        <div>
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 px-3">
            Threat & Operations
          </div>
          <div className="space-y-0.5">
            <NavItem href="/threats" icon={<ShieldAlert aria-hidden="true" />} label="Threat Detection" />
            <NavItem href="/alerts" icon={<Bell aria-hidden="true" />} label="Alert Center" />
            <NavItem href="/analytics" icon={<BarChart2 aria-hidden="true" />} label="Analytics" />
            <NavItem href="/monitoring" icon={<Activity aria-hidden="true" />} label="System Health" />
          </div>
        </div>

        <div>
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 px-3">
            Intelligence
          </div>
          <div className="space-y-0.5">
            <NavItem href="/assistant" icon={<Terminal aria-hidden="true" />} label="AI Assistant" />
            <NavItem href="/reports" icon={<FileText aria-hidden="true" />} label="Reports" />
          </div>
        </div>

        <div>
          <div className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider mb-1.5 px-3">
            Administration
          </div>
          <div className="space-y-0.5">
            <NavItem href="/audit-logs" icon={<FileText aria-hidden="true" />} label="Audit Logs" />
            <NavItem href="/settings" icon={<Settings aria-hidden="true" />} label="Settings" />
          </div>
        </div>
      </nav>
    </aside>
  );
}

const ROUTE_PREFETCH_API: Record<string, string> = {
  "/overview": "/api/overview",
  "/threats": "/api/threats",
  "/alerts": "/api/alerts",
  "/analytics": "/api/analytics",
  "/reports": "/api/reports",
  "/audit-logs": "/api/audit-logs",
  "/settings": "/api/settings",
};

function NavItem({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  const pathname = usePathname();
  const active = pathname === href || pathname.startsWith(`${href}/`);
  const handlePrefetch = () => {
    const endpoint = ROUTE_PREFETCH_API[href];
    if (endpoint && !getCachedData(endpoint)) {
      void prefetchEndpoint(endpoint);
    }
  };
  return (
    <Link
      href={href}
      onMouseEnter={handlePrefetch}
      onFocus={handlePrefetch}
      aria-current={active ? "page" : undefined}
      className={`relative flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors duration-150 ${
        active
          ? "bg-primary/10 text-primary font-semibold"
          : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80"
      }`}
    >
      {active && (
        <span
          aria-hidden="true"
          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-primary"
        />
      )}
      <div className="w-4 h-4 flex items-center justify-center shrink-0 [&>svg]:w-4 [&>svg]:h-4">
        {icon}
      </div>
      <span className="truncate">{label}</span>
    </Link>
  );
}
