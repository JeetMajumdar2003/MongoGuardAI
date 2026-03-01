import type { MongoInventoryResponse } from "@mongoguard/shared";
import { Router } from "express";
import { MongoConnectionManager } from "../mongo/client.js";

const normalizeCollectionLimit = (raw: unknown): number => {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return 8;
  return Math.min(Math.max(Math.round(parsed), 1), 25);
};

export const createInventoryRouter = (mongo: MongoConnectionManager): Router => {
  const router = Router();

  router.get("/", async (request, response) => {
    const collectionLimit = normalizeCollectionLimit(request.query.collectionLimit);
    const databases = await mongo.collectDatabaseInventory(collectionLimit);

    const payload: MongoInventoryResponse = {
      generatedAt: new Date().toISOString(),
      connection: mongo.getConnectionStatus(),
      databases: databases ?? []
    };

    response.json(payload);
  });

  return router;
};
