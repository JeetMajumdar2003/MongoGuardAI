import type { AnomaliesResponse } from "@mongoguard/shared";
import { Badge } from "@/components/ui/badge";

interface AlertsTimelineProps {
  anomalies: AnomaliesResponse | null;
}

const severityVariant = (severity: "low" | "medium" | "high") => {
  if (severity === "high") return "destructive" as const;
  if (severity === "medium") return "secondary" as const;
  return "outline" as const;
};

export function AlertsTimeline({ anomalies }: AlertsTimelineProps) {
  const alerts = anomalies?.alerts ?? [];

  if (!alerts.length) {
    return <p className="text-sm text-muted-foreground">No anomalies detected yet.</p>;
  }

  return (
    <ul className="space-y-2">
      {alerts.slice(0, 8).map((alert) => (
        <li
          key={alert.id}
          className="rounded-lg border border-border/50 p-3 transition-colors hover:bg-muted/30"
        >
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <p className="text-sm font-medium">{alert.anomaly.replace(/_/g, " ")}</p>
            <Badge variant={severityVariant(alert.severity)} className="text-[10px]">
              {alert.severity}
            </Badge>
          </div>
          <p className="text-xs text-muted-foreground">
            {alert.observed} vs {alert.baseline} · confidence{" "}
            <span className="font-medium text-foreground/80">{Math.round(alert.confidence * 100)}%</span>
          </p>
          {alert.evidence.length > 0 && (
            <p className="mt-1 line-clamp-1 text-[10px] text-muted-foreground">
              {alert.evidence[0]}
            </p>
          )}
        </li>
      ))}
    </ul>
  );
}