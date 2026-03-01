import type { MetricsResponse, StatusResponse } from "@mongoguard/shared";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface StatusCardsProps {
  status: StatusResponse | null;
  metrics: MetricsResponse | null;
}

const formatUptime = (uptimeSec: number) => {
  const hours = Math.floor(uptimeSec / 3600);
  const minutes = Math.floor((uptimeSec % 3600) / 60);
  return `${hours}h ${minutes}m`;
};

export function StatusCards({ status, metrics }: StatusCardsProps) {
  const totalStorage = status?.databases.reduce((acc, db) => acc + db.storageSizeMb, 0) ?? 0;

  const cards = [
    {
      label: "Connection",
      value: status?.connection.state ?? "pending"
    },
    {
      label: "Uptime",
      value: formatUptime(status?.uptimeSec ?? 0)
    },
    {
      label: "Databases",
      value: String(status?.databases.length ?? 0)
    },
    {
      label: "Storage",
      value: `${totalStorage.toFixed(2)} MB`
    },
    {
      label: "Avg Slow Query",
      value: `${(metrics?.summary.avgSlowQueryMs ?? 0).toFixed(0)} ms`
    },
    {
      label: "Avg Ops/sec",
      value: `${(metrics?.summary.avgOpsPerSec ?? 0).toFixed(1)}`
    }
  ];

  return (
    <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {cards.map((card) => (
        <Card key={card.label}>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs uppercase tracking-wide text-muted-foreground">
              {card.label}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{card.value}</p>
          </CardContent>
        </Card>
      ))}
    </section>
  );
}