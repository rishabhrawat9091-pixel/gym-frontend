import { TokenResponse } from "./types";

export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "https://gym-backend-8cbj.onrender.com";

export const WS_BASE_URL =
  process.env.NEXT_PUBLIC_WS_URL || "wss://gym-backend-8cbj.onrender.com";

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = "API_ERROR") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getStoredTokens(): {
  accessToken: string | null;
  refreshToken: string | null;
} {
  if (typeof window === "undefined") {
    return { accessToken: null, refreshToken: null };
  }
  return {
    accessToken: localStorage.getItem("boss_gym_access_token"),
    refreshToken: localStorage.getItem("boss_gym_refresh_token"),
  };
}

export function storeAuth(data: TokenResponse): void {
  if (typeof window === "undefined") return;
  localStorage.setItem("boss_gym_access_token", data.access_token);
  localStorage.setItem("boss_gym_refresh_token", data.refresh_token);
  localStorage.setItem("boss_gym_user", JSON.stringify(data.user));
}

export function clearAuth(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem("boss_gym_access_token");
  localStorage.removeItem("boss_gym_refresh_token");
  localStorage.removeItem("boss_gym_user");
}

async function tryRefresh(): Promise<string | null> {
  const { refreshToken } = getStoredTokens();
  if (!refreshToken) return null;
  try {
    const resp = await fetch(`${API_BASE_URL}/api/v1/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refresh_token: refreshToken }),
    });
    if (!resp.ok) {
      if (resp.status === 401 || resp.status === 403) clearAuth();
      return null;
    }
    const data = (await resp.json()) as TokenResponse;
    storeAuth(data);
    return data.access_token;
  } catch {
    return null;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {},
  retryOn401 = true
): Promise<T> {
  const { accessToken } = getStoredTokens();
  const headers = new Headers(options.headers || {});
  if (!headers.has("Content-Type") && options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (accessToken && !headers.has("Authorization")) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const resp = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  if (resp.status === 401 && retryOn401) {
    const newAccess = await tryRefresh();
    if (newAccess) {
      headers.set("Authorization", `Bearer ${newAccess}`);
      return apiFetch<T>(path, { ...options, headers }, false);
    }
  }

  if (!resp.ok) {
    let message = `Request failed (${resp.status})`;
    let code = "API_ERROR";
    try {
      const errBody = await resp.json();
      if (errBody?.error?.message) {
        message = errBody.error.message;
        const details = errBody.error.details;
        if (Array.isArray(details) && details.length > 0) {
          const fields = details.map((item: { loc?: unknown[]; msg?: string }) => {
            const location = Array.isArray(item.loc) ? item.loc.filter((part) => part !== "body" && part !== "query" && part !== "path").join(".") : "request";
            return `${location || "request"}: ${item.msg || "invalid value"}`;
          });
          message = `${message} — ${fields.join("; ")}`;
        } else if (typeof details === "string" && details.trim()) {
          message = `${message} — ${details}`;
        }
        code = errBody.error.code || code;
      } else if (errBody?.detail) {
        message =
          typeof errBody.detail === "string"
            ? errBody.detail
            : JSON.stringify(errBody.detail);
      }
    } catch {
      // ignore json parse error
    }
    throw new ApiError(message, resp.status, code);
  }

  if (resp.status === 204) {
    return undefined as T;
  }
  return (await resp.json()) as T;
}

export async function streamAIChat(
  message: string,
  onChunk: (chunk: string, safetyFlagged?: boolean) => void
): Promise<void> {
  const { accessToken } = getStoredTokens();
  const resp = await fetch(`${API_BASE_URL}/api/v1/ai/chat`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    },
    body: JSON.stringify({ message }),
  });

  if (!resp.ok) {
    const err = await resp.json().catch(() => null);
    throw new ApiError(
      err?.error?.message || `AI chat failed (${resp.status})`,
      resp.status,
      err?.error?.code || "AI_ERROR"
    );
  }

  const reader = resp.body?.getReader();
  if (!reader) return;
  const decoder = new TextDecoder();
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n\n");
    buffer = lines.pop() || "";
    for (const block of lines) {
      const line = block.trim();
      if (!line.startsWith("data:")) continue;
      const rawJson = line.slice(5).trim();
      if (!rawJson) continue;
      try {
        const parsed = JSON.parse(rawJson) as {
          chunk?: string;
          done?: boolean;
          safety_flagged?: boolean;
        };
        if (parsed.chunk) {
          onChunk(parsed.chunk, parsed.safety_flagged);
        }
      } catch {
        // ignore malformed partial frames
      }
    }
  }
}
