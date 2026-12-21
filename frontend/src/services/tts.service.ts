import { apiUrl, demoToken } from "@/config/env";
import { HttpError, notifySessionEvent, parseErrorEnvelope, rebuildSession } from "./http";
import { clearSession, ensureSession, getSession, getToken } from "./session";

export interface TtsRequest {
  text: string;
}

/** TTS 降级信封：/api/tts 的 200 application/json 分支。 */
export interface TtsDegradedEnvelope {
  degraded: true;
  code: "TTS_UNAVAILABLE";
  message: string;
  requestId: string;
}

export type TtsResult =
  | { kind: "audio"; blob: Blob }
  | { kind: "degraded"; envelope: TtsDegradedEnvelope };

const SESSION_REBUILD_FAILED_EVENT = "session-rebuild-failed";
const SESSION_REBUILD_FAILED_MESSAGE = "会话重建失败，请刷新页面重试。";

/**
 * 语音合成：/api/tts 的 200 可能是 audio/wav 二进制或 application/json 降级信封。
 * 因 http.ts 只覆盖 JSON 与 SSE、不含二进制分支，本文件是 http.ts 之外唯一允许直接 fetch 的例外；
 * 必须按 Content-Type 分支消费响应，并从 getToken() 读取 X-Session-Token 注入请求头。
 * DA-05：请求前做 expiresAt 预检；401 时清空会话、重建 1 次并重试原请求 1 次。
 */
export async function synthesizeSpeech(
  req: TtsRequest,
  signal?: AbortSignal,
): Promise<TtsResult> {
  await preflightSession();

  let response = await send(req, signal);
  if (response.status === 401) {
    clearSession();
    const rebuilt = await rebuildSession();
    if (!rebuilt) {
      throw rebuildFailedError();
    }
    response = await send(req, signal);
    if (response.status === 401) {
      clearSession();
      notifySessionEvent(SESSION_REBUILD_FAILED_EVENT, SESSION_REBUILD_FAILED_MESSAGE);
      throw await httpErrorFrom(response);
    }
  }

  if (!response.ok) {
    throw await httpErrorFrom(response);
  }

  const contentType = response.headers.get("Content-Type") ?? "";
  if (contentType.includes("audio/wav")) {
    return { kind: "audio", blob: await response.blob() };
  }
  if (contentType.includes("application/json")) {
    const envelope = (await response.json()) as TtsDegradedEnvelope;
    return { kind: "degraded", envelope };
  }
  throw new HttpError("语音响应类型不支持", "HTTP_ERROR", "", response.status);
}

/** DA-05：与 http.ts 的 preflight 一致，已过期则先重建会话。 */
async function preflightSession(): Promise<void> {
  const session = getSession();
  if (session !== null && Date.parse(session.expiresAt) > Date.now()) {
    return;
  }
  try {
    await ensureSession();
  } catch {
    notifySessionEvent(SESSION_REBUILD_FAILED_EVENT, SESSION_REBUILD_FAILED_MESSAGE);
    throw rebuildFailedError();
  }
}

function rebuildFailedError(): HttpError {
  return new HttpError(SESSION_REBUILD_FAILED_MESSAGE, "SESSION_EXPIRED", "", 401);
}

function buildHeaders(): Headers {
  const headers = new Headers({ "Content-Type": "application/json" });
  const token = getToken();
  if (token !== null) {
    headers.set("X-Session-Token", token);
  }
  if (demoToken !== "") {
    headers.set("X-Demo-Token", demoToken);
  }
  return headers;
}

async function send(req: TtsRequest, signal?: AbortSignal): Promise<Response> {
  return fetch(apiUrl("/api/tts"), {
    method: "POST",
    headers: buildHeaders(),
    body: JSON.stringify(req),
    signal,
  });
}

async function httpErrorFrom(response: Response): Promise<HttpError> {
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  const envelope = parseErrorEnvelope(payload);
  return new HttpError(envelope.message, envelope.code, envelope.requestId, response.status);
}
