"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  AnomaliesResponse,
  ConnectionConfigResponse,
  LogsResponse,
  MetricsResponse,
  MongoInventoryResponse,
  StatusResponse,
  TestScenario,
  TestScenarioResponse
} from "@mongoguard/shared";
import { AlertsTimeline } from "@/components/alerts/timeline";
import { AssistantPanel } from "@/components/chat/assistant-panel";
import { MetricsChart } from "@/components/dashboard/metrics-chart-v2";
import { StatusCards } from "@/components/dashboard/status-cards-v2";
import { RecentLogs } from "@/components/dashboard/tabs/recent-logs";
import { Header } from "@/components/layout/header";
import { Sidebar, type NavItem } from "@/components/layout/app-sidebar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/lib/auth";
import { dashboardApi } from "@/lib/api";
import { cn } from "@/lib/utils";
import { Bot, CheckCircle2, FlaskConical, Link2Off, RefreshCw, X } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import { useRouter } from "next/navigation";

interface DashboardState {
  status: StatusResponse | null;
  metrics: MetricsResponse | null;
  logs: LogsResponse | null;
  anomalies: AnomaliesResponse | null;
  connection: ConnectionConfigResponse | null;
  inventory: MongoInventoryResponse | null;
}

const POLL_INTERVAL_MS = 6000;

