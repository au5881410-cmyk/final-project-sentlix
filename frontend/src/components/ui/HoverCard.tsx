import type { ReactNode } from "react";

export type HoverAccent = "blue" | "emerald" | "indigo" | "amber" | "rose" | "violet" | "cyan";

const accentClasses: Record<HoverAccent, string> = {
  blue: "bg-primary",
  emerald: "bg-success",
  indigo: "bg-primary",
  amber: "bg-warning",
  rose: "bg-destructive",
  violet: "bg-primary",
  cyan: "bg-info",
};

export function HoverCard({
  accent = "blue",
  as = "section",
  className = "",
  ariaLabel,
  ariaLabelledBy,
  children,
}: {
  accent?: HoverAccent;
  as?: "div" | "section" | "aside";
  className?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  children: ReactNode;
}) {
  const Tag = as;

  return (
    <Tag
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      className={`ds-panel ds-scroll-reveal group relative isolate transition-colors focus-within:border-primary/40 ${className}`}
    >
      <HoverTileOverlay accent={accent} />
      <div className="flex h-full min-w-0 flex-1 flex-col">{children}</div>
    </Tag>
  );
}

export function HoverTileOverlay({ accent = "blue" }: { accent?: HoverAccent }) {
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute top-0 left-4 h-0.5 w-8 rounded-b opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 ${accentClasses[accent]}`}
    />
  );
}
