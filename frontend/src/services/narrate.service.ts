import { httpStream } from "./http";

/** §5.4：sentence.text 为 1 至 500 字；index ≥0。 */
interface NarrateSentenceEvent {
  type: "sentence";
  text: string;
  index: number;
}

interface NarrateDeltaEvent {
  type: "delta";
  text: string;
}

/** §5.4：code ∈ {LLM_UNAVAILABLE, VISION_UNAVAILABLE, TTS_UNAVAILABLE}。 */
type NarrateDegradedCode = "LLM_UNAVAILABLE" | "VISION_UNAVAILABLE" | "TTS_UNAVAILABLE";

interface NarrateDegradedEvent {
  type: "degraded";
  code: NarrateDegradedCode;
  message: string;
}

interface NarrateDoneEvent {
  type: "done";
  degraded: boolean;
}

/** §5.4：stage ∈ {BUSINESS, AUTH, RATE_LIMIT, VALIDATION}；code ∈ {INTERNAL_ERROR, LLM_UNAVAILABLE}。 */
type NarrateErrorStage = "BUSINESS" | "AUTH" | "RATE_LIMIT" | "VALIDATION";
type NarrateErrorCode = "INTERNAL_ERROR" | "LLM_UNAVAILABLE";

interface NarrateErrorEvent {
  type: "error";
  code: NarrateErrorCode;
  message: string;
  requestId: string;
  stage: NarrateErrorStage;
}

/** §5.4 中 /api/narrate 的 5 个事件，data 字段逐字对应。 */
export type NarrateStreamEvent =
  | NarrateSentenceEvent
  | NarrateDeltaEvent
  | NarrateDegradedEvent
  | NarrateDoneEvent
  | NarrateErrorEvent;

const NARRATE_EVENT_NAMES = ["sentence", "delta", "degraded", "done", "error"] as const;

type NarrateEventName = (typeof NARRATE_EVENT_NAMES)[number];

export async function sendNarrate(
  params: { attractionId: string },
  onEvent: (evt: NarrateStreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  await httpStream(
    "/api/narrate",
    { method: "POST", body: JSON.stringify(params), signal },
    (eventName, data) => {
      if (!isNarrateEventName(eventName)) {
        throw new Error(`未知的 /api/narrate SSE 事件：${eventName}`);
      }
      onEvent(toNarrateEvent(eventName, data));
    },
  );
}

function isNarrateEventName(value: string): value is NarrateEventName {
  return (NARRATE_EVENT_NAMES as readonly string[]).includes(value);
}

function toNarrateEvent(eventName: NarrateEventName, data: string): NarrateStreamEvent {
  const payload = JSON.parse(data) as Record<string, unknown>;
  switch (eventName) {
    case "sentence":
      return {
        type: "sentence",
        text: payload.text as string,
        index: payload.index as number,
      };
    case "delta":
      return { type: "delta", text: payload.text as string };
    case "degraded":
      return {
        type: "degraded",
        code: payload.code as NarrateDegradedCode,
        message: payload.message as string,
      };
    case "done":
      return { type: "done", degraded: payload.degraded as boolean };
    case "error":
      return {
        type: "error",
        code: payload.code as NarrateErrorCode,
        message: payload.message as string,
        requestId: payload.requestId as string,
        stage: payload.stage as NarrateErrorStage,
      };
  }
}
