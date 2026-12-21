import { HttpError, httpRequest } from "./http";

/** C-11 内容加载失败固定文案（ARCHITECTURE_BOUNDARIES 附录 C.2） */
export const CONTENT_ERROR_MESSAGE = "内容加载失败，请刷新重试。";

/** fetch 网络异常（Chromium / Firefox / Safari 各自的 TypeError 文案） */
function isNetworkError(err: unknown): boolean {
  return err instanceof TypeError && /Failed to fetch|NetworkError|Load failed/i.test(err.message);
}

/**
 * 首页内容加载错误 → 用户文案：
 * 已知错误（HTTP 错误码 / 网络异常）走 C-11 固定文案，原始 err 仅写控制台；
 * 未知错误透传 err.message 并加「加载失败：」前缀；无可用信息时回落 C-11。
 */
export function contentErrorMessage(err: unknown): string {
  const detail = err instanceof Error ? err.message.trim() : "";
  if (err instanceof HttpError || isNetworkError(err)) {
    console.error("[首页内容加载失败]", err);
    return CONTENT_ERROR_MESSAGE;
  }
  if (!detail) {
    console.error("[首页内容加载失败]", err);
    return CONTENT_ERROR_MESSAGE;
  }
  return `加载失败：${detail}`;
}

/** ContentObject：required [id, name] + additionalProperties: true。 */
export interface ContentObject {
  id: string;
  name: string;
  [key: string]: unknown;
}

/** GeoJsonObject：required [type, features]，type 固定为 FeatureCollection。 */
export interface GeoJsonObject {
  type: "FeatureCollection";
  features: unknown[];
}

export async function listCities(): Promise<ContentObject[]> {
  return await httpRequest<ContentObject[]>("/api/cities");
}

export async function listFoods(): Promise<ContentObject[]> {
  return await httpRequest<ContentObject[]>("/api/foods");
}

export async function getAttraction(attractionId: string): Promise<ContentObject> {
  return await httpRequest<ContentObject>(`/api/attractions/${encodeURIComponent(attractionId)}`);
}

export async function getGeoJson(name: string): Promise<GeoJsonObject> {
  return await httpRequest<GeoJsonObject>(`/api/geojson/${encodeURIComponent(name)}`);
}
