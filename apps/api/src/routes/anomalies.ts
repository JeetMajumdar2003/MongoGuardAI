import { anomaliesQuerySchema } from "@mongoguard/shared";
import { Router } from "express";
import { InMemoryStore } from "../state/store.js";

export const createAnomaliesRouter = (store: InMemoryStore): Router => {
  const router = Router();

  router.get("/", (request, response) => {
    const parsed = anomaliesQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json({
        error: "Invalid query params",
        details: parsed.error.flatten()
      });
      return;
    }

    response.json(
      store.getAnomaliesResponse({
        activeOnly: parsed.data.activeOnly,
        limit: parsed.data.limit
      })
    );
  });

  return router;
};