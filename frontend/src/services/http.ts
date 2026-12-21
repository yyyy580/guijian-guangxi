import { apiUrl, demoToken } from "@/config/env";
import { clearSession, ensureSession, getSession, getToken } from "./session";

const ERROR_CODE_FALLBACK = "HTTP_ERROR";
const ERROR_MESSAGE_FALLBACK = "请求失败";
const ERROR_REQUEST_ID_FALLBACK = "";
const SESSION_ERROR_CODE = "SESSION_EXPIRED";

/**
 * DA-06 只逐字给出两个 toast 标识与文案，未定义额外事件名；
 * 这里直接以这两个标识作为通知事件名，不凭空新增命名。
 */
const SESSION_REBUILT_EVENT = "session-rebuilt-toast";
const SESSION_REBUILD_FAILED_EVENT = "session-rebuild-failed";
const SESSION_REBUILT_MESSAGE = "会话已过期，已自动重建，请继续提问。";
const SESSION_REBUILD_FAILED_MESSAGE = "会话重建失败，请刷新页面重试。";
const RATE_LIMIT_TOAST_EVENT = "rate-limit-toast";
const RATE_LIMIT_MESSAGE = "请求过于频繁，请稍后再试。";
const NETWORK_ERROR_EVENT = "network-error";
const NETWORK_ERROR_MESSAGE = "网络连接中断，请检查网络后重试。";

const SSE_DEFAULT_EVENT = "message";

interface ErrorEnvelope {
  code: string;
  message: string;
  requestId: string;
}

export class HttpError extends Error {
  readonly code: string;
  readonly requestId: string;
  readonly status: number;

  constructor(message: string, code: string, requestId: string, status: number) {
    super(message);
    this.name = "HttpError";
    this.code = code;
    this.requestId = requestId;
    this.status = status;
  }
}

export type StreamEventHandler = (eventName: string, data: string) => void;

/**
 * 统一 HTTP 入口：自动注入 X-Session-Token 与 JSON Content-Type，
 * 401 时重建会话并重试原请求 1 次，非 2xx 响应转换为 HttpError。
 */
export async function httpRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  await preflightSession();

  let response: Response;
  try {
    response = await fetch(apiUrl(path), { ...options, headers: buildHeaders(options) });
  } catch (err) {
    notifySessionEvent(NETWORK_ERROR_EVENT, NETWORK_ERROR_MESSAGE);
    throw err;
  }
  if (response.status === 401) {
    await discardBody(response);
    const rebuilt = await rebuildSession();
    if (!rebuilt) {
      throw rebuildFailedError();
    }
    try {
      response = await fetch(apiUrl(path), { ...options, headers: buildHeaders(options) });
    } catch (err) {
      notifySessionEvent(NETWORK_ERROR_EVENT, NETWORK_ERROR_MESSAGE);
      throw err;
    }
    if (response.status === 401) {
      throw await secondUnauthorizedError(response);
    }
  }

  if (response.ok) {
    return (await response.json()) as T;
  }
  throw await toHttpError(response);
}

/**
 * 统一 SSE 入口：注入 X-Session-Token 与 Accept: text/event-stream，
 * 逐帧解析 event:/data: 行并回调，401 处理与 httpRequest 一致。
 */
export async function httpStream(
  path: string,
  options: RequestInit,
  onEvent: StreamEventHandler,
): Promise<void> {
  await preflightSession();

  let response: Response;
  try {
    response = await fetch(apiUrl(path), {
      ...options,
      headers: buildHeaders(options, "text/event-stream"),
    });
  } catch (err) {
    notifySessionEvent(NETWORK_ERROR_EVENT, NETWORK_ERROR_MESSAGE);
    throw err;
  }
  if (response.status === 401) {
    await discardBody(response);
    const rebuilt = await rebuildSession();
    if (!rebuilt) {
      throw rebuildFailedError();
    }
    try {
      response = await fetch(path, {
        ...options,
        headers: buildHeaders(options, "text/event-stream"),
      });
    } catch (err) {
      notifySessionEvent(NETWORK_ERROR_EVENT, NETWORK_ERROR_MESSAGE);
      throw err;
    }
    if (response.status === 401) {
      throw await secondUnauthorizedError(response);
    }
  }

  if (!response.ok) {
    throw await toHttpError(response);
  }
  if (response.body === null) {
    throw new HttpError(ERROR_MESSAGE_FALLBACK, ERROR_CODE_FALLBACK, ERROR_REQUEST_ID_FALLBACK, response.status);
  }
  await consumeSse(response.body, onEvent);
}

