import { Router } from "express";
import { InMemoryStore } from "../state/store.js";

export const createStatusRouter = (store: InMemoryStore): Router => {
  const router = Router();

  router.get("/", (_request, response) => {
    response.json(store.getStatus());
  });

  return router;
};