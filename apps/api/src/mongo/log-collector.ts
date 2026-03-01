/**
 * Real MongoDB Log Collector
 *
 * Collects logs from a live MongoDB instance via:
 * 1. `db.adminCommand({ getLog: "global" })` — recent server log lines
 * 2. `system.profile` collection — slow query profiling data
 * 3. `currentOp` — currently running operations
 *
 * This gives real observability from just a connection URI.
 */

import { randomUUID } from "node:crypto";
import { MongoClient, type Db } from "mongodb";
import type { LogEvent } from "@mongoguard/shared";

interface LogCollectorOptions {
  client: MongoClient;
  dbName: string;
  slowQueryThresholdMs: number;
}

/**
 * Parse a MongoDB `getLog` line into a structured LogEvent.
 * Lines look like: `{"t":{"$date":"..."},"s":"I","c":"ACCESS","id":...,"ctx":"...","msg":"..."}`
 */
const parseLogLine = (raw: string, seenIds: Set<string>): LogEvent | null => {
  try {
    const parsed = JSON.parse(raw);

    // Determine type from component
    const component: string = parsed.c ?? "";
    const severity: string = parsed.s ?? "I";
    const message: string = parsed.msg ?? raw;
    const timestamp: string = parsed.t?.$date ?? new Date().toISOString();
    const attr = parsed.attr ?? {};

    let type: "slow_query" | "auth_failure" | "error";
    let durationMs: number | undefined;
    let collection: string | undefined;
    let user: string | undefined;
    let ip: string | undefined;
    let logSeverity: "info" | "warning" | "critical";

    if (component === "ACCESS" || message.toLowerCase().includes("authentication failed") || message.toLowerCase().includes("auth")) {
      type = "auth_failure";
      user = attr.principalName ?? attr.user ?? undefined;
      ip = attr.client ?? attr.remote ?? undefined;
      logSeverity = severity === "E" ? "critical" : "warning";
    } else if (
      component === "COMMAND" &&
      (attr.durationMillis > 100 || message.toLowerCase().includes("slow"))
    ) {
      type = "slow_query";
      durationMs = attr.durationMillis ?? undefined;
      collection = attr.ns ?? attr.command?.find ?? undefined;
      logSeverity = (durationMs ?? 0) > 1000 ? "critical" : "warning";
    } else if (severity === "E" || severity === "F") {
      type = "error";
      logSeverity = severity === "F" ? "critical" : "warning";
    } else {
      // Skip informational logs that don't match our 3 categories
      return null;
    }

    const id = randomUUID();
    if (seenIds.has(message + timestamp)) return null;
    seenIds.add(message + timestamp);

    return {
      id,
      timestamp,
      type,
      collection,
      durationMs,
      user,
      ip,
      message: message.substring(0, 500),
      severity: logSeverity,
    };
  } catch {
    return null;
  }
};

/**
 * Collect logs from `db.adminCommand({ getLog: "global" })`.
 * Returns structured log events for our 3 categories.
 */
export const collectServerLogs = async (
  client: MongoClient,
  _dbName: string,
  maxEvents = 50,
): Promise<LogEvent[]> => {
  try {
    const adminDb = client.db("admin");
    const result = await adminDb.command({ getLog: "global" });
    const logLines: string[] = result.log ?? [];

    const events: LogEvent[] = [];
    const seenIds = new Set<string>();

    // Process most recent lines first
    for (let i = logLines.length - 1; i >= 0 && events.length < maxEvents; i--) {
      const event = parseLogLine(logLines[i]!, seenIds);
      if (event) events.push(event);
    }

    return events;
  } catch (error) {
    console.warn("[log-collector] getLog command failed:", (error as Error).message);
    return [];
  }
};

/**
 * Enable profiling on a database to capture slow queries.
 * Level 1 = log slow operations (above threshold).
 * Level 2 = log all operations.
 */
export const enableProfiling = async (
  client: MongoClient,
  dbName: string,
  slowMs = 100,
): Promise<boolean> => {
  try {
    const db = client.db(dbName);
    await db.command({ profile: 1, slowms: slowMs });
    console.log(`[log-collector] Profiling enabled on "${dbName}" (slowms: ${slowMs})`);
    return true;
  } catch (error) {
    console.warn("[log-collector] Failed to enable profiling:", (error as Error).message);
    return false;
  }
};

/**
 * Read slow query data from the `system.profile` collection.
 * This captures actual query execution data with timing.
 */
export const collectProfileData = async (
  client: MongoClient,
  dbName: string,
  sinceMs = 60_000,
  maxEvents = 30,
): Promise<LogEvent[]> => {
  try {
    const db: Db = client.db(dbName);
    const cutoff = new Date(Date.now() - sinceMs);

    const profiles = await db
      .collection("system.profile")
      .find({ ts: { $gte: cutoff } })
      .sort({ ts: -1 })
      .limit(maxEvents)
      .toArray();

    return profiles.map((doc) => ({
      id: randomUUID(),
      timestamp: (doc.ts as Date)?.toISOString?.() ?? new Date().toISOString(),
      type: "slow_query" as const,
      collection: String(doc.ns ?? "unknown"),
      durationMs: Number(doc.millis ?? 0),
      user: doc.user ?? undefined,
      ip: doc.client ?? undefined,
      message: `Slow ${doc.op ?? "query"} on ${doc.ns ?? "unknown"} (${doc.millis ?? 0}ms)`,
      severity: (doc.millis ?? 0) > 1000 ? ("critical" as const) : ("warning" as const),
    }));
  } catch (error) {
    console.warn("[log-collector] Profile collection read failed:", (error as Error).message);
    return [];
  }
};

/**
 * Collect currently running operations for live monitoring.
 */
export const collectCurrentOps = async (
  client: MongoClient,
): Promise<LogEvent[]> => {
  try {
    const adminDb = client.db("admin");
    const result = await adminDb.command({
      currentOp: 1,
      active: true,
      secs_running: { $gt: 1 },
    });

    const ops: Array<Record<string, unknown>> = result.inprog ?? [];
    return ops.slice(0, 10).map((op) => ({
      id: randomUUID(),
      timestamp: new Date().toISOString(),
      type: "slow_query" as const,
      collection: String(op.ns ?? "unknown"),
      durationMs: Number((op.secs_running as number ?? 0) * 1000),
      user: undefined,
      ip: String(op.client ?? ""),
      message: `Active op running for ${op.secs_running ?? 0}s on ${op.ns ?? "unknown"}`,
      severity: ((op.secs_running as number ?? 0) > 5 ? "critical" : "warning") as "critical" | "warning",
    }));
  } catch (error) {
    console.warn("[log-collector] currentOp failed:", (error as Error).message);
    return [];
  }
};

/**
 * Aggregate all real log sources into a single array of LogEvents.
 */
export const collectAllRealLogs = async (
  opts: LogCollectorOptions,
  sinceMs = 60_000,
): Promise<LogEvent[]> => {
  const [serverLogs, profileLogs, currentOps] = await Promise.all([
    collectServerLogs(opts.client, opts.dbName),
    collectProfileData(opts.client, opts.dbName, sinceMs),
    collectCurrentOps(opts.client),
  ]);

  // Deduplicate by combining and sorting by timestamp
  const all = [...serverLogs, ...profileLogs, ...currentOps];
  all.sort((a, b) => b.timestamp.localeCompare(a.timestamp));

  return all.slice(0, 100);
};
