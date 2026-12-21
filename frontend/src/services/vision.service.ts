import { httpRequest } from "./http";

/** VisionRequest：image 必填；hint 可选，0-100 Unicode 码点。 */
export interface VisionRequest {
  image: string;
  hint?: string;
}

/** VisionResult：summary 必填；narrative 结构由后端决定。 */
export interface VisionResult {
  summary: string;
  narrative?: unknown;
}

/** DegradedEnvelope：200 降级响应，degraded 恒为 true。 */
export interface DegradedEnvelope {
  degraded: true;
  code: "VISION_UNAVAILABLE";
  message: string;
  requestId: string;
}

/**
 * 识景：200 可能是 VisionResult（成功）或 DegradedEnvelope（降级）。
 * 调用方用 `'degraded' in body && body.degraded === true` 判定。
 */
export async function analyzeImage(
  req: VisionRequest,
): Promise<VisionResult | DegradedEnvelope> {
  return await httpRequest<VisionResult | DegradedEnvelope>("/api/vision", {
    method: "POST",
    body: JSON.stringify(req),
  });
}
