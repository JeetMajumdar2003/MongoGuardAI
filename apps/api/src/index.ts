import cors from "cors";
import express from "express";
import { setServers } from "node:dns";
import { config } from "./config.js";
import { MongoConnectionManager } from "./mongo/client.js";
import { createAiContextRouter } from "./routes/ai-context.js";
import { createAnomaliesRouter } from "./routes/anomalies.js";
import { createAuthRouter } from "./routes/auth.js";
import { createChatRouter } from "./routes/chat.js";
import { createConnectionRouter } from "./routes/connection.js";
import { createInventoryRouter } from "./routes/inventory.js";
import { createLogsRouter } from "./routes/logs.js";
import { createMetricsRouter } from "./routes/metrics.js";
import { createStatusRouter } from "./routes/status.js";
import { createTestingRouter } from "./routes/testing.js";
import { MonitoringEngine } from "./services/monitoring-engine.js";
import { InMemoryStore } from "./state/store.js";

const mongoDnsServers = process.env.MONGODB_DNS_SERVERS?.split(",")
  .map((entry) => entry.trim())
  .filter(Boolean);

if (mongoDnsServers?.length) {
  try {
    setServers(mongoDnsServers);
    // eslint-disable-next-line no-console
    console.log(
      `[api] Using custom DNS resolvers for MongoDB SRV: ${mongoDnsServers.join(", ")}`
    );
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn(
      `[api] Could not apply MONGODB_DNS_SERVERS: ${(error as Error).message}`
    );
  }
}

const app = express();
const corsAllowedOrigins = (process.env.CORS_ALLOWED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin: corsAllowedOrigins.length ? corsAllowedOrigins : true
  })
);
app.use(express.json({ limit: "1mb" }));

const store = new InMemoryStore();
const mongo = new MongoConnectionManager(config);
await mongo.connect();

const engine = new MonitoringEngine({
  config,
  store,
  mongo
});

await engine.start();

app.get("/", (_request, response) => {
  response.json({
    name: "MongoGuard AI API",
    status: "ok",
    generatedAt: new Date().toISOString(),
    endpoints: [
      "/auth/login",
      "/auth/verify",
      "/connection",
      "/status",
      "/metrics",
      "/logs",
      "/anomalies",
      "/mongo/inventory",
      "/ai/context",
      "/ai/chat",
      "/testing/scenario"
    ]
  });
});

app.use("/auth", createAuthRouter());
app.use("/connection", createConnectionRouter(mongo));
app.use("/status", createStatusRouter(store));
app.use("/metrics", createMetricsRouter(store));
app.use("/logs", createLogsRouter(store));
app.use("/anomalies", createAnomaliesRouter(store));
app.use("/mongo/inventory", createInventoryRouter(mongo));
app.use("/ai/context", createAiContextRouter(store));
app.use("/ai/chat", createChatRouter(store));
app.use("/testing", createTestingRouter(store, config));

app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  // eslint-disable-next-line no-console
  console.error("Unhandled API error", error);
  response.status(500).json({
    error: "internal_server_error",
    message: "Unexpected server error"
  });
});

const server = app.listen(config.port, () => {
  // eslint-disable-next-line no-console
  console.log(`[api] MongoGuard API running on http://localhost:${config.port}`);
});

const shutdown = async () => {
  // eslint-disable-next-line no-console
  console.log("[api] Shutting down gracefully...");
  engine.stop();
  await mongo.disconnect();
  server.close(() => {
    process.exit(0);
  });
};

process.on("SIGINT", () => {
  void shutdown();
});

process.on("SIGTERM", () => {
  void shutdown();
});
