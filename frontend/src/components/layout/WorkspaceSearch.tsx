"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Search, X } from "lucide-react";
import { searchDestinations } from "./navigation";

export function WorkspaceSearch() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const results = searchDestinations(query);

  function open() {
    dialog.current?.showModal();
    input.current?.focus();
  }

  useEffect(() => {
    function onShortcut(event: KeyboardEvent) {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k" && !event.altKey) {
        if (!dialog.current?.open && document.querySelector("dialog[open]")) return;
        event.preventDefault();
        open();
      }
    }
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={open}
        aria-label="Search pages and settings"
        aria-haspopup="dialog"
        aria-keyshortcuts="Control+k Meta+k"
        className="flex size-10 items-center justify-center gap-2 rounded-lg text-sm text-muted-foreground transition-colors hover:bg-muted md:w-64 md:justify-start md:border md:border-border md:bg-background md:px-3 xl:w-72"
      >
        <Search className="size-[18px]" aria-hidden="true" />
        <span className="hidden md:inline">Search workspace</span>
        <kbd className="ml-auto hidden rounded border border-border bg-card px-1.5 py-0.5 text-[11px] md:inline">Ctrl K</kbd>
      </button>
      <dialog
        ref={dialog}
        aria-label="Search workspace"
        className="ds-modal w-[min(36rem,92vw)] p-0"
        onClose={() => setQuery("")}
        onClick={event => {
          if (event.target === event.currentTarget) dialog.current?.close();
        }}
        onKeyDown={event => {
          const links = Array.from(event.currentTarget.querySelectorAll("a"));
          if (event.key === "Enter" && event.target === input.current) {
            event.preventDefault();
            links[0]?.click();
          }
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          event.preventDefault();
          const index = links.findIndex(link => link === event.target);
          const next = event.key === "ArrowDown" ? index + 1 : index < 0 ? links.length - 1 : index - 1;
          (links[next] ?? input.current)?.focus();
        }}
      >
        <div className="flex items-center gap-3 border-b border-border px-4">
          <Search aria-hidden="true" className="size-5 text-muted-foreground" />
          <input
            ref={input}
            type="search"
            value={query}
            onChange={event => setQuery(event.target.value)}
            className="h-16 min-w-0 flex-1 focus-visible:outline-offset-[-2px]"
            aria-label="Search pages and settings"
            placeholder="Find a page or setting…"
          />
          <button type="button" aria-label="Close search" onClick={() => dialog.current?.close()} className="grid size-10 place-items-center rounded-lg hover:bg-muted">
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        <div className="max-h-[55dvh] overflow-y-auto p-3 text-sm">
          <p role="status" className="px-3 py-2 text-xs font-semibold text-muted-foreground">
            {!query.trim() ? "Pages and settings" : results.length ? `${results.length} matching destinations` : "No matches. Try “alerts” or “profile”."}
          </p>
          {results.map(({ href, label, group, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              onClick={() => dialog.current?.close()}
              className="flex min-h-12 items-center gap-3 rounded-lg px-3 font-semibold transition-colors hover:bg-muted focus-visible:bg-muted"
            >
              <Icon className="size-[18px] text-primary" aria-hidden="true" />
              {label}
              <span className="ml-auto text-xs font-medium text-muted-foreground">{group}</span>
              <ArrowUpRight className="size-4 text-muted-foreground" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </dialog>
    </>
  );
}
