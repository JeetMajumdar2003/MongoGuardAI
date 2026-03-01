import dotenv from "dotenv";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);
const apiEnvPath = path.resolve(currentDir, "../.env");

// Load apps/api/.env first (works for both src and dist runtime locations), then fallback to cwd .env.
dotenv.config({ path: apiEnvPath });
dotenv.config();

export interface AppConfig {
  port: number;
  mongoUri: string;
  mongoDbName: string;
  mongoConnector: "uri" | "direct" | "none";
  simulationMode: boolean;
  pollingMs: number;
  baselineWindowMinutes: number;
  metricRetentionMinutes: number;
  jwtSecret: string;
  authUsername: string;
  authPassword: string;
  profilingSlowMs: number;
}

const toNumber = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const toBoolean = (value: string | undefined): boolean | undefined => {
  if (value === undefined) return undefined;
  const normalized = value.trim().toLowerCase();
  if (normalized === "true") return true;
  if (normalized === "false") return false;
  return undefined;
};

const normalizeConnectorMode = (value: string | undefined): "auto" | "uri" | "direct" => {
  const normalized = value?.trim().toLowerCase();
  if (normalized === "uri" || normalized === "direct") {
    return normalized;
  }
  return "auto";
};

const appendExtraMongoParams = (target: URLSearchParams, rawParams: string | undefined): void => {
  if (!rawParams) return;

  for (const part of rawParams.split("&")) {
    const trimmed = part.trim();
    if (!trimmed) continue;

    const [rawKey, rawValue = ""] = trimmed.split("=");
    const key = rawKey?.trim();
    if (!key) continue;
    target.set(key, rawValue.trim());
  }
};

const buildDirectMongoUri = (dbName: string): string => {
  const rawHost = process.env.MONGODB_HOST?.trim();
  if (!rawHost) return "";

  const port = toNumber(process.env.MONGODB_PORT, 27017);
  const hosts = rawHost.includes(":") || rawHost.includes(",") ? rawHost : `${rawHost}:${port}`;

  const username = process.env.MONGODB_USERNAME?.trim();
  const password = process.env.MONGODB_PASSWORD ?? "";
  const authSource = process.env.MONGODB_AUTH_SOURCE?.trim() || "admin";
  const tlsEnabled = toBoolean(process.env.MONGODB_TLS);
  const directParams = process.env.MONGODB_PARAMS?.trim();

  const credentials =
    username && password
      ? `${encodeURIComponent(username)}:${encodeURIComponent(password)}@`
      : "";

  const params = new URLSearchParams();

  if (username && password) {
    params.set("authSource", authSource);
  }
  if (tlsEnabled !== undefined) {
    params.set("tls", String(tlsEnabled));
  }
  appendExtraMongoParams(params, directParams);

  const query = params.toString();
  return `mongodb://${credentials}${hosts}/${dbName}${query ? `?${query}` : ""}`;
};

const dbName = process.env.MONGODB_DB ?? "admin";
const connectorMode = normalizeConnectorMode(process.env.MONGODB_CONNECTOR);
const explicitUri = process.env.MONGODB_URI?.trim() ?? "";
const directUri = buildDirectMongoUri(dbName);

const resolvedConnector = (() => {
  if (connectorMode === "uri") {
    return {
      mongoUri: explicitUri,
      mongoConnector: explicitUri ? ("uri" as const) : ("none" as const)
    };
  }

  if (connectorMode === "direct") {
    return {
      mongoUri: directUri,
      mongoConnector: directUri ? ("direct" as const) : ("none" as const)
    };
  }

  if (explicitUri) {
    return {
      mongoUri: explicitUri,
      mongoConnector: "uri" as const
    };
  }

  if (directUri) {
    return {
      mongoUri: directUri,
      mongoConnector: "direct" as const
    };
  }

  return {
    mongoUri: "",
    mongoConnector: "none" as const
  };
})();

const explicitSimulationMode = toBoolean(process.env.SIMULATION_MODE);
const simulationMode =
  explicitSimulationMode !== undefined
    ? explicitSimulationMode
    : resolvedConnector.mongoConnector === "none";

export const config: AppConfig = {
  port: toNumber(process.env.PORT ?? process.env.API_PORT, 4000),
  mongoUri: resolvedConnector.mongoUri,
  mongoDbName: dbName,
  mongoConnector: resolvedConnector.mongoConnector,
  simulationMode,
  pollingMs: toNumber(process.env.POLLING_MS, 5000),
  baselineWindowMinutes: toNumber(process.env.BASELINE_WINDOW_MINUTES, 15),
  metricRetentionMinutes: toNumber(process.env.METRIC_RETENTION_MINUTES, 60),
  jwtSecret: process.env.JWT_SECRET ?? "mongoguard-dev-secret",
  authUsername: process.env.AUTH_USERNAME ?? "admin",
  authPassword: process.env.AUTH_PASSWORD ?? "admin123",
  profilingSlowMs: toNumber(process.env.PROFILING_SLOW_MS, 100)
};
