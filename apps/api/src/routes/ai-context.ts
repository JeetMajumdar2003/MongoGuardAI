import { metricsQuerySchema } from "@mongoguard/shared";
import { Router } from "express";
import { InMemoryStore } from "../state/store.js";

export const createAiContextRouter = (store: InMemoryStore): Router => {
  const router = Router();

  router.get("/", (request, response) => {
    const parsed = metricsQuerySchema.safeParse(request.query);
    const windowMinutes = parsed.success ? parsed.data.windowMinutes : 15;
    response.json(store.getAIContext(windowMinutes));
  });

  return router;
};