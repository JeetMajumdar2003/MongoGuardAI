import type { MetricPoint, MetricsResponse } from "@mongoguard/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface MetricsChartProps {
  metrics: MetricsResponse | null;
}

const SparkBars = ({
  points,
  getValue,
  color
}: {
  points: MetricPoint[];
  getValue: (point: MetricPoint) => number;
  color: string;
}) => {
  const max = Math.max(...points.map(getValue), 1);

  return (
    <div className="flex h-24 items-end gap-1">
      {points.map((point) => {
        const value = getValue(point);
        const heightPercent = Math.max(6, (value / max) * 100);

        return (
          <div
            key={`${point.timestamp}-${color}`}
            className={`w-2 rounded-t ${color}`}
            style={{ height: `${heightPercent}%` }}
            title={`${value.toFixed(0)}`}
          />
        );
      })}
    </div>
  );
};

export function MetricsChart({ metrics }: MetricsChartProps) {
  const points = metrics?.points.slice(-24) ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm">Metric Trends</CardTitle>
      </CardHeader>
      <CardContent className="space-y-6">
        {!points.length ? (
          <p className="text-sm text-muted-foreground">Collecting metric samples...</p>
        ) : (
          <>
            <div>
              <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">Slow Queries (ms)</p>
              <SparkBars points={points} getValue={(point) => point.slowQueryAvgMs} color="bg-red-400/80" />
            </div>
            <div>
              <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">Ops per second</p>
              <SparkBars points={points} getValue={(point) => point.opsPerSec} color="bg-blue-400/80" />
            </div>
            <div>
              <p className="mb-2 text-xs uppercase tracking-wide text-muted-foreground">Query Volume</p>
              <SparkBars points={points} getValue={(point) => point.queryVolume} color="bg-emerald-400/80" />
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}