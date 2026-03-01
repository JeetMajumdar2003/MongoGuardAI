import type {
  ChatHistoryMessage,
  TestScenario,
  TestScenarioResponse,
  ConnectionConfigResponse,
  AnomaliesResponse,
  ChatResponse,
  LogsResponse,
  MetricsResponse,
  MongoInventoryResponse,
  StatusResponse
} from "@mongoguard/shared";

const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:4000";
const TOKEN_KEY = "mongoguard_token";

function getAuthHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token = localStorage.getItem(TOKEN_KEY);
  return token ? { Authorization: `Bearer ${token}` } : {};
}

const readJson = async <T>(path: string, init?: RequestInit): Promise<T> => {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
      ...(init?.headers ?? {})
    },
    cache: "no-store"
  });

  if (!response.ok) {
    let detail = `Request failed for ${path}: ${response.status}`;
    try {
      const payload = (await response.json()) as {
        message?: string;
        error?: string;
        connection?: { message?: string };
      };

      if (payload.message) {
        detail = payload.message;
      } else if (payload.error) {
        detail = payload.error;
      } else if (payload.connection?.message) {
        detail = payload.connection.message;
      }
    } catch {
      // Keep fallback detail string above.
    }

    throw new Error(detail);
  }

  return (await response.json()) as T;
};

export const dashboardApi = {
  getConnection: () => readJson<ConnectionConfigResponse>("/connection"),
  setConnection: (mongoUri: string, mongoDbName: string) =>
    readJson<ConnectionConfigResponse>("/connection", {
      method: "POST",
      body: JSON.stringify({ mongoUri, mongoDbName })
    }),
  clearConnection: () =>
    readJson<ConnectionConfigResponse>("/connection", {
      method: "DELETE"
    }),
  getStatus: () => readJson<StatusResponse>("/status"),
  getMetrics: (windowMinutes = 60) =>
    readJson<MetricsResponse>(`/metrics?windowMinutes=${windowMinutes}`),
  getLogs: (limit = 50) => readJson<LogsResponse>(`/logs?limit=${limit}`),
  getAnomalies: (activeOnly = false, limit = 30) =>
    readJson<AnomaliesResponse>(`/anomalies?activeOnly=${activeOnly}&limit=${limit}`),
  getInventory: (collectionLimit = 8) =>
    readJson<MongoInventoryResponse>(`/mongo/inventory?collectionLimit=${collectionLimit}`),
  runTestScenario: (scenario: TestScenario, intensity = 3) =>
    readJson<TestScenarioResponse>("/testing/scenario", {
      method: "POST",
      body: JSON.stringify({ scenario, intensity })
    }),
  askAssistant: (
    question: string,
    contextHints: string[],
    history: ChatHistoryMessage[] = [],
    windowMinutes = 30
  ) =>
    readJson<ChatResponse>("/ai/chat", {
      method: "POST",
      body: JSON.stringify({
        question,
        contextHints,
        history,
        windowMinutes
      })
    })
};