/** DA-05：每次请求前检查 expiresAt，已过期则先重建会话。 */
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

/** DA-05：每个原请求最多重建 1 次；DA-06：成功/失败均按逐字文案通知。 */
export async function rebuildSession(): Promise<boolean> {
  clearSession();
  try {
    await ensureSession();
    notifySessionEvent(SESSION_REBUILT_EVENT, SESSION_REBUILT_MESSAGE);
    return true;
  } catch {
    clearSession();
    notifySessionEvent(SESSION_REBUILD_FAILED_EVENT, SESSION_REBUILD_FAILED_MESSAGE);
    return false;
  }
}

/** 第 2 次 401：停止重试，清空会话并按 DA-06 显示失败提示。 */
async function secondUnauthorizedError(response: Response): Promise<HttpError> {
  clearSession();
  notifySessionEvent(SESSION_REBUILD_FAILED_EVENT, SESSION_REBUILD_FAILED_MESSAGE);
  return await toHttpError(response);
}

function rebuildFailedError(): HttpError {
  return new HttpError(
    SESSION_REBUILD_FAILED_MESSAGE,
    SESSION_ERROR_CODE,
    ERROR_REQUEST_ID_FALLBACK,
    401,
  );
}

export function notifySessionEvent(name: string, message: string): void {
  window.dispatchEvent(new CustomEvent(name, { detail: { message } }));
}

function buildHeaders(options: RequestInit, accept?: string): Headers {
  const headers = new Headers(options.headers);
  const token = getToken();
  if (token !== null) {
    headers.set("X-Session-Token", token);
  }
  if (demoToken !== "") {
    headers.set("X-Demo-Token", demoToken);
  }
  if (accept !== undefined) {
    headers.set("Accept", accept);
  }
  if (options.body !== undefined && options.body !== null && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  return headers;
}

async function discardBody(response: Response): Promise<void> {
  await response.text().catch(() => "");
}

async function consumeSse(body: ReadableStream<Uint8Array>, onEvent: StreamEventHandler): Promise<void> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let eventName = "";
  let dataLines: string[] = [];

  const dispatchFrame = (): void => {
    if (dataLines.length > 0) {
      onEvent(eventName === "" ? SSE_DEFAULT_EVENT : eventName, dataLines.join("\n"));
    }
    eventName = "";
    dataLines = [];
  };

  const processLine = (rawLine: string): void => {
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    if (line === "") {
      dispatchFrame();
      return;
    }
    if (line.startsWith(":")) {
      return;
    }
    const colon = line.indexOf(":");
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) {
      value = value.slice(1);
    }
    if (field === "event") {
      eventName = value;
    } else if (field === "data") {
      dataLines.push(value);
    }
  };

  for (;;) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      processLine(line);
    }
  }

  buffer += decoder.decode();
  if (buffer !== "") {
    processLine(buffer);
  }
  dispatchFrame();
}

async function toHttpError(response: Response): Promise<HttpError> {
  if (response.status === 429) {
    notifySessionEvent(RATE_LIMIT_TOAST_EVENT, RATE_LIMIT_MESSAGE);
  }
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }
  const envelope = parseErrorEnvelope(payload);
  return new HttpError(envelope.message, envelope.code, envelope.requestId, response.status);
}

export function parseErrorEnvelope(value: unknown): ErrorEnvelope {
  if (typeof value === "object" && value !== null) {
    const record = value as Record<string, unknown>;
    const code = typeof record.code === "string" ? record.code : ERROR_CODE_FALLBACK;
    const message = typeof record.message === "string" ? record.message : ERROR_MESSAGE_FALLBACK;
    const requestId = typeof record.requestId === "string"
      ? record.requestId
      : ERROR_REQUEST_ID_FALLBACK;
    return { code, message, requestId };
  }
  return {
    code: ERROR_CODE_FALLBACK,
    message: ERROR_MESSAGE_FALLBACK,
    requestId: ERROR_REQUEST_ID_FALLBACK
  };
}
