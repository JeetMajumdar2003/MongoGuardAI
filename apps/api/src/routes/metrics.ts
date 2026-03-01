import { metricsQuerySchema } from "@mongoguard/shared";
import { Router } from "express";
import { InMemoryStore } from "../state/store.js";

export const createMetricsRouter = (store: InMemoryStore): Router => {
  const router = Router();

  router.get("/", (request, response) => {
    const parsed = metricsQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json({
        error: "Invalid query params",
        details: parsed.error.flatten()
      });
      return;
    }

    response.json(store.getMetricsResponse(parsed.data.windowMinutes));
  });

  return router;
};