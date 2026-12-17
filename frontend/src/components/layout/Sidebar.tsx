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
      <div className={`flex h-[calc(4rem+1px)] shrink-0 items-center border-b border-on-primary/10 ${compact ? "justify-center" : "px-6"}`}>
        <Link onClick={onNavigate} href="/overview" className="inline-flex rounded-md"><Brand compact={compact} /></Link>
        {children}
      </div>
      <nav
        aria-label="Main navigation"
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain scroll-py-2 p-3 scrollbar-thin scrollbar-thumb-muted/25 scrollbar-track-transparent [@media(min-height:50rem)]:gap-5 [@media(min-height:50rem)]:py-5"
      >
        {navigation.map((section) => (
          <div key={section.label} className="shrink-0 last:mt-auto last:border-t last:border-on-primary/15 last:pt-3">
            <div className={compact || section.label === "Account" ? "sr-only" : "mb-1.5 px-3 text-[11px] leading-4 font-bold uppercase tracking-[0.14em] text-muted/65"}>
              {section.label}
            </div>
            <ul className="space-y-0.5 [@media(min-height:50rem)]:space-y-1">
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
                      className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-1.5 text-sm transition-colors focus-visible:outline-on-primary ${compact ? "justify-center lg:min-h-10" : "lg:min-h-[clamp(2.125rem,5.4dvh,2.75rem)]"} ${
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
