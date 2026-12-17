"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Bell, LogOut, ChevronRight, PanelLeft } from "lucide-react";
import { API_URL, apiFetch, clearApiCache } from "@/lib/api";

import { destinations, initials } from "./navigation";
import { WorkspaceSearch } from "./WorkspaceSearch";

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
      if (typeof u.name === "string" && u.name.trim()) return u.name;
    }
  } catch {
    return "My account";
  }
  return "My account";
}

function getServerUserName() {
  return "My account";
}

export function Topbar({ compact, onToggleSidebar }: { compact: boolean; onToggleSidebar: () => void }) {
  const router = useRouter();
  const pathname = usePathname();
  const userName = useSyncExternalStore(subscribeUser, getStoredUserName, getServerUserName);
  const meta = destinations.find(({ href }) => pathname === href || pathname.startsWith(href + "/"));

  const handleLogout = async () => {
    try {
      const response = await apiFetch(`${API_URL}/api/auth/logout`, { method: "POST" });
      if (!response.ok) throw new Error("Session unavailable");
    } catch {
      window.alert("Could not reach the server to end your session. You will be signed out on this device.");
    }
    clearApiCache();
    localStorage.removeItem("sentinelx_token");
    localStorage.removeItem("sentinelx_user");
    router.replace("/login");
  };

  return (
    <header className="flex h-16 shrink-0 items-center justify-between gap-2 bg-card px-control sm:gap-3 sm:px-6 xl:px-8">
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 min-w-0 text-sm">
        <button type="button" onClick={onToggleSidebar} aria-label={compact ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!compact}
          className="-ml-2 mr-2 hidden size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted lg:grid">
          <PanelLeft className="size-[18px]" aria-hidden="true" />
        </button>
        <span className="hidden truncate font-medium text-muted-foreground sm:inline">{meta?.group}</span>
        <ChevronRight className="hidden size-3.5 shrink-0 text-muted-foreground sm:inline" aria-hidden="true" />
        <span className="truncate font-bold text-foreground">{meta?.label}</span>
      </nav>

      <div className="flex shrink-0 items-center gap-0 sm:gap-3">
        <WorkspaceSearch />
        <Link
          href="/alerts"
          aria-label="View alert center"
          title="Alert Center"
          className="grid size-9 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <Bell className="size-[18px]" aria-hidden="true" />
        </Link>

        <div className="flex items-center gap-1 border-l border-border pl-1.5 sm:gap-2 sm:pl-3">
          <Link
            href="/settings"
            aria-label={`Account settings for ${userName}`}
            className="flex min-h-9 items-center gap-2 rounded-lg px-1.5 transition-colors hover:bg-muted"
          >
            <div
              aria-hidden="true"
              className="grid size-9 shrink-0 place-items-center rounded-full bg-primary/10 text-sm font-bold text-primary"
            >
              {initials(userName)}
            </div>
            <span className="text-sm font-semibold text-foreground hidden xl:inline max-w-[140px] truncate">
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
            <LogOut className="size-[18px]" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
