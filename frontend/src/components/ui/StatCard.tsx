import { cn } from "@/lib/utils";

interface StatCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon?: React.ReactNode;
  trend?: "up" | "down" | "neutral";
  trendValue?: string;
}

export function StatCard({ title, value, subtitle, icon, trend, trendValue }: StatCardProps) {
  return (
    <div className="bg-surface border border-border rounded-lg p-5 shadow-xs flex flex-col justify-between hover:border-blue-300 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200">
      <div className="flex justify-between items-start gap-2 mb-3">
        <h3 className="text-xs font-semibold text-muted uppercase tracking-wider">{title}</h3>
        {icon && (
          <div aria-hidden="true" className="text-slate-500 w-5 h-5 shrink-0">
            {icon}
          </div>
        )}
      </div>
      <div>
        <div className="text-2xl sm:text-3xl font-bold text-foreground font-mono tabular-nums">{value}</div>
        {(subtitle || trendValue) && (
          <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
            {trendValue && (
              <span
                className={cn(
                  "font-semibold tabular-nums",
                  trend === "up" ? "text-red-700" : trend === "down" ? "text-emerald-700" : "text-muted"
                )}
              >
                {trend === "up" ? "↑" : trend === "down" ? "↓" : "−"} {trendValue}
              </span>
            )}
            {subtitle && <span className="text-muted">{subtitle}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
