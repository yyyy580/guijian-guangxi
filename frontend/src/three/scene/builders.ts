import * as THREE from 'three'
import { mergeVertices, mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { polygonToShape, type GeoFeature, type GeoJsonData, type LonLat, type PolyCoords, type Projector } from '../geo/geo'
import { buildGeoParts, makeLevel, splitExtrudeByGroups, toNI, type Register } from '../geometry/geometry'
import { makeGlowTexture, makeTerrainTexture, makeSideMaterial } from '../texture/textures'
import { buildBeams } from './decorations'

interface MapStyle { depth: number; topColor?: string; highlight?: boolean }
interface BuildMapOptions {
  geojson: GeoJsonData
  project: Projector
  resolveStyle: (feature: GeoFeature, index: number) => MapStyle
  plainDepth: number
  cityDepth?: number
  batch: boolean
  lod?: { lowStride?: number; switchDistance?: number; threshold?: number }
  topOutline?: boolean
  plainColor?: string
  register?: Register
}
interface CityPickEntry { mesh: THREE.Object3D; name: string; city: { name: string } | null; material: THREE.MeshPhongMaterial }
interface ColorableEntry { group: THREE.Group; tinted: THREE.Material; plain: THREE.Material; name: string }
interface BuildMapResult {
  group: THREE.Group
  cityGroups: Record<string, THREE.Group>
  cityPicks: CityPickEntry[]
  plainMesh: THREE.Mesh | null
  colorables: ColorableEntry[]
}

function shapesOf(feature: GeoFeature): PolyCoords[] {
  if (!feature.geometry) return []
  return feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates
}

/** 省/屏地图合并：LOD/合批/刷色/拾取数据均由 options 驱动。省 310 / 屏 132 */
export function buildMap(options: BuildMapOptions): BuildMapResult {
  const group = new THREE.Group()
  group.rotation.x = -Math.PI / 2
  const terrain = makeTerrainTexture()
  const plainMaterial = new THREE.MeshPhongMaterial({ color: new THREE.Color(options.plainColor ?? '#dce9e0'), map: terrain, shininess: 0, specular: new THREE.Color('#000000') })
  const plainSide = makeSideMaterial(options.plainDepth)
  const citySide = makeSideMaterial(options.cityDepth ?? options.plainDepth)
  const topParts: THREE.BufferGeometry[] = []
  const sideParts: THREE.BufferGeometry[] = []
  const plainRanges: Array<{ start: number; end: number; name: string }> = []
  const outline: number[] = []
  const cityGroups: Record<string, THREE.Group> = {}
  const cityPicks: CityPickEntry[] = []
  const colorables: ColorableEntry[] = []
  let plainMesh: THREE.Mesh | null = null
  let cursor = 0

  options.geojson.features.forEach((feature, index) => {
    const style = options.resolveStyle(feature, index)
    const name = (feature.properties?.name ?? '').replace('市', '')
    const polys = shapesOf(feature)
    const featureGroup = new THREE.Group()
    const topMaterial = style.topColor
      ? new THREE.MeshPhongMaterial({ color: new THREE.Color(style.topColor), map: terrain, shininess: 0, specular: new THREE.Color('#000000') })
      : plainMaterial
    if (style.highlight && options.lod) {
      const high = buildGeoParts(polys, style.depth, options.project)
      const low = buildGeoParts(polys, style.depth, options.project, options.lod.lowStride ?? 2)
      const lod = new THREE.LOD()
      const distance = options.lod.switchDistance ?? 130
      if (low.topTris < high.topTris * (options.lod.threshold ?? 0.25) || low.topTris === 0) {
        low.dispose()
        lod.addLevel(makeLevel(high, topMaterial, citySide, options.register), 0)
        lod.addLevel(makeLevel(high, topMaterial, citySide, options.register), distance)
      } else {
        lod.addLevel(makeLevel(high, topMaterial, citySide, options.register), 0)
        lod.addLevel(makeLevel(low, topMaterial, citySide, options.register), distance)
      }
      lod.userData.pick = { name, city: { name } }
      featureGroup.add(lod)
      cityPicks.push({ mesh: lod, name, city: { name }, material: topMaterial })
      cityGroups[name] = featureGroup
    } else if (options.batch) {
      polys.forEach((poly) => {
        const raw = new THREE.ExtrudeGeometry(polygonToShape(poly, options.project), { depth: style.depth, bevelEnabled: false })
        splitExtrudeByGroups(raw).forEach(({ geo, mi }) => {
          const dedup = mergeVertices(geo)
          geo.dispose()
          if (mi === 0) {
            const tris = (dedup.index ? dedup.index.count : (dedup.attributes.position?.count ?? 0)) / 3
            plainRanges.push({ start: cursor, end: cursor + tris, name })
            cursor += tris
            topParts.push(dedup)
          } else {
            sideParts.push(dedup)
          }
        })
        raw.dispose()
      })
    } else {
      polys.forEach((poly) => {
        const raw = new THREE.ExtrudeGeometry(polygonToShape(poly, options.project), { depth: style.depth, bevelEnabled: false })
        featureGroup.add(new THREE.Mesh(raw, [topMaterial, plainSide]))
        const edges = new THREE.LineSegments(new THREE.EdgesGeometry(raw, 30), new THREE.LineBasicMaterial({ color: new THREE.Color('#2f4438'), transparent: true, opacity: 0.5, fog: false }))
        edges.visible = false
        featureGroup.add(edges)
      })
      colorables.push({ group: featureGroup, tinted: topMaterial, plain: plainMaterial, name })
    }
    if (options.topOutline) {
      polys.forEach((poly) => poly.forEach((ring) => {
        for (let i = 0; i < ring.length; i++) {
          const [x1, y1] = options.project(ring[i] as LonLat)
          const [x2, y2] = options.project(ring[(i + 1) % ring.length] as LonLat)
          if (x1 !== x2 || y1 !== y2) outline.push(x1, y1, style.depth + 0.012, x2, y2, style.depth + 0.012)
        }
      }))
    }
    group.add(featureGroup)
  })

  if (topParts.length) {
    plainMesh = new THREE.Mesh(mergeVertices(mergeGeometries(topParts.map(toNI), false)), plainMaterial)
    topParts.forEach((geometry) => geometry.dispose())
    plainMesh.userData.plainRanges = plainRanges
    plainMesh.userData.pick = { name: '', city: null }
    group.add(plainMesh)
  }
  if (sideParts.length) {
    const mergedSide = mergeGeometries(sideParts.map(toNI), false)
    sideParts.forEach((geometry) => geometry.dispose())
    group.add(new THREE.Mesh(mergedSide, plainSide))
  }
  if (outline.length) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(outline, 3))
    group.add(new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: new THREE.Color('#2f4438'), transparent: true, opacity: 0.22, fog: false })))
  }
  return { group, cityGroups, cityPicks, plainMesh, colorables }
}

