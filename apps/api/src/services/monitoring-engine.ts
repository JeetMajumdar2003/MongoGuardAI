import type { DatabaseStatus, MetricPoint, StatusResponse } from "@mongoguard/shared";
import type { AppConfig } from "../config.js";
import { detectMetricAnomalies } from "../anomaly/detector.js";
import { createSimulationMetric } from "../metrics/simulator.js";
import { MongoConnectionManager } from "../mongo/client.js";
import { collectAllRealLogs, enableProfiling } from "../mongo/log-collector.js";
import { generateSimulatedLogs } from "../logs/simulator.js";
import { InMemoryStore } from "../state/store.js";

interface MonitoringEngineDependencies {
  config: AppConfig;
  store: InMemoryStore;
  mongo: MongoConnectionManager;
}

const buildSimulationDatabases = (storageMb: number): DatabaseStatus[] => {
  const ordersStorage = Number((storageMb * 0.43).toFixed(2));
  const usersStorage = Number((storageMb * 0.27).toFixed(2));
  const eventsStorage = Number((storageMb * 0.3).toFixed(2));

  return [
    {
      name: "orders",
      collections: 9,
      documents: Math.round(ordersStorage * 1200),
      storageSizeMb: ordersStorage,
      indexCount: 11
    },
    {
      name: "users",
      collections: 4,
      documents: Math.round(usersStorage * 600),
      storageSizeMb: usersStorage,
      indexCount: 7
    },
    {
      name: "events",
      collections: 6,
      documents: Math.round(eventsStorage * 2800),
      storageSizeMb: eventsStorage,
      indexCount: 8
    }
  ];
};

export class MonitoringEngine {
  private timer: NodeJS.Timeout | null = null;
  private profilingEnabled = false;
  private profiledDbName: string | null = null;

  public constructor(private readonly deps: MonitoringEngineDependencies) {}

  public async start(): Promise<void> {
    await this.ensureProfilingEnabled();
    await this.tick();
    this.timer = setInterval(() => {
      void this.tick();
    }, this.deps.config.pollingMs);
  }

  public stop(): void {
    if (!this.timer) return;
    clearInterval(this.timer);
    this.timer = null;
  }

  private async tick(): Promise<void> {
    const now = new Date().toISOString();
    const previous = this.deps.store.getLatestMetric();
    const liveSnapshot = await this.deps.mongo.collectSnapshot();

    let nextPoint: MetricPoint;
    let nextStatus: Omit<StatusResponse, "generatedAt">;

    if (liveSnapshot) {
      await this.ensureProfilingEnabled();

      const estimatedSlowMs = Number(
        (
          (previous?.slowQueryAvgMs ?? 120) +
          (Math.random() * 16 - 8)
        ).toFixed(2)
      );

      nextPoint = {
        timestamp: now,
        slowQueryAvgMs: Math.max(40, estimatedSlowMs),
        opsPerSec: liveSnapshot.opsPerSec,
        queryVolume: liveSnapshot.queryVolume,
        authFailures: previous?.authFailures ? Math.max(0, previous.authFailures - 0.4) : 0,
        storageSizeMb: liveSnapshot.totalStorageMb
      };

      nextStatus = {
        mode: "live",
        connection: this.deps.mongo.getConnectionStatus(),
        uptimeSec: liveSnapshot.uptimeSec,
        databases: liveSnapshot.databases,
        currentOperations: liveSnapshot.currentOperations
      };

      // Collect real logs from MongoDB
      const client = this.deps.mongo.getClient();
      if (client) {
        const dbName = this.deps.mongo.getDatabaseName();
        const realLogs = await collectAllRealLogs(
          { client, dbName, slowQueryThresholdMs: this.deps.config.profilingSlowMs },
          this.deps.config.pollingMs * 2
        );
        if (realLogs.length > 0) {
          this.deps.store.addLogs(realLogs);
        }
      }
    } else {
      const simulated = createSimulationMetric(now, previous);
      nextPoint = simulated.point;
      this.deps.store.addLogs(
        generateSimulatedLogs({
          timestamp: now,
          slowQueryAvgMs: nextPoint.slowQueryAvgMs,
          authFailures: nextPoint.authFailures,
          hints: simulated.hints
        })
      );

      nextStatus = {
        mode: "simulation",
        connection: this.deps.mongo.getConnectionStatus(),
        uptimeSec: (previous ? this.deps.config.pollingMs / 1000 : 0) + this.deps.store.getStatus().uptimeSec,
        databases: buildSimulationDatabases(nextPoint.storageSizeMb),
        currentOperations: Math.round(nextPoint.opsPerSec * 0.4)
      };
    }

    this.deps.store.setStatus(nextStatus);
    this.deps.store.addMetric(nextPoint, this.deps.config.metricRetentionMinutes);

    const anomalyWindow = Math.max(this.deps.config.baselineWindowMinutes * 2, 30);
    const alerts = detectMetricAnomalies(this.deps.store.getMetricPoints(anomalyWindow));
    this.deps.store.refreshAnomalies(alerts);
  }

  private async ensureProfilingEnabled(): Promise<void> {
    const client = this.deps.mongo.getClient();
    if (!client) {
      this.profilingEnabled = false;
      this.profiledDbName = null;
      return;
    }

    const currentDbName = this.deps.mongo.getDatabaseName();
    if (this.profilingEnabled && this.profiledDbName === currentDbName) {
      return;
    }

    this.profilingEnabled = await enableProfiling(
      client,
      currentDbName,
      this.deps.config.profilingSlowMs
    );

    this.profiledDbName = this.profilingEnabled ? currentDbName : null;
  }
}
