import { randomUUID } from "node:crypto";
import {
  testScenarioSchema,
  type LogEvent,
  type MetricPoint,
  type TestScenario,
  type TestScenarioResponse
} from "@mongoguard/shared";
import { Router } from "express";
import type { AppConfig } from "../config.js";
import { detectMetricAnomalies } from "../anomaly/detector.js";
import { generateSimulatedLogs } from "../logs/simulator.js";
import { InMemoryStore } from "../state/store.js";

const randomRange = (min: number, max: number): number => min + Math.random() * (max - min);

const scenarioHints = (scenario: TestScenario) => ({
  slowSpike: scenario === "slow_query_spike" || scenario === "mixed",
  authBurst: scenario === "auth_failure_burst" || scenario === "mixed",
  volumeSpike: scenario === "query_volume_spike" || scenario === "mixed"
});

const baselinePoint = (timestamp: string, index: number): MetricPoint => ({
  timestamp,
  slowQueryAvgMs: Number(randomRange(95, 170).toFixed(2)),
  opsPerSec: Number(randomRange(70, 130).toFixed(2)),
  queryVolume: Number(randomRange(150, 260).toFixed(2)),
  authFailures: Number(randomRange(0, 1.4).toFixed(2)),
  storageSizeMb: Number((480 + index * 0.22 + randomRange(0, 0.15)).toFixed(2))
});

const spikePoint = (
  timestamp: string,
  scenario: TestScenario,
  intensity: number,
  seedStorage: number
): MetricPoint => {
  const next: MetricPoint = {
    timestamp,
    slowQueryAvgMs: Number(randomRange(120, 180).toFixed(2)),
    opsPerSec: Number(randomRange(90, 140).toFixed(2)),
    queryVolume: Number(randomRange(180, 280).toFixed(2)),
    authFailures: Number(randomRange(0.1, 1.6).toFixed(2)),
    storageSizeMb: Number((seedStorage + randomRange(0.02, 0.25)).toFixed(2))
  };

  if (scenario === "slow_query_spike" || scenario === "mixed") {
    next.slowQueryAvgMs = Number((900 + intensity * 320 + randomRange(120, 360)).toFixed(2));
  }

  if (scenario === "auth_failure_burst" || scenario === "mixed") {
    next.authFailures = Number((6 + intensity * 2.5 + randomRange(1.5, 3.5)).toFixed(2));
  }

  if (scenario === "query_volume_spike" || scenario === "mixed") {
    next.opsPerSec = Number((210 + intensity * 60 + randomRange(25, 85)).toFixed(2));
    next.queryVolume = Number((420 + intensity * 140 + randomRange(80, 180)).toFixed(2));
  }

  return next;
};

const syntheticTrafficLog = (timestamp: string, scenario: TestScenario): LogEvent => ({
  id: randomUUID(),
  timestamp,
  type: scenario === "auth_failure_burst" ? "auth_failure" : "error",
  severity: scenario === "mixed" ? "critical" : "warning",
  message:
    scenario === "auth_failure_burst"
      ? "Test scenario: injected authentication failures for dashboard verification."
      : "Test scenario: injected traffic burst event for dashboard verification."
});

export const createTestingRouter = (
  store: InMemoryStore,
  config: AppConfig
): Router => {
  const router = Router();

  router.post("/scenario", (request, response) => {
    const parsed = testScenarioSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        error: "Invalid scenario payload",
        details: parsed.error.flatten()
      });
      return;
    }

    const scenario = parsed.data.scenario;
    const intensity = parsed.data.intensity;

    const baselineSamples = 15;
    const spikeSamples = 3;
    const totalSamples = baselineSamples + spikeSamples;
    const startMs = Date.now() - totalSamples * config.pollingMs;

    const metrics: MetricPoint[] = [];
    for (let index = 0; index < baselineSamples; index += 1) {
      const timestamp = new Date(startMs + index * config.pollingMs).toISOString();
      metrics.push(baselinePoint(timestamp, index));
    }

    let seedStorage = metrics.at(-1)?.storageSizeMb ?? 500;
    for (let index = 0; index < spikeSamples; index += 1) {
      const timestamp = new Date(
        startMs + (baselineSamples + index) * config.pollingMs
      ).toISOString();
      const point = spikePoint(timestamp, scenario, intensity, seedStorage);
      seedStorage = point.storageSizeMb;
      metrics.push(point);
    }

    const logs: LogEvent[] = [];
    for (const point of metrics.slice(-spikeSamples)) {
      logs.push(
        ...generateSimulatedLogs({
          timestamp: point.timestamp,
          slowQueryAvgMs: point.slowQueryAvgMs,
          authFailures: point.authFailures,
          hints: scenarioHints(scenario)
        }),
        syntheticTrafficLog(point.timestamp, scenario)
      );
    }

    for (const point of metrics) {
      store.addMetric(point, config.metricRetentionMinutes);
    }
    store.addLogs(logs);

    const anomalyWindow = Math.max(config.baselineWindowMinutes * 2, 30);
    const alerts = detectMetricAnomalies(store.getMetricPoints(anomalyWindow));
    store.refreshAnomalies(alerts);

    const payload: TestScenarioResponse = {
      generatedAt: new Date().toISOString(),
      scenario,
      intensity,
      insertedMetrics: metrics.length,
      insertedLogs: logs.length,
      anomaliesTriggered: alerts.length
    };

    response.json(payload);
  });

  return router;
};
