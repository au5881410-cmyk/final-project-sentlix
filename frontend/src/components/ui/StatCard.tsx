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
    <div className="ds-panel flex flex-col justify-between p-panel">
      <div className="mb-3 flex items-start justify-between gap-2">
        <h3 className="text-xs font-bold text-muted-foreground">{title}</h3>
        {icon && (
          <div aria-hidden="true" className="size-5 shrink-0 text-muted-foreground">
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
                  trend === "up" ? "text-critical-foreground" : trend === "down" ? "text-success-foreground" : "text-muted-foreground"
                )}
              >
                {trend === "up" ? "↑" : trend === "down" ? "↓" : "−"} {trendValue}
              </span>
            )}
            {subtitle && <span className="text-muted-foreground">{subtitle}</span>}
          </div>
        )}
      </div>
    </div>
  );
}
