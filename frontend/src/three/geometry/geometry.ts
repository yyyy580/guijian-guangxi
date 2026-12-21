import * as THREE from 'three'
import { mergeVertices, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { polygonToShape, type PolyCoords, type Projector, type Ring } from '../geo/geo'

/** mergeGeometries 前置处理：ExtrudeGeometry 本身 non-indexed，避免 toNonIndexed 警告。复制自 useGuangxiMap3d.js:36 */
export const toNI = (g: THREE.BufferGeometry): THREE.BufferGeometry =>
  (g.index ? g.toNonIndexed() : g)

export interface ExtrudeGroupPart {
  geo: THREE.BufferGeometry
  mi: number
}

/** 按 ExtrudeGeometry 的 materialIndex 分组拆分（0=盖面 1=侧壁）。复制自 useGuangxiMap3d.js:39 */
export function splitExtrudeByGroups(geo: THREE.BufferGeometry): ExtrudeGroupPart[] {
  const pos = geo.attributes.position
  const nor = geo.attributes.normal
  const uv = geo.attributes.uv
  if (!pos || !nor || !uv) return []
  const positions = pos.array
  const normals = nor.array
  const uvs = uv.array
  return geo.groups.map((gr) => {
    const part = new THREE.BufferGeometry()
    part.setAttribute('position', new THREE.BufferAttribute(positions.slice(gr.start * 3, (gr.start + gr.count) * 3), 3))
    part.setAttribute('normal', new THREE.BufferAttribute(normals.slice(gr.start * 3, (gr.start + gr.count) * 3), 3))
    part.setAttribute('uv', new THREE.BufferAttribute(uvs.slice(gr.start * 2, (gr.start + gr.count) * 2), 2))
    return { geo: part, mi: gr.materialIndex ?? 0 }
  })
}

/** 环坐标抽稀（LOD 低档）：每 stride 个点保留 1 个，首尾点必留。复制自 useGuangxiMap3d.js:299 */
export function simplifyRing(ring: Ring, stride: number): Ring {
  if (stride <= 1 || ring.length < 8) return ring
  return ring.filter((_, i) => i % stride === 0 || i === ring.length - 1)
}

export interface GeoParts {
  topGeo: THREE.BufferGeometry
  sideGeo: THREE.BufferGeometry
  topTris: number
  sideTris: number
  dispose: () => void
}

/** 单档挤出几何：抽稀 → 挤出 → 拆分 → 去重合并。提取自 useGuangxiMap3d.js:356 的 buildGeoParts 闭包 */
export function buildGeoParts(polys: PolyCoords[], depth: number, project: Projector, stride = 1): GeoParts {
  const topParts: THREE.BufferGeometry[] = []
  const sideParts: THREE.BufferGeometry[] = []
  polys.forEach((poly) => {
    const rings = stride > 1 ? poly.map((r) => simplifyRing(r, stride)) : poly
    const raw = new THREE.ExtrudeGeometry(polygonToShape(rings, project), { depth, bevelEnabled: false })
    splitExtrudeByGroups(raw).forEach(({ geo, mi }) => {
      const dedup = mergeVertices(geo)
      geo.dispose()
      if (mi === 0) topParts.push(dedup)
      else sideParts.push(dedup)
    })
    raw.dispose()
  })
  const tris = (g: THREE.BufferGeometry): number =>
    (g.index ? g.index.count : (g.attributes.position?.count ?? 0)) / 3
  const topGeo = mergeOrSingle(topParts)
  const sideGeo = mergeOrSingle(sideParts)
  return {
    topGeo,
    sideGeo,
    topTris: tris(topGeo),
    sideTris: tris(sideGeo),
    dispose() {
      topGeo.dispose()
      sideGeo.dispose()
    },
  }
}

function mergeOrSingle(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const only = parts[0]
  if (parts.length === 1 && only) return only
  return mergeGeometries(parts, false)
}

export type Register = <T>(resource: T) => T

const identityRegister: Register = (resource) => resource

/** 单档 LOD 层级：顶面 + 侧壁两 Mesh。提取自 useGuangxiMap3d.js:378 的 makeLevel 闭包 */
export function makeLevel(
  parts: GeoParts,
  topMaterial: THREE.Material,
  sideMaterial: THREE.Material,
  register: Register = identityRegister,
): THREE.Group {
  const group = new THREE.Group()
  group.add(new THREE.Mesh(register(parts.topGeo), topMaterial))
  group.add(new THREE.Mesh(register(parts.sideGeo), sideMaterial))
  return group
}
