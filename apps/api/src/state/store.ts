import type {
  AIContextResponse,
  AnomalyAlert,
  AnomaliesResponse,
  LogEvent,
  LogEventType,
  LogsResponse,
  MetricPoint,
  MetricsResponse,
  MetricsSummary,
  StatusResponse
} from "@mongoguard/shared";

interface LogsQuery {
  type?: LogEventType;
  limit: number;
}

interface AnomaliesQuery {
  activeOnly: boolean;
  limit: number;
}

const average = (values: number[]): number => {
  if (!values.length) return 0;
  return values.reduce((acc, value) => acc + value, 0) / values.length;
};

const sum = (values: number[]): number => values.reduce((acc, value) => acc + value, 0);

export class InMemoryStore {
  private status: StatusResponse = {
    generatedAt: new Date().toISOString(),
    mode: "simulation",
    connection: {
      connected: false,
      state: "disconnected",
      message: "Waiting for first telemetry sample."
    },
    uptimeSec: 0,
    databases: [],
    currentOperations: 0
  };

  private metricPoints: MetricPoint[] = [];
  private logEvents: LogEvent[] = [];
  private anomalies: AnomalyAlert[] = [];

  public setStatus(status: Omit<StatusResponse, "generatedAt">): void {
    this.status = {
      generatedAt: new Date().toISOString(),
      ...status
    };
  }

  public getStatus(): StatusResponse {
    return this.status;
  }

  public addMetric(point: MetricPoint, retentionMinutes: number): void {
    const cutoffMs = Date.now() - retentionMinutes * 60_000;
    this.metricPoints = [...this.metricPoints, point].filter(
      (item) => new Date(item.timestamp).getTime() >= cutoffMs
    );
  }

  public getLatestMetric(): MetricPoint | undefined {
    return this.metricPoints.at(-1);
  }

  public getMetricPoints(windowMinutes: number): MetricPoint[] {
    const cutoffMs = Date.now() - windowMinutes * 60_000;
    return this.metricPoints.filter((item) => new Date(item.timestamp).getTime() >= cutoffMs);
  }

  public getMetricsResponse(windowMinutes: number): MetricsResponse {
    const points = this.getMetricPoints(windowMinutes);
    const summary: MetricsSummary = {
      avgSlowQueryMs: Number(average(points.map((point) => point.slowQueryAvgMs)).toFixed(2)),
      peakSlowQueryMs: Number(Math.max(...points.map((point) => point.slowQueryAvgMs), 0).toFixed(2)),
      avgOpsPerSec: Number(average(points.map((point) => point.opsPerSec)).toFixed(2)),
      totalQueries: Number(sum(points.map((point) => point.queryVolume)).toFixed(2)),
      totalAuthFailures: Number(sum(points.map((point) => point.authFailures)).toFixed(2)),
      latestStorageMb: Number((points.at(-1)?.storageSizeMb ?? 0).toFixed(2))
    };

    return {
      generatedAt: new Date().toISOString(),
      windowMinutes,
      points,
      summary
    };
  }

  public addLogs(events: LogEvent[]): void {
    if (!events.length) return;
    const merged = [...events, ...this.logEvents].sort((a, b) =>
      b.timestamp.localeCompare(a.timestamp)
    );
    this.logEvents = merged.slice(0, 1500);
  }

  public getLogsResponse(query: LogsQuery): LogsResponse {
    const filtered = query.type
      ? this.logEvents.filter((event) => event.type === query.type)
      : this.logEvents;

    return {
      generatedAt: new Date().toISOString(),
      total: filtered.length,
      events: filtered.slice(0, query.limit)
    };
  }

  public getRecentLogs(windowMinutes: number): LogEvent[] {
    const cutoffMs = Date.now() - windowMinutes * 60_000;
    return this.logEvents.filter((event) => new Date(event.timestamp).getTime() >= cutoffMs);
  }

  public refreshAnomalies(alerts: AnomalyAlert[]): void {
    this.anomalies = this.anomalies.map((alert) => ({ ...alert, active: false }));
    if (alerts.length) {
      this.anomalies = [...alerts, ...this.anomalies];
    }
    this.anomalies = this.anomalies.slice(0, 300);
  }

  public getAnomaliesResponse(query: AnomaliesQuery): AnomaliesResponse {
    const filtered = query.activeOnly
      ? this.anomalies.filter((alert) => alert.active)
      : this.anomalies;

    return {
      generatedAt: new Date().toISOString(),
      total: filtered.length,
      alerts: filtered.slice(0, query.limit)
    };
  }

  public getAIContext(windowMinutes: number): AIContextResponse {
    const metrics = this.getMetricsResponse(windowMinutes);

    return {
      generatedAt: new Date().toISOString(),
      status: this.getStatus(),
      metricsSummary: metrics.summary,
      recentLogs: this.getRecentLogs(windowMinutes).slice(0, 100),
      activeAnomalies: this.anomalies.filter((alert) => alert.active)
    };
  }
}