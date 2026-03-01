"use client";

import type { MetricPoint, MetricsResponse } from "@mongoguard/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

interface MetricsChartProps {
  metrics: MetricsResponse | null;
  loading: boolean;
}

/** Simple SVG area chart */
function AreaChart({
  points,
  getValue,
  color,
  gradientId,
  height = 80,
}: {
  points: MetricPoint[];
  getValue: (p: MetricPoint) => number;
  color: string;
  gradientId: string;
  height?: number;
}) {
  if (points.length < 2) return null;
  const values = points.map(getValue);
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const width = 400;
  const padding = 4;

  const xStep = (width - padding * 2) / (points.length - 1);
  const yScale = (v: number) =>
    height - padding - ((v - min) / range) * (height - padding * 2);

  const pathPoints = values.map((v, i) => `${padding + i * xStep},${yScale(v)}`);
  const linePath = `M${pathPoints.join(" L")}`;
  const areaPath = `${linePath} L${padding + (points.length - 1) * xStep},${height - padding} L${padding},${height - padding} Z`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="h-full w-full" preserveAspectRatio="none">
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.3" />
          <stop offset="100%" stopColor={color} stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradientId})`} />
      <path d={linePath} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" />
      {/* Latest point dot */}
      <circle
        cx={padding + (points.length - 1) * xStep}
        cy={yScale(values[values.length - 1]!)}
        r="3"
        fill={color}
      />
    </svg>
  );
}

export function MetricsChart({ metrics, loading }: MetricsChartProps) {
  const points = metrics?.points.slice(-30) ?? [];
  const latestPoint = points.at(-1);

  if (loading) {
    return (
      <div className="grid gap-3 md:grid-cols-3">
        {[1, 2, 3].map((i) => (
          <Card key={i} className="border-border/50">
            <CardContent className="p-4">
              <Skeleton className="mb-2 h-4 w-20" />
              <Skeleton className="mb-4 h-6 w-16" />
              <Skeleton className="h-28 w-full" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (!points.length) {
    return (
      <Card className="border-border/50">
        <CardContent className="flex h-32 items-center justify-center">
          <p className="text-sm text-muted-foreground">Collecting metric samples...</p>
        </CardContent>
      </Card>
    );
  }

  const charts = [
    {
      title: "Slow Queries",
      getValue: (p: MetricPoint) => p.slowQueryAvgMs,
      color: "#f87171",
      gradientId: "slow-grad",
      current: `${(latestPoint?.slowQueryAvgMs ?? 0).toFixed(0)}ms`,
      badge: (latestPoint?.slowQueryAvgMs ?? 0) > 500 ? "critical" : "normal",
    },
    {
      title: "Ops/sec",
      getValue: (p: MetricPoint) => p.opsPerSec,
      color: "#60a5fa",
      gradientId: "ops-grad",
      current: `${(latestPoint?.opsPerSec ?? 0).toFixed(0)}`,
      badge: "normal",
    },
    {
      title: "Query Volume",
      getValue: (p: MetricPoint) => p.queryVolume,
      color: "#34d399",
      gradientId: "vol-grad",
      current: `${(latestPoint?.queryVolume ?? 0).toFixed(0)}`,
      badge: "normal",
    },
  ];

  return (
    <div className="grid gap-3 md:grid-cols-3">
      {charts.map((chart) => (
        <Card
          key={chart.title}
          className="border-border/50 transition-all hover:border-primary/20"
        >
          <CardHeader className="space-y-1 pb-2 pt-4 px-4 overflow-hidden">
            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground truncate">
              {chart.title}
            </CardTitle>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xl font-bold leading-none">{chart.current}</span>
              {chart.badge === "critical" && (
                <Badge variant="destructive" className="h-5 px-1.5 text-[10px] leading-none">
                  High
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent className="px-2 pb-2 pt-0">
            <div className="h-28">
              <AreaChart
                points={points}
                getValue={chart.getValue}
                color={chart.color}
                gradientId={chart.gradientId}
              />
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
