/**
 * 首页省图 Three.js 编排（4e-1 迁移版）：内部改走 src/three 的 createMapRenderer，
 * 对外仍返回 { init, dispose, cancelIntro }，ThreeMapStage.vue 无需改动。
 * 旧模块级导出（makeTerrainTexture 等）继续 re-export，供 useCityMap3d / useGuangxiScreen 使用。
 */
import { createInkShadowMesh, createTimer } from '../three/lifecycle/factories'
import { createMapRenderer } from '../three/index'
import { makeProjector, normalizeRingWinding } from '../three/geo/geo'
import { buildMap } from '../three/scene/builders'
import { buildGroundFx, buildParticles, buildBeams, buildFlights, buildLabels, makeInkRippleGroup } from '../three/scene/decorations'
import { playIntro, finishIntroNow, cancelIntro as killIntro } from '../three/scene/animations'
import { makeTerrainTexture, makeGlowTexture, makeFlowTexture, makeInkShadowTexture, makeSideMaterial } from '../three/texture/textures'
import { RaycastPickingStrategy } from '../three/picking/picking'
import { createStatsPanel } from './useStatsPanel'
import { getGeoJson } from '@/services/content.service'
import { markWebGLLost } from '@/utils/webgl'
export { makeTerrainTexture, makeGlowTexture, makeSideMaterial } from '../three/texture/textures'
export { normalizeRingWinding } from '../three/geo/geo'
export { makeInkRippleGroup } from '../three/scene/decorations'

const PLAIN_DEPTH = 2.4
const CITY_DEPTH = 5
const INTRO_ORDER = ['百色', '桂林', '南宁', '北海']
const INK_CITY = { 百色: '#b7c9a8', 南宁: '#a9cdb8', 桂林: '#c3ddcf', 北海: '#9fc7c7' }

