import { httpStream } from "./http";

/** §5.4：sources.items 长度 0 至 9。 */
interface ChatSourceItem {
  attractionId: string;
  title: string;
}

interface ChatSourcesEvent {
  type: "sources";
  items: ChatSourceItem[];
}

/** §5.4：name ∈ {weather, attraction, plan, food}。 */
type ChatToolName = "weather" | "attraction" | "plan" | "food";
/** §5.4：status ∈ {start, success, error}。 */
type ChatToolStatus = "start" | "success" | "error";

interface ChatToolCallEvent {
  type: "tool_call";
  name: ChatToolName;
  status: ChatToolStatus;
  summary: string;
}

interface ChatDeltaEvent {
  type: "delta";
  text: string;
}

/** §5.4：code ∈ {LLM_UNAVAILABLE, VISION_UNAVAILABLE, TTS_UNAVAILABLE}。 */
type ChatDegradedCode = "LLM_UNAVAILABLE" | "VISION_UNAVAILABLE" | "TTS_UNAVAILABLE";

interface ChatDegradedEvent {
  type: "degraded";
  code: ChatDegradedCode;
  message: string;
}

interface ChatDoneEvent {
  type: "done";
  degraded: boolean;
}

/** §5.4：stage ∈ {BUSINESS, AUTH, RATE_LIMIT, VALIDATION}；code ∈ {INTERNAL_ERROR, LLM_UNAVAILABLE}。 */
type ChatErrorStage = "BUSINESS" | "AUTH" | "RATE_LIMIT" | "VALIDATION";
type ChatErrorCode = "INTERNAL_ERROR" | "LLM_UNAVAILABLE";

interface ChatErrorEvent {
  type: "error";
  code: ChatErrorCode;
  message: string;
  requestId: string;
  stage: ChatErrorStage;
}

/** §5.4 中 /api/chat 的 6 个事件，data 字段逐字对应。 */
export type ChatStreamEvent =
  | ChatSourcesEvent
  | ChatToolCallEvent
  | ChatDeltaEvent
  | ChatDegradedEvent
  | ChatDoneEvent
  | ChatErrorEvent;

const CHAT_EVENT_NAMES = ["sources", "tool_call", "delta", "degraded", "done", "error"] as const;

type ChatEventName = (typeof CHAT_EVENT_NAMES)[number];

export async function sendChat(
  params: { question: string; attractionId?: string },
  onEvent: (evt: ChatStreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  await httpStream(
    "/api/chat",
    { method: "POST", body: JSON.stringify(params), signal },
    (eventName, data) => {
      if (!isChatEventName(eventName)) {
        throw new Error(`未知的 /api/chat SSE 事件：${eventName}`);
      }
      onEvent(toChatEvent(eventName, data));
    },
  );
}

function isChatEventName(value: string): value is ChatEventName {
  return (CHAT_EVENT_NAMES as readonly string[]).includes(value);
}

function toChatEvent(eventName: ChatEventName, data: string): ChatStreamEvent {
  const payload = JSON.parse(data) as Record<string, unknown>;
  switch (eventName) {
    case "sources":
      return { type: "sources", items: payload.items as ChatSourceItem[] };
    case "tool_call":
      return {
        type: "tool_call",
        name: payload.name as ChatToolName,
        status: payload.status as ChatToolStatus,
        summary: payload.summary as string,
      };
    case "delta":
      return { type: "delta", text: payload.text as string };
    case "degraded":
      return {
        type: "degraded",
        code: payload.code as ChatDegradedCode,
        message: payload.message as string,
      };
    case "done":
      return { type: "done", degraded: payload.degraded as boolean };
    case "error":
      return {
        type: "error",
        code: payload.code as ChatErrorCode,
        message: payload.message as string,
        requestId: payload.requestId as string,
        stage: payload.stage as ChatErrorStage,
      };
  }
}
