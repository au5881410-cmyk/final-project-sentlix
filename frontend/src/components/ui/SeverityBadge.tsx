import { cn } from "@/lib/utils";

type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

interface SeverityBadgeProps {
  severity: Severity;
}

export function SeverityBadge({ severity }: SeverityBadgeProps) {
  const styles: Record<Severity, { pill: string; dot: string }> = {
    CRITICAL: { pill: "bg-destructive/10 text-critical-foreground border-destructive/25", dot: "bg-destructive" },
    HIGH: { pill: "bg-warning/10 text-warning-foreground border-warning/25", dot: "bg-warning" },
    MEDIUM: { pill: "bg-info/10 text-info-foreground border-info/25", dot: "bg-info" },
    LOW: { pill: "bg-muted text-muted-foreground border-border", dot: "bg-muted-foreground" },
  };
  const variant = styles[severity] ?? styles.LOW;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap",
        variant.pill
      )}
    >
      <span aria-hidden="true" className={cn("w-1.5 h-1.5 rounded-full shrink-0", variant.dot)} />
      <span>{severity}</span>
    </span>
  );
}
