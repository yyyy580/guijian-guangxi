import { httpStream } from "./http";

/** §5.4：plan.days[].items[].period ∈ {上午, 下午, 晚上}；day 为 1 至 7。 */
interface PlanItem {
  attractionId: string;
  title: string;
  period: string;
}

interface PlanDay {
  day: number;
  cityId: string;
  items: PlanItem[];
}

interface PlanEvent {
  type: "plan";
  days: PlanDay[];
}

interface PlanDeltaEvent {
  type: "delta";
  text: string;
}

/** §5.4：code ∈ {LLM_UNAVAILABLE, VISION_UNAVAILABLE, TTS_UNAVAILABLE}。 */
type PlanDegradedCode = "LLM_UNAVAILABLE" | "VISION_UNAVAILABLE" | "TTS_UNAVAILABLE";

interface PlanDegradedEvent {
  type: "degraded";
  code: PlanDegradedCode;
  message: string;
}

interface PlanDoneEvent {
  type: "done";
  degraded: boolean;
}

/** §5.4：stage ∈ {BUSINESS, AUTH, RATE_LIMIT, VALIDATION}；code ∈ {INTERNAL_ERROR, LLM_UNAVAILABLE}。 */
type PlanErrorStage = "BUSINESS" | "AUTH" | "RATE_LIMIT" | "VALIDATION";
type PlanErrorCode = "INTERNAL_ERROR" | "LLM_UNAVAILABLE";

interface PlanErrorEvent {
  type: "error";
  code: PlanErrorCode;
  message: string;
  requestId: string;
  stage: PlanErrorStage;
}

/** §5.4 中 /api/plan 的 5 个事件，data 字段逐字对应。 */
export type PlanStreamEvent =
  | PlanEvent
  | PlanDeltaEvent
  | PlanDegradedEvent
  | PlanDoneEvent
  | PlanErrorEvent;

const PLAN_EVENT_NAMES = ["plan", "delta", "degraded", "done", "error"] as const;

type PlanEventName = (typeof PLAN_EVENT_NAMES)[number];

export async function sendPlan(
  params: { days: number; budget?: number; tags?: string[] },
  onEvent: (evt: PlanStreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  await httpStream(
    "/api/plan",
    { method: "POST", body: JSON.stringify(params), signal },
    (eventName, data) => {
      if (!isPlanEventName(eventName)) {
        throw new Error(`未知的 /api/plan SSE 事件：${eventName}`);
      }
      onEvent(toPlanEvent(eventName, data));
    },
  );
}

function isPlanEventName(value: string): value is PlanEventName {
  return (PLAN_EVENT_NAMES as readonly string[]).includes(value);
}

function toPlanEvent(eventName: PlanEventName, data: string): PlanStreamEvent {
  const payload = JSON.parse(data) as Record<string, unknown>;
  switch (eventName) {
    case "plan":
      return { type: "plan", days: payload.days as PlanDay[] };
    case "delta":
      return { type: "delta", text: payload.text as string };
    case "degraded":
      return {
        type: "degraded",
        code: payload.code as PlanDegradedCode,
        message: payload.message as string,
      };
    case "done":
      return { type: "done", degraded: payload.degraded as boolean };
    case "error":
      return {
        type: "error",
        code: payload.code as PlanErrorCode,
        message: payload.message as string,
        requestId: payload.requestId as string,
        stage: payload.stage as PlanErrorStage,
      };
  }
}
