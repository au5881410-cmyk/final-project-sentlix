"use client";

import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { Sidebar } from "./Sidebar";
import { Topbar } from "./Topbar";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [compact, setCompact] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const drawer = useRef<HTMLDialogElement>(null);
  const menuToggle = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) drawer.current?.close();
    };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, []);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-on-primary"
      >
        Skip to main content
      </a>

      <div className={`hidden shrink-0 lg:block ${compact ? "w-[4.5rem]" : "w-60"}`}>
        <Sidebar compact={compact} />
      </div>

      <dialog
        id="navigation-drawer"
        ref={drawer}
        aria-label="Navigation menu"
        onClose={() => {
          setMenuOpen(false);
          menuToggle.current?.focus({ preventScroll: true });
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget) drawer.current?.close();
        }}
        className="ds-modal fixed inset-y-0 left-0 m-0 h-dvh max-h-none w-72 max-w-[calc(100%-3rem)] overflow-hidden rounded-none border-0 p-0 lg:hidden"
      >
        <Sidebar onNavigate={() => drawer.current?.close()}>
          <button
            type="button"
            aria-label="Close navigation menu"
            className="ml-auto grid size-11 shrink-0 place-items-center rounded-lg text-on-primary transition-colors hover:bg-on-primary/10"
            onClick={() => drawer.current?.close()}
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </Sidebar>
      </dialog>

      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <div className="flex items-center border-b border-border bg-card">
          <button
            ref={menuToggle}
            type="button"
            aria-label="Open navigation menu"
            aria-expanded={menuOpen}
            aria-controls="navigation-drawer"
            className="ml-2 grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:hidden"
            onClick={() => {
              drawer.current?.showModal();
              setMenuOpen(true);
            }}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <Topbar compact={compact} onToggleSidebar={() => setCompact(!compact)} />
          </div>
        </div>
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 overflow-y-auto scroll-py-panel bg-background p-4 scrollbar-thin scrollbar-thumb-muted-foreground/30 scrollbar-track-transparent focus:outline-none sm:p-6 xl:px-8"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
