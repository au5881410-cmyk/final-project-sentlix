import { cn } from "@/lib/utils";

interface RiskScoreCardProps {
  score: number;
}

export function RiskScoreCard({ score }: RiskScoreCardProps) {
  let colorClass = "text-success-foreground";
  let statusLabel = "Low Risk";
  let pillClass = "bg-success/10 text-success-foreground border-success/25";

  if (score >= 80) {
    colorClass = "text-critical-foreground";
    statusLabel = "Critical Risk";
    pillClass = "bg-destructive/10 text-critical-foreground border-destructive/25";
  } else if (score >= 60) {
    colorClass = "text-warning-foreground";
    statusLabel = "Elevated Risk";
    pillClass = "bg-warning/10 text-warning-foreground border-warning/25";
  } else if (score >= 30) {
    colorClass = "text-primary";
    statusLabel = "Moderate Risk";
    pillClass = "bg-primary/5 text-primary border-primary/25";
  }

  return (
    <div className="ds-panel flex h-full flex-col items-center justify-center gap-2 p-panel">
      <div className="text-xs font-bold text-muted-foreground">Overall Risk Score</div>
      <div className={cn("text-5xl font-bold font-mono tabular-nums tracking-tight", colorClass)}>
        {score}
        <span className="text-xl font-medium text-muted-foreground">/100</span>
      </div>
      <span className={cn("px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap", pillClass)}>
        {statusLabel}
      </span>
    </div>
  );
}
