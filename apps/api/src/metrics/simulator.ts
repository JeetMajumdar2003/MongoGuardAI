import type { MetricPoint } from "@mongoguard/shared";

export interface SimulationHints {
  slowSpike: boolean;
  authBurst: boolean;
  volumeSpike: boolean;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

const randomRange = (min: number, max: number): number => min + Math.random() * (max - min);

export const createSimulationMetric = (
  timestamp: string,
  previous?: MetricPoint
): { point: MetricPoint; hints: SimulationHints } => {
  const slowSpike = Math.random() < 0.08;
  const authBurst = Math.random() < 0.06;
  const volumeSpike = Math.random() < 0.1;

  const nextSlowBase = previous ? previous.slowQueryAvgMs + randomRange(-15, 15) : randomRange(90, 180);
  const nextOpsBase = previous ? previous.opsPerSec + randomRange(-8, 8) : randomRange(60, 120);
  const nextVolumeBase = previous
    ? previous.queryVolume + randomRange(-15, 20)
    : randomRange(150, 280);
  const nextStorage = previous ? previous.storageSizeMb + randomRange(0.05, 0.4) : randomRange(128, 300);

  const point: MetricPoint = {
    timestamp,
    slowQueryAvgMs: Number(
      clamp(slowSpike ? randomRange(1300, 2600) : nextSlowBase, 40, 3000).toFixed(2)
    ),
    opsPerSec: Number(clamp(volumeSpike ? randomRange(220, 520) : nextOpsBase, 10, 700).toFixed(2)),
    queryVolume: Number(clamp(volumeSpike ? randomRange(420, 880) : nextVolumeBase, 40, 1200).toFixed(2)),
    authFailures: Number(clamp(authBurst ? randomRange(8, 20) : randomRange(0, 2), 0, 30).toFixed(2)),
    storageSizeMb: Number(clamp(nextStorage, 50, 20_000).toFixed(2))
  };

  return {
    point,
    hints: {
      slowSpike,
      authBurst,
      volumeSpike
    }
  };
};