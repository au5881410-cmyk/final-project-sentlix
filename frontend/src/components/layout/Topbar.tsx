"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Bell, LogOut, ChevronRight } from "lucide-react";
import { API_URL, apiFetch, clearApiCache } from "@/lib/api";

const ROUTE_META: Record<string, { section: string; title: string }> = {
  "/overview": { section: "Overview", title: "Security Overview" },
  "/devsecops": { section: "Security Audit", title: "DevSecOps AI Audit" },
  "/threats": { section: "Threat & Operations", title: "Threat Detection" },
  "/alerts": { section: "Threat & Operations", title: "Alert Center" },
  "/analytics": { section: "Threat & Operations", title: "Analytics" },
  "/monitoring": { section: "Threat & Operations", title: "System Health" },
  "/cspm": { section: "Cloud Security", title: "Cloud Posture (CSPM)" },
  "/resources": { section: "Cloud Security", title: "Cloud Resources" },
  "/assistant": { section: "Intelligence", title: "AI Assistant" },
  "/reports": { section: "Intelligence", title: "Reports" },
  "/audit-logs": { section: "Administration", title: "Audit Logs" },
  "/settings": { section: "Administration", title: "Settings" },
};

function subscribeUser(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("sentinelx-user-updated", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("sentinelx-user-updated", callback);
  };
}

function getStoredUserName() {
  try {
    const stored = localStorage.getItem("sentinelx_user");
    if (stored) {
      const u = JSON.parse(stored);
      if (u.name) return u.name as string;
    }
  } catch {
  }
  return "SecOps Analyst";
}

function getServerUserName() {
  return "SecOps Analyst";
}

function getUserInitials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SA";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Topbar() {
  const router = useRouter();
  const pathname = usePathname();
  const userName = useSyncExternalStore(subscribeUser, getStoredUserName, getServerUserName);
  const meta =
    Object.entries(ROUTE_META).find(([route]) => pathname === route || pathname.startsWith(`${route}/`))?.[1] ?? {
      section: "Workspace",
      title: "Security Console",
    };

  const handleLogout = async () => {
    try {
      await apiFetch(`${API_URL}/api/auth/logout`, { method: "POST" });
    } catch {
    }
    clearApiCache();
    localStorage.removeItem("sentinelx_token");
    localStorage.removeItem("sentinelx_user");
    router.replace("/login");
  };

  return (
    <header className="flex h-14 shrink-0 items-center justify-between gap-2 bg-card px-control sm:gap-3 sm:px-panel xl:px-section">
      <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 min-w-0 text-sm">
        <span className="hidden truncate text-xs font-medium text-muted-foreground sm:inline">{meta.section}</span>
        <ChevronRight className="hidden size-3.5 shrink-0 text-muted-foreground sm:inline" aria-hidden="true" />
        <span className="truncate font-bold text-foreground">{meta.title}</span>
      </nav>

      <div className="flex shrink-0 items-center gap-1.5 sm:gap-3">
        <Link
          href="/alerts"
          aria-label="View alert center"
          title="Alert Center"
          className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Bell className="w-4 h-4" aria-hidden="true" />
        </Link>

        <div className="flex items-center gap-1 border-l border-border pl-1.5 sm:gap-2 sm:pl-3">
          <Link
            href="/settings"
            aria-label={`Account settings for ${userName}`}
            className="flex min-h-9 items-center gap-2 rounded-lg px-1.5 transition-colors hover:bg-muted"
          >
            <div
              aria-hidden="true"
              className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/5 text-xs font-bold text-primary"
            >
              {getUserInitials(userName)}
            </div>
            <span className="text-xs font-semibold text-foreground hidden sm:inline max-w-[140px] truncate">
              {userName}
            </span>
          </Link>

          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            title="Sign out"
            className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-critical-foreground"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
