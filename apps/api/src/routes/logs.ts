import { logsQuerySchema } from "@mongoguard/shared";
import { Router } from "express";
import { InMemoryStore } from "../state/store.js";

export const createLogsRouter = (store: InMemoryStore): Router => {
  const router = Router();

  router.get("/", (request, response) => {
    const parsed = logsQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      response.status(400).json({
        error: "Invalid query params",
        details: parsed.error.flatten()
      });
      return;
    }

    response.json(
      store.getLogsResponse({
        type: parsed.data.type,
        limit: parsed.data.limit
      })
    );
  });

  return router;
};