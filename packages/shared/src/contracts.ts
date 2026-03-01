import { z } from "zod";

export type AppMode = "simulation" | "live";
export type Severity = "low" | "medium" | "high";
export type ConnectionState = "connected" | "degraded" | "disconnected";

export interface DatabaseStatus {
  name: string;
  collections: number;
  documents: number;
  storageSizeMb: number;
  indexCount: number;
}

export interface CollectionStatus {
  name: string;
  documents: number;
  storageSizeMb: number;
  indexCount: number;
}

export interface DatabaseInventoryItem extends DatabaseStatus {
  collectionsDetail: CollectionStatus[];
}

export interface ConnectionStatus {
  connected: boolean;
  state: ConnectionState;
  message?: string;
}

export interface StatusResponse {
  generatedAt: string;
  mode: AppMode;
  connection: ConnectionStatus;
  uptimeSec: number;
  databases: DatabaseStatus[];
  currentOperations: number;
}

export interface MetricPoint {
  timestamp: string;
  slowQueryAvgMs: number;
  opsPerSec: number;
  queryVolume: number;
  authFailures: number;
  storageSizeMb: number;
}

export interface MetricsSummary {
  avgSlowQueryMs: number;
  peakSlowQueryMs: number;
  avgOpsPerSec: number;
  totalQueries: number;
  totalAuthFailures: number;
  latestStorageMb: number;
}

export interface MetricsResponse {
  generatedAt: string;
  windowMinutes: number;
  points: MetricPoint[];
  summary: MetricsSummary;
}

export interface MongoInventoryResponse {
  generatedAt: string;
  connection: ConnectionStatus;
  databases: DatabaseInventoryItem[];
}

export const logEventTypeSchema = z.enum(["slow_query", "auth_failure", "error"]);
export type LogEventType = z.infer<typeof logEventTypeSchema>;

export const logSeveritySchema = z.enum(["info", "warning", "critical"]);
export type LogSeverity = z.infer<typeof logSeveritySchema>;

export const logEventSchema = z.object({
  id: z.string(),
  timestamp: z.string(),
  type: logEventTypeSchema,
  collection: z.string().optional(),
  durationMs: z.number().optional(),
  user: z.string().optional(),
  ip: z.string().optional(),
  message: z.string(),
  severity: logSeveritySchema
});
export type LogEvent = z.infer<typeof logEventSchema>;

export interface LogsResponse {
  generatedAt: string;
  total: number;
  events: LogEvent[];
}

export const anomalyTypeSchema = z.enum([
  "slow_query_spike",
  "auth_failure_burst",
  "query_volume_spike"
]);
export type AnomalyType = z.infer<typeof anomalyTypeSchema>;

export const anomalyAlertSchema = z.object({
  id: z.string(),
  anomaly: anomalyTypeSchema,
  severity: z.enum(["low", "medium", "high"]),
  baseline: z.string(),
  observed: z.string(),
  confidence: z.number().min(0).max(1),
  evidence: z.array(z.string()),
  createdAt: z.string(),
  active: z.boolean()
});
export type AnomalyAlert = z.infer<typeof anomalyAlertSchema>;

export interface AnomaliesResponse {
  generatedAt: string;
  total: number;
  alerts: AnomalyAlert[];
}

export interface AIContextResponse {
  generatedAt: string;
  status: StatusResponse;
  metricsSummary: MetricsSummary;
  recentLogs: LogEvent[];
  activeAnomalies: AnomalyAlert[];
}

export const chatHistoryMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  text: z.string().min(1).max(4000)
});
export type ChatHistoryMessage = z.infer<typeof chatHistoryMessageSchema>;

export const chatRequestSchema = z.object({
  question: z.string().min(3).max(2000),
  contextHints: z.array(z.string().max(250)).max(10).optional(),
  history: z.array(chatHistoryMessageSchema).max(16).optional(),
  windowMinutes: z.number().int().min(5).max(240).optional()
});
export type ChatRequest = z.infer<typeof chatRequestSchema>;

export interface ChatResponse {
  generatedAt: string;
  grounded: boolean;
  answer: string;
  evidence: string[];
  suggestedActions: string[];
  model?: string;
}

const integerFromQuery = (fallback: number, min: number, max: number) =>
  z.preprocess(
    (value) => {
      if (value === undefined || value === null || value === "") {
        return fallback;
      }
      return Number(value);
    },
    z.number().int().min(min).max(max)
  );

export const metricsQuerySchema = z.object({
  windowMinutes: integerFromQuery(60, 5, 240)
});

export const logsQuerySchema = z.object({
  type: logEventTypeSchema.optional(),
  limit: integerFromQuery(100, 1, 500)
});

export const anomaliesQuerySchema = z.object({
  activeOnly: z.preprocess(
    (value) => {
      if (value === undefined || value === null || value === "") {
        return false;
      }
      if (typeof value === "boolean") {
        return value;
      }
      if (typeof value === "string") {
        return value.toLowerCase() === "true";
      }
      return false;
    },
    z.boolean()
  ),
  limit: integerFromQuery(50, 1, 300)
});

export const connectionConfigSchema = z.object({
  mongoUri: z
    .string()
    .trim()
    .min(1)
    .refine(
      (value) => value.startsWith("mongodb://") || value.startsWith("mongodb+srv://"),
      "MongoDB URI must start with mongodb:// or mongodb+srv://"
    ),
  mongoDbName: z.string().trim().min(1).max(120).optional()
});
export type ConnectionConfigRequest = z.infer<typeof connectionConfigSchema>;

export interface ConnectionConfigResponse {
  generatedAt: string;
  settings: {
    mongoDbName: string;
    mongoConnector: "uri" | "direct" | "none";
    simulationMode: boolean;
    hasMongoUri: boolean;
    mongoUriMasked: string | null;
  };
  connection: ConnectionStatus;
}

export const testScenarioSchema = z.object({
  scenario: z
    .enum(["slow_query_spike", "auth_failure_burst", "query_volume_spike", "mixed"])
    .default("mixed"),
  intensity: z.number().int().min(1).max(5).default(3)
});
export type TestScenarioRequest = z.infer<typeof testScenarioSchema>;
export type TestScenario = TestScenarioRequest["scenario"];

export interface TestScenarioResponse {
  generatedAt: string;
  scenario: TestScenario;
  intensity: number;
  insertedMetrics: number;
  insertedLogs: number;
  anomaliesTriggered: number;
}
