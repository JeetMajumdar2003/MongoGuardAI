import {
  connectionConfigSchema,
  type ConnectionConfigResponse
} from "@mongoguard/shared";
import { Router } from "express";
import { MongoConnectionManager } from "../mongo/client.js";

const maskMongoUri = (uri: string): string => {
  try {
    const parsed = new URL(uri);
    if (parsed.username) {
      parsed.username =
        parsed.username.length <= 2
          ? "***"
          : `${parsed.username.slice(0, 2)}***`;
    }
    if (parsed.password) {
      parsed.password = "******";
    }
    return parsed.toString();
  } catch {
    const atIndex = uri.lastIndexOf("@");
    if (atIndex < 0) {
      return "mongodb://******";
    }
    return `mongodb://******${uri.slice(atIndex)}`;
  }
};

const buildConnectionResponse = (
  mongo: MongoConnectionManager
): ConnectionConfigResponse => {
  const runtime = mongo.getRuntimeConfig();
  return {
    generatedAt: new Date().toISOString(),
    settings: {
      mongoDbName: runtime.mongoDbName,
      mongoConnector: runtime.mongoConnector,
      simulationMode: runtime.simulationMode,
      hasMongoUri: Boolean(runtime.mongoUri),
      mongoUriMasked: runtime.mongoUri ? maskMongoUri(runtime.mongoUri) : null
    },
    connection: mongo.getConnectionStatus()
  };
};

export const createConnectionRouter = (mongo: MongoConnectionManager): Router => {
  const router = Router();

  router.get("/", (_request, response) => {
    response.json(buildConnectionResponse(mongo));
  });

  router.post("/", async (request, response) => {
    const parsed = connectionConfigSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({
        error: "Invalid connection payload",
        details: parsed.error.flatten()
      });
      return;
    }

    await mongo.applyRuntimeConfig({
      mongoUri: parsed.data.mongoUri,
      mongoDbName: parsed.data.mongoDbName ?? mongo.getDatabaseName(),
      mongoConnector: "uri",
      simulationMode: false
    });

    const payload = buildConnectionResponse(mongo);
    if (!payload.connection.connected) {
      response.status(400).json(payload);
      return;
    }

    response.json(payload);
  });

  router.delete("/", async (_request, response) => {
    const runtime = mongo.getRuntimeConfig();
    await mongo.applyRuntimeConfig({
      mongoUri: "",
      mongoDbName: runtime.mongoDbName,
      mongoConnector: "none",
      simulationMode: true
    });

    response.json(buildConnectionResponse(mongo));
  });

  return router;
};