export function DashboardShell() {
  const { user, loading: authLoading } = useAuth();
  const router = useRouter();
  const [state, setState] = useState<DashboardState>({
    status: null,
    metrics: null,
    logs: null,
    anomalies: null,
    connection: null,
    inventory: null
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [operationError, setOperationError] = useState<string | null>(null);
  const [chatSeedPrompt, setChatSeedPrompt] = useState<string | undefined>();
  const [chatOpen, setChatOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [activeNav, setActiveNav] = useState<NavItem>("overview");
  const [connectionBusy, setConnectionBusy] = useState(false);
  const [scenarioBusy, setScenarioBusy] = useState(false);
  const [mongoUriInput, setMongoUriInput] = useState("");
  const [mongoDbInput, setMongoDbInput] = useState("admin");
  const [scenarioResult, setScenarioResult] = useState<TestScenarioResponse | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const [status, metrics, logs, anomalies, connection, inventory] = await Promise.all([
        dashboardApi.getStatus(),
        dashboardApi.getMetrics(60),
        dashboardApi.getLogs(80),
        dashboardApi.getAnomalies(false, 60),
        dashboardApi.getConnection(),
        dashboardApi.getInventory(10)
      ]);

      setState({ status, metrics, logs, anomalies, connection, inventory });
      setError(null);
      setOperationError(null);
    } catch (loadError) {
      setError((loadError as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const storedUri = localStorage.getItem("mongoguard_mongo_uri");
    const storedDb = localStorage.getItem("mongoguard_mongo_db");
    if (storedUri) setMongoUriInput(storedUri);
    if (storedDb) setMongoDbInput(storedDb);
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;

    void loadDashboard();
    const interval = setInterval(() => {
      void loadDashboard();
    }, POLL_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [authLoading, loadDashboard, user]);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login");
    }
  }, [authLoading, router, user]);

  useEffect(() => {
    if (!state.connection) return;
    if (!mongoDbInput.trim()) {
      setMongoDbInput(state.connection.settings.mongoDbName);
    }
  }, [mongoDbInput, state.connection]);

  const connectMongo = useCallback(async () => {
    if (!mongoUriInput.trim()) {
      setOperationError("MongoDB URI is required.");
      return;
    }

    setConnectionBusy(true);
    setOperationError(null);

    try {
      await dashboardApi.setConnection(mongoUriInput.trim(), mongoDbInput.trim() || "admin");
      if (typeof window !== "undefined") {
        localStorage.setItem("mongoguard_mongo_uri", mongoUriInput.trim());
        localStorage.setItem("mongoguard_mongo_db", mongoDbInput.trim() || "admin");
      }
      await loadDashboard();
    } catch (connectError) {
      setOperationError((connectError as Error).message);
    } finally {
      setConnectionBusy(false);
    }
  }, [loadDashboard, mongoDbInput, mongoUriInput]);

  const disconnectMongo = useCallback(async () => {
    setConnectionBusy(true);
    setOperationError(null);

    try {
      await dashboardApi.clearConnection();
      await loadDashboard();
    } catch (disconnectError) {
      setOperationError((disconnectError as Error).message);
    } finally {
      setConnectionBusy(false);
    }
  }, [loadDashboard]);

  const runScenario = useCallback(
    async (scenario: TestScenario) => {
      setScenarioBusy(true);
      setOperationError(null);

      try {
        const result = await dashboardApi.runTestScenario(scenario, 3);
        setScenarioResult(result);
        await loadDashboard();
      } catch (scenarioError) {
        setOperationError((scenarioError as Error).message);
      } finally {
        setScenarioBusy(false);
      }
    },
    [loadDashboard]
  );

  const activeAlerts = state.anomalies?.alerts.filter((alert) => alert.active).length ?? 0;

  const contextChips = useMemo(() => {
    const chips: string[] = [];

    if (state.metrics) {
      chips.push(`Why is avg slow query ${state.metrics.summary.avgSlowQueryMs.toFixed(0)}ms?`);
      chips.push(`Query volume is ${state.metrics.summary.totalQueries.toFixed(0)} in the current window.`);
      chips.push(`Auth failures total ${state.metrics.summary.totalAuthFailures.toFixed(0)}.`);
    }

    const latestAlert = state.anomalies?.alerts[0];
    if (latestAlert) {
      chips.push(`Why did alert ${latestAlert.anomaly} trigger?`);
    }

    const topSlow = state.logs?.events
      .filter((entry) => entry.type === "slow_query")
      .sort((a, b) => (b.durationMs ?? 0) - (a.durationMs ?? 0))[0];

    if (topSlow?.collection) {
      chips.push(`Show me the slowest queries in ${topSlow.collection}.`);
    }

    return chips.length
      ? chips
      : [
          "Why is query latency high?",
          "Show slow queries from the last hour",
          "Explain the recent auth failures",
        ];
  }, [state.anomalies, state.logs, state.metrics]);

  if (authLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-sm text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar
        status={state.status}
        activeAlerts={activeAlerts}
        loading={loading}
        collapsed={sidebarCollapsed}
        onToggle={() => setSidebarCollapsed((prev) => !prev)}
        activeNav={activeNav}
        onNavChange={setActiveNav}
      />

      <div className="flex flex-1 flex-col overflow-hidden">
        <Header
          activeAlerts={activeAlerts}
          onToggleChat={() => setChatOpen((prev) => !prev)}
          chatOpen={chatOpen}
        />

        <main className={cn("flex-1 overflow-y-auto p-6 md:p-8", chatOpen && "pr-24 md:pr-[26rem]")}>
          <div className="mx-auto max-w-7xl space-y-8">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-3xl font-bold tracking-tight">Dashboard</h1>
                <p className="text-muted-foreground">
                  Overview of your MongoDB deployment health.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => void loadDashboard()}
                  disabled={loading}
                >
                  <RefreshCw className={cn("mr-2 h-4 w-4", loading && "animate-spin")} />
                  Refresh
                </Button>
                <Button onClick={() => setChatOpen(true)}>
                  <Bot className="mr-2 h-4 w-4" />
                  Ask AI
                </Button>
              </div>
            </div>

            {error ? (
              <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-destructive">
                {error}
              </div>
            ) : (
              <>
                <Card className="border-border/50">
                  <CardHeader>
                    <CardTitle>MongoDB Connection</CardTitle>
                    <CardDescription>
                      Paste your `mongodb+srv://` (or `mongodb://`) URI and choose the target database.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid gap-3 lg:grid-cols-[1fr_220px_auto_auto]">
                      <Input
                        value={mongoUriInput}
                        onChange={(event) => setMongoUriInput(event.target.value)}
                        placeholder="mongodb+srv://user:password@cluster.mongodb.net/?retryWrites=true&w=majority"
                        className="font-mono text-xs"
                      />
                      <Input
                        value={mongoDbInput}
                        onChange={(event) => setMongoDbInput(event.target.value)}
                        placeholder="Database name"
                      />
                      <Button
                        onClick={() => void connectMongo()}
                        disabled={connectionBusy || !mongoUriInput.trim()}
                      >
                        {connectionBusy ? "Connecting..." : "Connect"}
                      </Button>
                      <Button
                        variant="secondary"
                        onClick={() => void disconnectMongo()}
                        disabled={connectionBusy}
                      >
                        <Link2Off className="mr-2 h-4 w-4" />
                        Simulation
                      </Button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                      <Badge variant="outline">
                        {state.connection?.connection.state ?? "unknown"}
                      </Badge>
                      <span>
                        Active DB:{" "}
                        <span className="font-medium text-foreground">
                          {state.connection?.settings.mongoDbName ?? "admin"}
                        </span>
                      </span>
                      <span>
                        URI:{" "}
                        <span className="font-mono text-[11px]">
                          {state.connection?.settings.mongoUriMasked ?? "not configured"}
                        </span>
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs text-muted-foreground">
                        Generate test events:
                      </span>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={scenarioBusy}
                        onClick={() => void runScenario("slow_query_spike")}
                      >
                        <FlaskConical className="mr-2 h-3.5 w-3.5" />
                        Slow Query Spike
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={scenarioBusy}
                        onClick={() => void runScenario("auth_failure_burst")}
                      >
                        <FlaskConical className="mr-2 h-3.5 w-3.5" />
                        Auth Failure Burst
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={scenarioBusy}
                        onClick={() => void runScenario("query_volume_spike")}
                      >
                        <FlaskConical className="mr-2 h-3.5 w-3.5" />
                        Query Volume Spike
                      </Button>
                    </div>

                    {scenarioResult && (
                      <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-200">
                        <CheckCircle2 className="h-4 w-4" />
                        Added {scenarioResult.insertedMetrics} metrics and{" "}
                        {scenarioResult.insertedLogs} logs ({scenarioResult.anomaliesTriggered} anomalies detected).
                      </div>
                    )}
                  </CardContent>
                </Card>

                {operationError && (
                  <div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4 text-sm text-destructive">
                    {operationError}
                  </div>
                )}

                <StatusCards
                  status={state.status}
                  metrics={state.metrics}
                  loading={loading}
                />

                <Tabs value={activeNav} onValueChange={(value) => setActiveNav(value as NavItem)} className="space-y-4">
                  <TabsList>
                    <TabsTrigger value="overview">Overview</TabsTrigger>
                    <TabsTrigger value="metrics">Metrics</TabsTrigger>
                    <TabsTrigger value="logs">Logs</TabsTrigger>
                    <TabsTrigger value="alerts">Alerts</TabsTrigger>
                  </TabsList>

                  <TabsContent value="overview" className="space-y-4">
                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
                      <Card className="col-span-4 border-border/50">
                        <CardHeader>
                          <CardTitle>Throughput</CardTitle>
                        </CardHeader>
                        <CardContent className="pl-2">
                          <MetricsChart metrics={state.metrics} loading={loading} />
                        </CardContent>
                      </Card>

                      <div className="col-span-3">
                        <RecentLogs
                          logs={state.logs?.events}
                          loading={loading}
                          onLogClick={(message) => {
                            setChatSeedPrompt(message);
                            setChatOpen(true);
                          }}
                        />
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-7">
                      <Card className="col-span-3 border-border/50">
                        <CardHeader>
                          <CardTitle>Active Anomalies</CardTitle>
                        </CardHeader>
                        <CardContent>
                          <ScrollArea className="h-[300px] pr-4">
                            <AlertsTimeline anomalies={state.anomalies} />
                          </ScrollArea>
                        </CardContent>
                      </Card>

                      <Card className="col-span-4 border-border/50">
                        <CardHeader>
                          <CardTitle>Metrics Summary</CardTitle>
                        </CardHeader>
                        <CardContent>
                          {state.metrics ? (
                            <div className="grid gap-4 sm:grid-cols-2">
                              <div className="rounded-lg bg-muted/50 p-4">
                                <div className="text-sm font-medium text-muted-foreground">Avg Slow Query</div>
                                <div className="text-2xl font-bold">
                                  {state.metrics.summary.avgSlowQueryMs.toFixed(0)}{" "}
                                  <span className="text-sm font-normal text-muted-foreground">ms</span>
                                </div>
                              </div>
                              <div className="rounded-lg bg-muted/50 p-4">
                                <div className="text-sm font-medium text-muted-foreground">Ops / Sec</div>
                                <div className="text-2xl font-bold">{state.metrics.summary.avgOpsPerSec.toFixed(0)}</div>
                              </div>
                              <div className="rounded-lg bg-muted/50 p-4">
                                <div className="text-sm font-medium text-muted-foreground">Total Queries</div>
                                <div className="text-2xl font-bold">{state.metrics.summary.totalQueries.toLocaleString()}</div>
                              </div>
                              <div className="rounded-lg bg-muted/50 p-4">
                                <div className="text-sm font-medium text-muted-foreground">Auth Failures</div>
                                <div className="text-2xl font-bold text-destructive">{state.metrics.summary.totalAuthFailures}</div>
                              </div>
                            </div>
                          ) : (
                            <Skeleton className="h-[200px] w-full" />
                          )}
                        </CardContent>
                      </Card>
                    </div>

                    <Card className="border-border/50">
                      <CardHeader>
                        <CardTitle>Database Inventory</CardTitle>
                        <CardDescription>
                          Live database and collection footprint from the connected MongoDB cluster.
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        {!state.inventory?.databases.length ? (
                          <p className="text-sm text-muted-foreground">
                            Connect a MongoDB URI to load database inventory.
                          </p>
                        ) : (
                          <div className="grid gap-4 md:grid-cols-2">
                            {state.inventory.databases.map((database) => (
                              <div
                                key={database.name}
                                className="rounded-lg border border-border/60 bg-muted/20 p-3"
                              >
                                <div className="mb-2 flex items-center justify-between gap-2">
                                  <p className="font-medium">{database.name}</p>
                                  <Badge variant="outline" className="text-[10px]">
                                    {database.storageSizeMb.toFixed(1)} MB
                                  </Badge>
                                </div>
                                <p className="mb-2 text-xs text-muted-foreground">
                                  {database.documents.toLocaleString()} docs · {database.collections} collections
                                </p>
                                <div className="flex flex-wrap gap-1">
                                  {database.collectionsDetail.slice(0, 6).map((collection) => (
                                    <Badge key={`${database.name}-${collection.name}`} variant="secondary" className="text-[10px]">
                                      {collection.name}
                                    </Badge>
                                  ))}
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  </TabsContent>

                  <TabsContent value="metrics" className="space-y-4">
                    <Card className="border-border/50">
                      <CardHeader>
                        <CardTitle>Detailed Metrics</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <MetricsChart metrics={state.metrics} loading={loading} />
                      </CardContent>
                    </Card>
                  </TabsContent>

                  <TabsContent value="logs" className="space-y-4">
                    <Card className="border-border/50">
                      <CardHeader>
                        <CardTitle>Log Inspector</CardTitle>
                        <CardDescription>
                          Latest {state.logs?.events.length ?? 0} events from your cluster.
                        </CardDescription>
                      </CardHeader>
                    </Card>
                    <RecentLogs
                      logs={state.logs?.events}
                      loading={loading}
                      onLogClick={(message) => {
                        setChatSeedPrompt(message);
                        setChatOpen(true);
                      }}
                    />
                  </TabsContent>

                  <TabsContent value="alerts" className="space-y-4">
                    <Card className="border-border/50">
                      <CardHeader>
                        <CardTitle>Anomaly History</CardTitle>
                      </CardHeader>
                      <CardContent>
                        <AlertsTimeline anomalies={state.anomalies} />
                      </CardContent>
                    </Card>
                  </TabsContent>
                </Tabs>
              </>
            )}
          </div>
        </main>
      </div>

      <AnimatePresence>
        {chatOpen && (
          <motion.div
            initial={{ opacity: 0, x: 320 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 320 }}
            className="fixed inset-y-0 right-0 z-50 w-80 border-l bg-background shadow-2xl sm:w-96"
          >
            <div className="flex h-full flex-col">
              <div className="flex items-center justify-between border-b px-4 py-3">
                <span className="font-semibold">AI Assistant</span>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0"
                  onClick={() => setChatOpen(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex-1 overflow-hidden">
                <AssistantPanel contextChips={contextChips} draftFromChip={chatSeedPrompt} />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
