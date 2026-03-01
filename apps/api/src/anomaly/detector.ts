import { randomUUID } from "node:crypto";
import type { AnomalyAlert, Severity } from "@mongoguard/shared";
import type { MetricPoint } from "@mongoguard/shared";

interface Stats {
  mean: number;
  stdDev: number;
}

const average = (values: number[]): number => {
  if (!values.length) return 0;
  return values.reduce((acc, value) => acc + value, 0) / values.length;
};

const stdDev = (values: number[], mean: number): number => {
  if (values.length < 2) return 0;
  const variance = average(values.map((value) => (value - mean) ** 2));
  return Math.sqrt(variance);
};

const getStats = (values: number[]): Stats => {
  const mean = average(values);
  return { mean, stdDev: stdDev(values, mean) };
};

const zScore = (observed: number, stats: Stats): number => {
  if (stats.stdDev === 0) {
    return observed > stats.mean ? 3 : 0;
  }
  return (observed - stats.mean) / stats.stdDev;
};

const toSeverity = (ratio: number): Severity => {
  if (ratio >= 3) return "high";
  if (ratio >= 2) return "medium";
  return "low";
};

const confidenceFromZ = (z: number): number => {
  const confidence = Math.min(0.99, Math.max(0.55, 0.55 + z * 0.12));
  return Number(confidence.toFixed(2));
};

export const detectMetricAnomalies = (points: MetricPoint[]): AnomalyAlert[] => {
  if (points.length < 12) {
    return [];
  }

  const baseline = points.slice(-18, -3);
  const observed = points.slice(-3);
  if (baseline.length < 6 || observed.length < 3) {
    return [];
  }

  const createdAt = new Date().toISOString();
  const alerts: AnomalyAlert[] = [];

  const slowBaselineStats = getStats(baseline.map((item) => item.slowQueryAvgMs));
  const slowObserved = average(observed.map((item) => item.slowQueryAvgMs));
  const slowRatio = slowBaselineStats.mean > 0 ? slowObserved / slowBaselineStats.mean : 0;
  const slowZ = zScore(slowObserved, slowBaselineStats);

  if (slowRatio >= 2 && slowZ >= 2) {
    alerts.push({
      id: randomUUID(),
      anomaly: "slow_query_spike",
      severity: toSeverity(slowRatio),
      baseline: `avg ${slowBaselineStats.mean.toFixed(0)}ms`,
      observed: `avg ${slowObserved.toFixed(0)}ms`,
      confidence: confidenceFromZ(slowZ),
      evidence: [
        `z-score ${slowZ.toFixed(2)} exceeded threshold 2.0`,
        `observed/baseline ratio ${slowRatio.toFixed(2)}x`
      ],
      createdAt,
      active: true
    });
  }

  const authBaselineStats = getStats(baseline.map((item) => item.authFailures));
  const authObserved = average(observed.map((item) => item.authFailures));
  const authRatio = authBaselineStats.mean > 0 ? authObserved / authBaselineStats.mean : authObserved;
  const authZ = zScore(authObserved, authBaselineStats);

  if (authObserved >= 4 && authRatio >= 2 && authZ >= 2) {
    alerts.push({
      id: randomUUID(),
      anomaly: "auth_failure_burst",
      severity: toSeverity(authRatio),
      baseline: `avg ${authBaselineStats.mean.toFixed(1)} failures/sample`,
      observed: `avg ${authObserved.toFixed(1)} failures/sample`,
      confidence: confidenceFromZ(authZ),
      evidence: [
        `z-score ${authZ.toFixed(2)} exceeded threshold 2.0`,
        `authentication failures increased ${authRatio.toFixed(2)}x`
      ],
      createdAt,
      active: true
    });
  }

  const volumeBaselineStats = getStats(baseline.map((item) => item.queryVolume));
  const volumeObserved = average(observed.map((item) => item.queryVolume));
  const volumeRatio = volumeBaselineStats.mean > 0 ? volumeObserved / volumeBaselineStats.mean : 0;
  const volumeZ = zScore(volumeObserved, volumeBaselineStats);

  if (volumeRatio >= 1.8 && volumeZ >= 2) {
    alerts.push({
      id: randomUUID(),
      anomaly: "query_volume_spike",
      severity: toSeverity(volumeRatio),
      baseline: `avg ${volumeBaselineStats.mean.toFixed(0)} queries/sample`,
      observed: `avg ${volumeObserved.toFixed(0)} queries/sample`,
      confidence: confidenceFromZ(volumeZ),
      evidence: [
        `z-score ${volumeZ.toFixed(2)} exceeded threshold 2.0`,
        `query volume increased ${volumeRatio.toFixed(2)}x`
      ],
      createdAt,
      active: true
    });
  }

  return alerts;
};