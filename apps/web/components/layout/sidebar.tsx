import type { StatusResponse } from "@mongoguard/shared";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface SidebarProps {
  status: StatusResponse | null;
  activeAlerts: number;
  loading: boolean;
}

const connectionVariant = (connected: boolean) => (connected ? "default" : "secondary");

export function Sidebar({ status, activeAlerts, loading }: SidebarProps) {
  return (
    <aside className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">MongoGuard AI</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Mode</span>
            <Badge variant="secondary">{status?.mode ?? "loading"}</Badge>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Connection</span>
            <Badge variant={connectionVariant(status?.connection.connected ?? false)}>
              {status?.connection.state ?? "unknown"}
            </Badge>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Active Alerts</span>
            <Badge variant={activeAlerts > 0 ? "destructive" : "secondary"}>{activeAlerts}</Badge>
          </div>
          {status?.connection.message ? (
            <p className="text-xs text-muted-foreground">{status.connection.message}</p>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Databases</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="text-xs text-muted-foreground">Loading databases...</p>
          ) : status?.databases.length ? (
            <ul className="space-y-2">
              {status.databases.map((db) => (
                <li key={db.name} className="rounded-md border border-border p-2">
                  <p className="text-sm font-medium">{db.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {db.collections} collections • {db.documents.toLocaleString()} docs
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-muted-foreground">No databases detected yet.</p>
          )}
        </CardContent>
      </Card>
    </aside>
  );
}