interface BuildDistrictsOptions { geojson: GeoJsonData; project: Projector; depth?: number; palette?: string[] }

/** 城市区县板块：顶点色错落 + 合并渲染。复制自 useCityMap3d.js:91 */
export function buildDistricts(options: BuildDistrictsOptions): THREE.Group {
  const group = new THREE.Group()
  group.rotation.x = -Math.PI / 2
  const depth = options.depth ?? 2.2
  const palette = options.palette ?? ['#a9cdb8', '#c3ddcf', '#9fc7b6', '#b7d8d5']
  const terrain = makeTerrainTexture()
  const topMaterial = new THREE.MeshPhongMaterial({ color: new THREE.Color('#ffffff'), vertexColors: true, map: terrain, shininess: 0, specular: new THREE.Color('#000000') })
  const sideMaterial = makeSideMaterial(depth)
  const topParts: THREE.BufferGeometry[] = []
  const sideParts: THREE.BufferGeometry[] = []
  options.geojson.features.forEach((feature, index) => {
    const tint = new THREE.Color(palette[index % palette.length] ?? '#a9cdb8')
    shapesOf(feature).forEach((poly) => {
      const raw = new THREE.ExtrudeGeometry(polygonToShape(poly, options.project), { depth, bevelEnabled: false })
      splitExtrudeByGroups(raw).forEach(({ geo, mi }) => {
        if (mi === 0) {
          const count = geo.attributes.position?.count ?? 0
          const colors = new Float32Array(count * 3)
          for (let i = 0; i < count; i++) {
            colors[i * 3] = tint.r
            colors[i * 3 + 1] = tint.g
            colors[i * 3 + 2] = tint.b
          }
          geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
          topParts.push(geo)
        } else {
          sideParts.push(geo)
        }
      })
      raw.dispose()
      const edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.ExtrudeGeometry(polygonToShape(poly, options.project), { depth, bevelEnabled: false }), 30), new THREE.LineBasicMaterial({ color: new THREE.Color('#2f4438'), transparent: true, opacity: 0.55, fog: false }))
      edges.visible = false
      group.add(edges)
    })
  })
  if (topParts.length) {
    const topMesh = new THREE.Mesh(mergeVertices(mergeGeometries(topParts.map(toNI), false)), topMaterial)
    topParts.forEach((geometry) => geometry.dispose())
    topMesh.userData.district = 'merged'
    group.add(topMesh)
  }
  if (sideParts.length) {
    const mergedSide = mergeGeometries(sideParts.map(toNI), false)
    sideParts.forEach((geometry) => geometry.dispose())
    group.add(new THREE.Mesh(mergedSide, sideMaterial))
  }
  return group
}

interface SpotAttraction { id: string; name: string; coord?: [number, number] }
interface BuildSpotsOptions { attractions: SpotAttraction[]; project: Projector; color: string; depth?: number }

/** 景点光柱/拾取球/标签：复制自 useCityMap3d.js:168，复用参数化 buildBeams */
export function buildSpots(options: BuildSpotsOptions): { group: THREE.Group; hits: THREE.InstancedMesh | null; spots: Array<{ a: SpotAttraction; x: number; y: number; h: number }> } {
  const depth = options.depth ?? 2.2
  const spots = options.attractions
    .filter((attraction) => attraction.coord)
    .map((attraction, index) => {
      const [x, y] = options.project(attraction.coord as [number, number])
      return { a: attraction, x, y, h: 6.5 + index * 0.6 }
    })
  const beams = buildBeams({
    items: spots.map((spot) => ({ x: spot.x, y: spot.y, height: spot.h, name: spot.a.name, id: spot.a.id })),
    cBottom: '#4a7c8e', cTop: '#9fc4cf', radiusTop: 0.16, radiusBottom: 0.34, topOpacity: 0.3,
    glow: { texture: makeGlowTexture(), scale: 2.2, visible: false, baseZ: depth, zOffset: 0.6 },
    hitRadius: 2.1, hitZ: depth + 1.2,
    label: { className: 'gx-spot-label', color: options.color, baseZ: depth, offsetZ: 1.1 },
  })
  return { group: beams.group, hits: beams.hits, spots }
}
