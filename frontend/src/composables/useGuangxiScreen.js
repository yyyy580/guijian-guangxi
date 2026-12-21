/**
 * 广西 3D 数据大屏（4e-2 迁移版）：内部改走 src/three 的 createMapRenderer。
 * 对外仍返回 { init, dispose, setLayerVisible, setColorMode }，ScreenView.vue 无需改动。
 */
import { createTimer } from '../three/lifecycle/factories'
import gsap from 'gsap'
import { createMapRenderer } from '../three/index'
import { makeProjector, normalizeRingWinding } from '../three/geo/geo'
import { buildMap } from '../three/scene/builders'
import {
  buildDashLoops, buildRipple, buildBeams, buildFlights, buildParticles, buildLabels, buildReflection, makeInkRippleGroup,
} from '../three/scene/decorations'
import { makeGlowTexture, makeFlowTexture } from '../three/texture/textures'
import { NoopPickingStrategy } from '../three/picking/picking'
import { getGeoJson } from '@/services/content.service'
import { markWebGLLost } from '@/utils/webgl'

const DEPTH = 2.2
const PALETTE = ['#b7d8c5', '#cbe3d6', '#a9cdb8', '#c3ddcf']

export const CITY_POPULATION = {
  南宁市: 874, 玉林市: 580, 桂林市: 493, 贵港市: 432, 柳州市: 416,
  百色市: 357, 河池市: 342, 钦州市: 330, 梧州市: 282, 崇左市: 209,
  来宾市: 207, 贺州市: 201, 北海市: 185, 防城港市: 105,
}

export function useGuangxiScreen() {
  let renderer = null
  let mapRoot = null
  let layers = {}
  let labelObjects = []
  let colorables = []

  async function init(container) {
    let geojson
    try {
      geojson = normalizeRingWinding(await getGeoJson('guangxi'))
      if (!geojson.features?.length) throw new Error('features 为空')
    } catch (err) {
      throw new Error(`广西地图数据加载失败：${err.message}`)
    }
    const project = makeProjector(geojson)
    const centers = geojson.features
      .map((feature) => {
        const center = feature.properties.centroid || feature.properties.center
        if (!center) return null
        const [x, y] = project(center)
        return { name: feature.properties.name, x, y }
      })
      .filter(Boolean)

    const mapBuilder = (context) => {
      mapRoot = context.mapRoot
      const result = buildMap({
        geojson,
        project,
        resolveStyle: (_feature, index) => ({ depth: DEPTH, topColor: PALETTE[index % PALETTE.length] }),
        plainDepth: DEPTH,
        batch: false,
        topOutline: false,
      })
      result.group.rotation.x = 0 // MapRenderer 的 mapRoot 已旋转 -90°
      colorables = result.colorables
      context.mapRoot.add(result.group)
    }

    const fxBuilder = (context) => {
      layers = {}
      const reflection = buildReflection(context.mapRoot)
      layers.reflection = reflection
      context.mapRoot.add(reflection)
      const dash = buildDashLoops()
      dash.group.visible = false
      layers.ring = dash.group
      context.mapRoot.add(dash.group)
      const ripple = buildRipple({ color: '#8f8b80', opacity: 0.18, z: -0.8 })
      ripple.group.visible = false
      layers.ripple = ripple.group
      context.mapRoot.add(ripple.group)
      const beams = buildBeams({
        items: centers.map((center) => {
          const population = CITY_POPULATION[center.name] || 100
          return { x: center.x, y: center.y, height: 4 + (population / 874) * 15, name: center.name }
        }),
        cBottom: '#4a7c8e', cTop: '#8fb6c2', radiusTop: 0.32, radiusBottom: 0.55, topOpacity: 0.3,
        glow: { texture: makeGlowTexture(), scale: 3.4, visible: false },
      }).group
      layers.beams = beams
      context.mapRoot.add(beams)
      const flowTexture = makeFlowTexture()
      const flights = buildFlights({
        centers,
        hubName: '南宁市',
        flowTexture,
        z: DEPTH,
        lift: 0.32,
        segments: 72,
        tubeRadius: 0.14,
        color: '#6f7a74',
        landing: { color: '#4a7c8e', inner: 0.5, outer: 0.72, opacity: 0.2 },
      })
      layers.flights = flights
      context.mapRoot.add(flights)
      const particles = buildParticles({ count: 620, size: 0.85, opacity: 0.85, rangeX: 1.5, rangeY: 1.3, zMax: 16, glowInner: 'rgba(230,225,210,1)' })
      particles.visible = false
      layers.particles = particles
      context.mapRoot.add(particles)
      context.mapRoot.add(makeInkRippleGroup())
      const labelItems = geojson.features.map((feature) => {
        const center = feature.properties.centroid || feature.properties.center
        if (!center) return null
        const [x, y] = project(center)
        const name = feature.properties.name
        return {
          name,
          x,
          y,
          z: DEPTH + 3,
          className: 'gx-label',
          html: `<b>${name.replace('市', '')}</b><span>${CITY_POPULATION[name]}万</span>`,
        }
      }).filter(Boolean)
      labelObjects = buildLabels(labelItems, context.mapRoot)
      const timer = createTimer()
      let raf = 0
      const tick = () => {
        timer.update()
        const t = timer.getElapsed()
        dash.loops.forEach((loop, index) => { loop.rotation.z += (index % 2 ? -1 : 1) * 0.0016 })
        ripple.rings.forEach((ring) => {
          const p = (t * 0.25 + ring.userData.phase) % 1
          ring.scale.setScalar(12 + p * 30)
          ring.material.opacity = 0.3 * (1 - p)
        })
        flowTexture.offset.x -= 0.011
        particles.rotation.z = t * 0.03
        raf = requestAnimationFrame(tick)
      }
      tick()
      context.register({ dispose: () => cancelAnimationFrame(raf) })
    }

    renderer = createMapRenderer({
      type: 'screen',
      mapBuilder,
      spotsBuilder: () => {},
      fxBuilder,
      pickingStrategy: new NoopPickingStrategy(),
      introStrategy: (context) => {
        gsap.from(context.camera.position, { y: 170, z: 190, duration: 1.8, ease: 'power3.out' })
        gsap.from(context.mapRoot.scale, { x: 0.6, y: 0.6, z: 0.6, duration: 1.6, ease: 'power2.out' })
      },
      labelStrategy: () => {},
      onContextLost: markWebGLLost,
      stage: {
        camera: { position: [0, 84, 104], minDistance: 40, maxDistance: 220, maxPolarAngle: 1.35 },
        scene: { background: '#f4f0e6' },
        renderer: { alpha: false, dprLow: 2, dprHigh: 2, lowCores: 4, infoAutoReset: true },
      },
    })
    renderer.mount(container)
    return { setLayerVisible, setColorMode }
  }

  function setLayerVisible(key, visible) {
    if (key === 'labels') {
      labelObjects.forEach((object) => { object.visible = visible })
      return
    }
    if (key === 'blocks') return
    if (layers[key]) layers[key].visible = visible
  }

  function setColorMode(colorful) {
    colorables.forEach(({ group, tinted, plain }) => {
      group.children.forEach((child) => {
        if (!child.isMesh) return
        const side = Array.isArray(child.material) ? child.material[1] : undefined
        child.material = [colorful ? tinted : plain, side]
      })
    })
  }

  function dispose(container) {
    renderer?.dispose()
    renderer = null
    mapRoot = null
    layers = {}
    labelObjects = []
    colorables = []
  }

  return { init, dispose, setLayerVisible, setColorMode }
}
