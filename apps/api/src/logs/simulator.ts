import { randomUUID } from "node:crypto";
import type { LogEvent } from "@mongoguard/shared";
import type { SimulationHints } from "../metrics/simulator.js";

const collections = ["orders", "users", "payments", "inventory", "events"];
const users = ["appUser", "analyticsSvc", "batchJob", "readonlyClient"];
const ips = ["10.0.1.5", "10.0.1.11", "10.0.2.7", "10.0.3.19", "10.0.4.3"];

const randomFrom = <T>(items: T[]): T => items[Math.floor(Math.random() * items.length)] as T;

interface SimulatedLogsInput {
  timestamp: string;
  slowQueryAvgMs: number;
  authFailures: number;
  hints: SimulationHints;
}

const buildLog = (event: Omit<LogEvent, "id">): LogEvent => ({
  id: randomUUID(),
  ...event
});

export const generateSimulatedLogs = (input: SimulatedLogsInput): LogEvent[] => {
  const events: LogEvent[] = [];

  if (input.hints.slowSpike || input.slowQueryAvgMs > 700) {
    const samples = input.hints.slowSpike ? 3 : 1;
    for (let index = 0; index < samples; index += 1) {
      const durationMs = Number((input.slowQueryAvgMs * (0.8 + Math.random() * 0.7)).toFixed(0));
      events.push(
        buildLog({
          timestamp: input.timestamp,
          type: "slow_query",
          collection: randomFrom(collections),
          durationMs,
          user: randomFrom(users),
          ip: randomFrom(ips),
          severity: durationMs > 1800 ? "critical" : "warning",
          message: `Slow query detected (${durationMs}ms).`
        })
      );
    }
  }

  const authCount = Math.max(0, Math.round(input.authFailures));
  for (let index = 0; index < authCount; index += 1) {
    events.push(
      buildLog({
        timestamp: input.timestamp,
        type: "auth_failure",
        user: randomFrom(users),
        ip: randomFrom(ips),
        severity: authCount >= 8 ? "critical" : "warning",
        message: "Authentication failed for provided credentials."
      })
    );
  }

  if (Math.random() < 0.08) {
    events.push(
      buildLog({
        timestamp: input.timestamp,
        type: "error",
        collection: randomFrom(collections),
        severity: "warning",
        message: "Transient network timeout while processing operation."
      })
    );
  }

  return events;
};