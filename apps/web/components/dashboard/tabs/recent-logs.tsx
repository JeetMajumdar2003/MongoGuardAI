import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { ScrollArea } from "@/components/ui/scroll-area";
import { LogEvent } from "@mongoguard/shared";

interface RecentLogsProps {
  logs: LogEvent[] | undefined;
  loading: boolean;
  onLogClick: (message: string) => void;
}

export function RecentLogs({ logs, loading, onLogClick }: RecentLogsProps) {
  return (
    <Card className="col-span-3 lg:col-span-1 shadow-sm border-border/60">
      <CardHeader className="pb-3">
        <CardTitle className="text-base font-semibold flex items-center gap-2">
          Recent Logs
          {logs && <Badge variant="secondary" className="text-xs font-normal">{logs.length}</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-3">
        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-14 w-full rounded-lg" />
            ))}
          </div>
        ) : !logs?.length ? (
          <div className="flex h-40 items-center justify-center text-sm text-muted-foreground">
            No recent logs found.
          </div>
        ) : (
          <ScrollArea className="h-[250px] pr-3">
            <ul className="space-y-2">
              {logs.map((event) => (
                <li
                  key={event.id}
                  className="group cursor-pointer rounded-lg border border-border/40 bg-muted/20 p-3 text-sm transition-all hover:bg-muted/60 hover:border-primary/20 hover:shadow-sm"
                  onClick={() => onLogClick(`Explain this log: ${event.message}`)}
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <Badge 
                      variant="outline" 
                      className={`text-[10px] uppercase tracking-wider h-5 px-1.5 ${
                        event.type === 'error' ? 'border-red-500/30 text-red-600 bg-red-500/5' :
                        event.type === 'slow_query' ? 'border-yellow-500/30 text-yellow-600 bg-yellow-500/5' :
                        'border-blue-500/30 text-blue-600 bg-blue-500/5'
                      }`}
                    >
                      {event.type.replace("_", " ")}
                    </Badge>
                    <span className="text-[10px] text-muted-foreground font-mono">
                      {new Date(event.timestamp).toLocaleTimeString([], { hour12: false })}
                    </span>
                  </div>
                  <p className="line-clamp-2 text-xs text-muted-foreground group-hover:text-foreground transition-colors font-mono">
                    {event.message}
                  </p>
                </li>
              ))}
            </ul>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
}