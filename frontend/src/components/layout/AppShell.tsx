"use client";

import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [menuOpen]);

  return (
    <div className="flex h-screen w-full bg-background overflow-hidden">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-3.5 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-md"
      >
        Skip to main content
      </a>

      <div className="hidden md:block shrink-0">
        <Sidebar />
      </div>

      {menuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          className="fixed inset-0 z-50 flex md:hidden"
        >
          <button
            type="button"
            aria-label="Close navigation backdrop"
            className="absolute inset-0 bg-slate-950/55 backdrop-blur-[1px]"
            onClick={() => setMenuOpen(false)}
          />
          <div className="relative h-full shadow-xl">
            <Sidebar onNavigate={() => setMenuOpen(false)} />
          </div>
          <button
            type="button"
            aria-label="Close navigation menu"
            className="relative m-3 self-start rounded-md border border-border bg-white p-2 text-slate-800 shadow-sm hover:bg-slate-50 transition-colors"
            onClick={() => setMenuOpen(false)}
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <div className="flex items-center border-b border-border bg-surface">
          <button
            type="button"
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            className="ml-3 rounded-md p-2 text-foreground hover:bg-slate-100 transition-colors md:hidden"
            onClick={() => setMenuOpen(true)}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <Topbar />
          </div>
        </div>
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 overflow-y-auto scroll-pt-16 p-4 sm:p-6 bg-background focus:outline-none animate-fade-in"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
