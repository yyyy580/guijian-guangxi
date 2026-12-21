import * as THREE from 'three'
import { geoMercator, geoArea, type GeoPermissibleObjects } from 'd3-geo'

const MAP_SIZE = 100

export type LonLat = [number, number]
export type Ring = LonLat[]
export type PolyCoords = Ring[]

export interface GeoFeature {
  properties?: { name?: string; centroid?: LonLat; center?: LonLat } | null
  geometry:
    | { type: 'Polygon'; coordinates: PolyCoords }
    | { type: 'MultiPolygon'; coordinates: PolyCoords[] }
    | null
}

export interface GeoJsonData {
  features: GeoFeature[]
}

export type Projector = (coord: LonLat) => LonLat

/** 墨卡托投影：经纬度 → 居中平面坐标（y 翻转为数学系）。复制自 useGuangxiMap3d.js:272 */
export function makeProjector(geojson: GeoJsonData): Projector {
  const proj = geoMercator().fitSize([MAP_SIZE, MAP_SIZE], geojson as unknown as GeoPermissibleObjects)
  return ([lon, lat]) => {
    const [x, y] = proj([lon, lat]) as LonLat
    return [x - MAP_SIZE / 2, MAP_SIZE / 2 - y]
  }
}

/** 多边形（含洞）→ THREE.Shape。复制自 useGuangxiMap3d.js:281 */
export function polygonToShape(ring: PolyCoords, project: Projector): THREE.Shape {
  const shape = new THREE.Shape()
  ring[0]?.forEach(([lon, lat], i) => {
    const [x, y] = project([lon, lat])
    if (i === 0) shape.moveTo(x, y)
    else shape.lineTo(x, y)
  })
  for (let h = 1; h < ring.length; h++) {
    const hole = new THREE.Path()
    ring[h]?.forEach(([lon, lat], i) => {
      const [x, y] = project([lon, lat])
      if (i === 0) hole.moveTo(x, y)
      else hole.lineTo(x, y)
    })
    shape.holes.push(hole)
  }
  return shape
}

/** 环绕向归一：球面面积超过半球即反转该要素全部环。复制自 useGuangxiMap3d.js:239 */
export function normalizeRingWinding(geojson: GeoJsonData): GeoJsonData {
  for (const f of geojson.features) {
    const g = f.geometry
    if (!g) continue
    if (geoArea(f as unknown as GeoPermissibleObjects) <= Math.PI * 2) continue
    if (g.type === 'MultiPolygon') {
      g.coordinates = g.coordinates.map((poly) => poly.map((ring) => ring.slice().reverse()))
    } else {
      g.coordinates = g.coordinates.map((ring) => ring.slice().reverse())
    }
  }
  return geojson
}
