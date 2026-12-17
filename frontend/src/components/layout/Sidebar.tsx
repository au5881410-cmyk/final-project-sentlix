"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { getCachedData, prefetchEndpoint } from "@/lib/api";
import { Brand } from "./Brand";
import { navigation } from "./navigation";

export function Sidebar({ onNavigate, children, compact = false }: {
  onNavigate?: () => void;
  children?: ReactNode;
  compact?: boolean;
}) {
  const pathname = usePathname();

  return (
    <aside className="flex h-full w-full flex-col bg-sidebar text-on-primary">
      <div className={`flex h-16 shrink-0 items-center ${compact ? "justify-center" : "px-6"}`}>
        <Link onClick={onNavigate} href="/overview" className="inline-flex rounded-md"><Brand compact={compact} /></Link>
        {children}
      </div>
      <nav aria-label="Main navigation" className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-5 [@media(max-height:850px)]:gap-3 [@media(max-height:850px)]:py-3">
        {navigation.map((section) => (
          <div key={section.label} className="last:mt-auto last:border-t last:border-on-primary/15 last:pt-4">
            <div className={compact || section.label === "Account" ? "sr-only" : "mb-2 px-3 text-[11px] font-bold uppercase tracking-[0.14em] text-muted/65"}>
              {section.label}
            </div>
            <ul className="space-y-1 [@media(max-height:850px)]:space-y-0.5">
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
                      title={compact ? label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={`flex min-h-11 [@media(max-height:850px)]:min-h-10 [@media(max-height:760px)]:min-h-9 items-center gap-3 rounded-lg px-3 py-2 text-sm transition-colors focus-visible:outline-on-primary ${compact ? "justify-center" : ""} ${
                        active ? "bg-primary font-bold text-on-primary" : "font-medium text-muted/85 hover:bg-on-primary/10 hover:text-on-primary"
                      }`}
                    >
                      <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                      <span className={compact ? "sr-only" : undefined}>{label}</span>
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
