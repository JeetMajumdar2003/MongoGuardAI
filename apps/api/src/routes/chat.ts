import { chatRequestSchema } from "@mongoguard/shared";
import { Router } from "express";
import { generateGroundedAnswer } from "../services/chat-explainer.js";
import { InMemoryStore } from "../state/store.js";

export const createChatRouter = (store: InMemoryStore): Router => {
  const router = Router();

  router.post("/", async (request, response) => {
    const parsed = chatRequestSchema.safeParse(request.body);

    if (!parsed.success) {
      response.status(400).json({
        error: "Invalid chat request",
        details: parsed.error.flatten()
      });
      return;
    }

    const context = store.getAIContext(parsed.data.windowMinutes ?? 30);
    const answer = await generateGroundedAnswer(
      parsed.data.question,
      context,
      parsed.data.contextHints ?? [],
      parsed.data.history ?? []
    );

    response.json(answer);
  });

  return router;
};
