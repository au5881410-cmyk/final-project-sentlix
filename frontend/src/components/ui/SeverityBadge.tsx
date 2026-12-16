import { cn } from "@/lib/utils";

type Severity = "CRITICAL" | "HIGH" | "MEDIUM" | "LOW";

interface SeverityBadgeProps {
  severity: Severity;
}

export function SeverityBadge({ severity }: SeverityBadgeProps) {
  const styles: Record<Severity, { pill: string; dot: string }> = {
    CRITICAL: { pill: "bg-red-50 text-red-700 border-red-200", dot: "bg-red-600" },
    HIGH: { pill: "bg-amber-50 text-amber-800 border-amber-200", dot: "bg-amber-500" },
    MEDIUM: { pill: "bg-blue-50 text-blue-700 border-blue-200", dot: "bg-blue-600" },
    LOW: { pill: "bg-slate-100 text-slate-700 border-slate-200", dot: "bg-slate-500" },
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
