import { GoogleGenerativeAI } from "@google/generative-ai";
import type { AIContextResponse, ChatHistoryMessage, ChatResponse } from "@mongoguard/shared";

const geminiApiKey = process.env.GEMINI_API_KEY?.trim() ?? "";
const configuredModel = process.env.GEMINI_MODEL?.trim() ?? "";
const genAI = geminiApiKey ? new GoogleGenerativeAI(geminiApiKey) : null;

const stripMarkdownFences = (raw: string): string =>
  raw
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

const extractFirstJsonObject = (raw: string): string | null => {
  const cleaned = stripMarkdownFences(raw);
  const match = cleaned.match(/\{[\s\S]*\}/);
  return match?.[0] ?? null;
};

const coerceStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => String(item ?? "").trim())
    .filter((item) => item.length > 0)
    .slice(0, 6);
};

const parseModelResponse = (
  raw: string
): Pick<ChatResponse, "answer" | "evidence" | "suggestedActions"> | null => {
  const payload = extractFirstJsonObject(raw);
  if (!payload) return null;

  try {
    const parsed = JSON.parse(payload) as {
      answer?: unknown;
      evidence?: unknown;
      suggestedActions?: unknown;
    };

    const answer = String(parsed.answer ?? "").trim();
    if (!answer) return null;

    return {
      answer,
      evidence: coerceStringArray(parsed.evidence),
      suggestedActions: coerceStringArray(parsed.suggestedActions)
    };
  } catch {
    return null;
  }
};

const serializeHistory = (history: ChatHistoryMessage[]): string =>
  history
    .slice(-10)
    .map((message) => `${message.role.toUpperCase()}: ${message.text}`)
    .join("\n");

const buildPrompt = (
  question: string,
  context: AIContextResponse,
  contextHints: string[],
  history: ChatHistoryMessage[]
): string => {
  const compactLogs = context.recentLogs.slice(0, 20).map((entry) => ({
    ts: entry.timestamp,
    type: entry.type,
    severity: entry.severity,
    collection: entry.collection ?? null,
    durationMs: entry.durationMs ?? null,
    message: entry.message
  }));

  const compactAlerts = context.activeAnomalies.slice(0, 10).map((alert) => ({
    anomaly: alert.anomaly,
    severity: alert.severity,
    baseline: alert.baseline,
    observed: alert.observed,
    evidence: alert.evidence
  }));

  return `
You are MongoGuard, an assistant for MongoDB observability.

Rules:
1) Use only the data provided below.
2) Never invent metrics, logs, users, or incidents.
3) If data is missing, say exactly what is missing.
4) Keep the answer direct and actionable.

Conversation history:
${serializeHistory(history) || "none"}

Context hints:
${contextHints.join(", ") || "none"}

Current status:
${JSON.stringify(context.status)}

Metrics summary:
${JSON.stringify(context.metricsSummary)}

Active anomalies:
${JSON.stringify(compactAlerts)}

Recent logs:
${JSON.stringify(compactLogs)}

User question:
${question}

Respond as strict JSON only:
{
  "answer": "plain text answer",
  "evidence": ["fact 1", "fact 2"],
  "suggestedActions": ["action 1", "action 2"]
}
`;
};

const buildModelCandidates = (): string[] => {
  const candidates = [
    configuredModel,
    "gemini-3-flash",
    "gemini-3.0-flash",
    "gemini-2.5-flash",
    "gemini-2.0-flash",
    "gemini-1.5-flash"
  ];

  return [...new Set(candidates.map((item) => item.trim()).filter((item) => item.length > 0))];
};

const isModelLookupError = (error: unknown): boolean => {
  const message = (error as Error)?.message?.toLowerCase?.() ?? "";
  return (
    message.includes("not found") ||
    message.includes("unknown model") ||
    message.includes("unsupported model") ||
    message.includes("does not exist") ||
    message.includes("404")
  );
};

const generateWithModelFallback = async (
  prompt: string
): Promise<{ text: string; model: string }> => {
  if (!genAI) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  let lastError: Error | null = null;

  for (const modelName of buildModelCandidates()) {
    try {
      const model = genAI.getGenerativeModel({ model: modelName });
      const result = await model.generateContent(prompt);
      return { text: result.response.text(), model: modelName };
    } catch (error) {
      lastError = error as Error;
      if (isModelLookupError(error)) {
        continue;
      }
      throw error;
    }
  }

  throw lastError ?? new Error("No supported Gemini Flash model was available.");
};

export const generateGroundedAnswer = async (
  question: string,
  context: AIContextResponse,
  contextHints: string[],
  history: ChatHistoryMessage[] = []
): Promise<ChatResponse> => {
  if (!genAI) {
    return {
      answer: "AI provider is not configured. Set GEMINI_API_KEY in apps/api/.env to enable chat responses.",
      evidence: [],
      suggestedActions: ["Set GEMINI_API_KEY and restart the API service."],
      generatedAt: new Date().toISOString(),
      grounded: false
    };
  }

  try {
    const prompt = buildPrompt(question, context, contextHints, history);
    const modelResult = await generateWithModelFallback(prompt);
    const parsed = parseModelResponse(modelResult.text);

    if (parsed) {
      return {
        ...parsed,
        model: modelResult.model,
        generatedAt: new Date().toISOString(),
        grounded: true
      };
    }

    return {
      answer: stripMarkdownFences(modelResult.text).slice(0, 2000),
      evidence: [],
      suggestedActions: [],
      model: modelResult.model,
      generatedAt: new Date().toISOString(),
      grounded: false
    };
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error("Gemini Error:", error);
    return {
      answer: "I encountered an error connecting to my AI backend. Please verify GEMINI_API_KEY and GEMINI_MODEL.",
      evidence: [],
      suggestedActions: [
        "Check GEMINI_API_KEY in apps/api/.env.",
        "Set GEMINI_MODEL to a supported Flash model, then restart the API."
      ],
      generatedAt: new Date().toISOString(),
      grounded: false
    };
  }
};
