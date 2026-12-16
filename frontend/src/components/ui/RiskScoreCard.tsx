import { cn } from "@/lib/utils";

interface RiskScoreCardProps {
  score: number;
}

export function RiskScoreCard({ score }: RiskScoreCardProps) {
  let colorClass = "text-emerald-700";
  let statusLabel = "Low Risk";
  let pillClass = "bg-emerald-50 text-emerald-700 border-emerald-200";

  if (score >= 80) {
    colorClass = "text-red-700";
    statusLabel = "Critical Risk";
    pillClass = "bg-red-50 text-red-700 border-red-200";
  } else if (score >= 60) {
    colorClass = "text-amber-700";
    statusLabel = "Elevated Risk";
    pillClass = "bg-amber-50 text-amber-800 border-amber-200";
  } else if (score >= 30) {
    colorClass = "text-blue-700";
    statusLabel = "Moderate Risk";
    pillClass = "bg-blue-50 text-blue-700 border-blue-200";
  }

  return (
    <div className="bg-surface border border-border rounded-lg p-5 shadow-xs flex flex-col justify-center items-center h-full gap-2">
      <div className="text-xs font-semibold text-muted uppercase tracking-wider">Overall Risk Score</div>
      <div className={cn("text-5xl font-bold font-mono tabular-nums tracking-tight", colorClass)}>
        {score}
        <span className="text-xl text-slate-500 font-medium">/100</span>
      </div>
      <span className={cn("px-2.5 py-0.5 rounded-full text-[11px] font-semibold border whitespace-nowrap", pillClass)}>
        {statusLabel}
      </span>
    </div>
  );
}
