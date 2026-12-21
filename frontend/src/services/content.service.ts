import { httpRequest } from "./http";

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
