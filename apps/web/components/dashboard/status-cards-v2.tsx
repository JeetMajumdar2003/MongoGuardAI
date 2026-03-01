"use client";

import type { MetricsResponse, StatusResponse } from "@mongoguard/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Activity,
  Clock,
  Database,
  HardDrive,
  Timer,
  Zap,
} from "lucide-react";

interface StatusCardsProps {
  status: StatusResponse | null;
  metrics: MetricsResponse | null;
  loading: boolean;
}

const formatUptime = (uptimeSec: number) => {
  const hours = Math.floor(uptimeSec / 3600);
  const minutes = Math.floor((uptimeSec % 3600) / 60);
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
};

interface CardDef {
  label: string;
  value: string;
  icon: React.ReactNode;
  trend?: "up" | "down" | "neutral";
  color: string;
}

export function StatusCards({ status, metrics, loading }: StatusCardsProps) {
  const totalStorage =
    status?.databases.reduce((acc, db) => acc + db.storageSizeMb, 0) ?? 0;

  const cards: CardDef[] = [
    {
      label: "Connection",
      value: status?.connection.state ?? "pending",
      icon: <Activity className="h-4 w-4" />,
      color:
        status?.connection.state === "connected"
          ? "text-emerald-500"
          : "text-yellow-500",
    },
    {
      label: "Uptime",
      value: formatUptime(status?.uptimeSec ?? 0),
      icon: <Clock className="h-4 w-4" />,
      color: "text-blue-500",
    },
    {
      label: "Databases",
      value: String(status?.databases.length ?? 0),
      icon: <Database className="h-4 w-4" />,
      color: "text-violet-500",
    },
    {
      label: "Storage",
      value: `${totalStorage.toFixed(1)} MB`,
      icon: <HardDrive className="h-4 w-4" />,
      color: "text-orange-500",
    },
    {
      label: "Avg Slow Query",
      value: `${(metrics?.summary.avgSlowQueryMs ?? 0).toFixed(0)} ms`,
      icon: <Timer className="h-4 w-4" />,
      color:
        (metrics?.summary.avgSlowQueryMs ?? 0) > 500
          ? "text-red-500"
          : "text-emerald-500",
    },
    {
      label: "Ops/sec",
      value: `${(metrics?.summary.avgOpsPerSec ?? 0).toFixed(0)}`,
      icon: <Zap className="h-4 w-4" />,
      color: "text-primary",
    },
  ];

  if (loading) {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        {Array.from({ length: 6 }).map((_, i) => (
          <Card key={i} className="border-border/50">
            <CardContent className="p-4">
              <Skeleton className="mb-2 h-4 w-20" />
              <Skeleton className="h-7 w-16" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
      {cards.map((card) => (
        <Card
          key={card.label}
          className="group border-border/50 transition-all hover:border-primary/30 hover:shadow-lg hover:shadow-primary/5"
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1 pt-4 px-4">
            <CardTitle className="text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
              {card.label}
            </CardTitle>
            <div className={card.color}>{card.icon}</div>
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <p className="text-xl font-bold tracking-tight">{card.value}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
