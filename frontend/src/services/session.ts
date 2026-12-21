import { apiUrl } from "@/config/env";

export interface SessionData {
  sessionId: string;
  sessionToken: string;
  expiresAt: string;
}

/** DA-07：会话凭证只允许存入 sessionStorage，键名逐字固定为以下三个。 */
const SESSION_ID_KEY = "gx_session_id";
const SESSION_TOKEN_KEY = "gx_session_token";
const SESSION_EXPIRES_AT_KEY = "gx_session_expires_at";

let current: SessionData | null = null;
let pendingSession: Promise<SessionData> | null = null;

function isSessionData(value: unknown): value is SessionData {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const record = value as Record<string, unknown>;
  return typeof record.sessionId === "string"
    && typeof record.sessionToken === "string"
    && typeof record.expiresAt === "string";
}

/**
 * 会话底层服务：直接 fetch /api/session，不依赖 http.ts，避免循环依赖。
 */
export async function createSession(): Promise<SessionData> {
  const response = await fetch(apiUrl("/api/session"), { method: "POST" });
  if (!response.ok) {
    throw new Error(`创建会话失败: ${response.status}`);
  }
  const payload: unknown = await response.json();
  if (!isSessionData(payload)) {
    throw new Error("会话响应格式不合法");
  }
  current = payload;
  sessionStorage.setItem(SESSION_ID_KEY, payload.sessionId);
  sessionStorage.setItem(SESSION_TOKEN_KEY, payload.sessionToken);
  sessionStorage.setItem(SESSION_EXPIRES_AT_KEY, payload.expiresAt);
  return payload;
}

export function getSession(): SessionData | null {
  if (current !== null) {
    return current;
  }
  const sessionId = sessionStorage.getItem(SESSION_ID_KEY);
  const sessionToken = sessionStorage.getItem(SESSION_TOKEN_KEY);
  const expiresAt = sessionStorage.getItem(SESSION_EXPIRES_AT_KEY);
  if (sessionId === null || sessionToken === null || expiresAt === null) {
    // 三个键必须同时存在；残缺状态按无会话处理并清空。
    if (sessionId !== null || sessionToken !== null || expiresAt !== null) {
      clearSession();
    }
    return null;
  }
  current = { sessionId, sessionToken, expiresAt };
  return current;
}

export function getToken(): string | null {
  return getSession()?.sessionToken ?? null;
}

/** DA-07：过期或重建失败时清空 3 个键。 */
export function clearSession(): void {
  current = null;
  sessionStorage.removeItem(SESSION_ID_KEY);
  sessionStorage.removeItem(SESSION_TOKEN_KEY);
  sessionStorage.removeItem(SESSION_EXPIRES_AT_KEY);
}

export async function ensureSession(): Promise<SessionData> {
  const session = getSession();
  if (session !== null) {
    const remaining = Date.parse(session.expiresAt) - Date.now();
    if (remaining > 0) {
      return session;
    }
    clearSession();
  }
  if (pendingSession === null) {
    pendingSession = createSession().finally(() => {
      pendingSession = null;
    });
  }
  return pendingSession;
}