export function useGuangxiMap3d() {
  let renderer = null
  let mapResult = null
  let beamsGroup = null
  let introTimeline = null

  async function init(container, handlers) {
    let geojson
    try {
      geojson = normalizeRingWinding(await getGeoJson('guangxi'))
      if (!geojson.features?.length) throw new Error('features 为空')
    } catch (err) {
      throw new Error(`广西地图数据加载失败：${err.message}`)
    }
    const project = makeProjector(geojson)
    const cities = handlers.cities || []
    const cityMap = new Map(cities.map((city) => [city.name.replace('市', ''), city]))
    const centerOf = {}
    geojson.features.forEach((feature) => {
      centerOf[(feature.properties.name || '').replace('市', '')] = feature.properties.centroid || feature.properties.center
    })
    const centers = cities
      .map((city) => {
        const center = centerOf[city.name.replace('市', '')]
        if (!center) return null
        const [x, y] = project(center)
        return { name: city.name.replace('市', ''), x, y }
      })
      .filter(Boolean)

    const mapBuilder = (context) => {
      mapResult = buildMap({
        geojson,
        project,
        resolveStyle: (feature) => {
          const name = (feature.properties?.name || '').replace('市', '')
          return cityMap.has(name)
            ? { depth: CITY_DEPTH, topColor: INK_CITY[name] || '#b7d3c2', highlight: true }
            : { depth: PLAIN_DEPTH }
        },
        plainDepth: PLAIN_DEPTH,
        cityDepth: CITY_DEPTH,
        batch: true,
        lod: { lowStride: 2, switchDistance: 130, threshold: 0.25 },
        topOutline: true,
        plainColor: '#dce9e0',
        register: context.register,
      })
      mapResult.cityPicks.forEach((pick) => {
        const city = cityMap.get(pick.name)
        if (!city) return
        pick.city = city
        if (pick.mesh.userData?.pick) pick.mesh.userData.pick.city = city
      })
      mapResult.group.rotation.x = 0 // MapRenderer 的 mapRoot 已旋转 -90°
      context.mapRoot.add(mapResult.group)
    }

    const fxBuilder = (context) => {
      const ground = buildGroundFx({
        visible: false,
        glow: { texture: makeGlowTexture(), color: '#ffffff', opacity: 0.16, visible: false },
        ripple: { color: '#27d8ff', opacity: 0.4 },
      })
      context.mapRoot.add(ground.group, makeInkRippleGroup())
      const shadow = createInkShadowMesh(makeInkShadowTexture())
      shadow.position.set(0, -26, -4.05)
      const particles = buildParticles()
      particles.visible = false
      const flowTexture = makeFlowTexture()
      const flights = buildFlights({ centers, hubName: '南宁', flowTexture, z: CITY_DEPTH, lift: 0.38, segments: 64, tubeRadius: 0.11, color: '#7f8781', opacity: 0.6 })
      beamsGroup = buildBeams({
        items: centers.map((center, index) => ({ x: center.x, y: center.y, height: 9 + index * 0.7, name: center.name })),
        cBottom: '#d98a76', cTop: '#c34a36', topOpacity: 0.32,
        glow: { texture: makeGlowTexture(), scale: 2.8, visible: false },
      }).group
      context.mapRoot.add(shadow, particles, flights, beamsGroup)
      const timer = createTimer()
      let raf = 0
      const tick = () => {
        timer.update()
        const t = timer.getElapsed()
        ground.spin.forEach(({ obj, speed }) => { obj.rotation.z += speed })
        ground.rings.forEach((ring) => {
          const p = (t * 0.45 + ring.userData.phase) % 1
          ring.scale.setScalar(14 + p * 34)
          ring.material.opacity = 0.38 * (1 - p)
        })
        flowTexture.offset.x -= 0.011
        particles.rotation.z = t * 0.03
        raf = requestAnimationFrame(tick)
      }
      tick()
      context.register({ dispose: () => cancelAnimationFrame(raf) })
    }

    const pickingStrategy = new RaycastPickingStrategy({
      get cityTargets() { return mapResult ? mapResult.cityPicks : [] },
      get plainMesh() { return mapResult ? mapResult.plainMesh : null },
      onDrill: (city) => handlers.onDrill?.(city),
      onPending: (name) => handlers.onPending?.(name),
      onHover: (info) => handlers.onHover?.(info),
    })

    const introStrategy = (context) => {
      if (handlers.skipIntro) {
        finishIntroNow({ cityGroups: mapResult.cityGroups, beams: beamsGroup.children })
        return
      }
      introTimeline = playIntro({
        mapRoot: context.mapRoot,
        camera: context.camera,
        cityGroups: mapResult.cityGroups,
        beams: beamsGroup.children,
        order: INTRO_ORDER,
        step: 2,
        lowDepthRatio: PLAIN_DEPTH / CITY_DEPTH,
      })
    }

    const labelStrategy = (context) => {
      const items = []
      geojson.features.forEach((feature) => {
        const name = (feature.properties.name || '').replace('市', '')
        const center = feature.properties.centroid || feature.properties.center
        if (!center) return
        const [x, y] = project(center)
        const city = cityMap.get(name)
        items.push({ name, x, y, z: (city ? CITY_DEPTH : PLAIN_DEPTH) + 0.25, className: city ? 'gx-map-label four' : 'gx-map-label' })
      })
      buildLabels(items, context.mapRoot)
    }

    renderer = createMapRenderer({
      type: 'province',
      mapBuilder,
      spotsBuilder: () => {},
      fxBuilder,
      pickingStrategy,
      introStrategy,
      labelStrategy,
      statsFactory: createStatsPanel,
      onContextLost: markWebGLLost,
      stage: { camera: { position: [0, 80, 100], minDistance: 40, maxDistance: 220, maxPolarAngle: 1.35 } },
    })
    renderer.mount(container)
    return null
  }

  function dispose(container) {
    renderer?.dispose()
    renderer = null
    mapResult = null
    beamsGroup = null
    introTimeline = null
  }

  function cancelIntro() {
    killIntro(introTimeline)
    introTimeline = null
  }

  return { init, dispose, cancelIntro }
}
