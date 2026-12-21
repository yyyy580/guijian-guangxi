/**
 * 城市三维地图（4e-2 迁移版）：内部改走 src/three 的 createMapRenderer。
 * 对外仍返回 { init, dispose, flyTo }，CityMap.vue 无需改动。
 */
import { createVector3 } from '../three/lifecycle/factories'
import { createMapRenderer } from '../three/index'
import { makeProjector, normalizeRingWinding } from '../three/geo/geo'
import { buildDistricts, buildSpots } from '../three/scene/builders'
import { buildGroundFx, buildParticles, buildReflection } from '../three/scene/decorations'
import { flyTo as flyCamera } from '../three/scene/animations'
import { makeGlowTexture } from '../three/texture/textures'
import { SpotPickingStrategy } from '../three/picking/picking'
import { createStatsPanel } from './useStatsPanel'
import { getGeoJson } from '@/services/content.service'
import { markWebGLLost } from '@/utils/webgl'

const DEPTH = 2.2

export function useCityMap3d() {
  let renderer = null
  let mapRoot = null
  let camera = null
  let spots = []
  let spotResult = null

  async function init(container, { city, attractions, onPick, onHoverSpot }) {
    let geojson
    try {
      geojson = normalizeRingWinding(await getGeoJson(city.id))
      if (!geojson.features?.length) throw new Error('features 为空')
    } catch (err) {
      throw new Error(`${city.fullName}地图数据加载失败：${err.message}`)
    }
    const project = makeProjector(geojson)

    const mapBuilder = (context) => {
      mapRoot = context.mapRoot
      camera = context.camera
      const districts = buildDistricts({ geojson, project, depth: DEPTH })
      districts.rotation.x = 0 // MapRenderer 的 mapRoot 已旋转 -90°
      context.mapRoot.add(districts)
    }

    const spotsBuilder = (context) => {
      spotResult = buildSpots({ attractions, project, color: city.color, depth: DEPTH })
      spots = spotResult.spots
      context.mapRoot.add(spotResult.group)
    }

    const pickingStrategy = {
      attach(dom, cam) {
        if (!spotResult || !spotResult.hits) return () => {}
        const strategy = new SpotPickingStrategy({
          target: { beams: spotResult.hits, hits: spotResult.hits, items: spotResult.spots },
          onPick,
          onHoverSpot,
        })
        return strategy.attach(dom, cam)
      },
    }

    const fxBuilder = (context) => {
      const ground = buildGroundFx({
        visible: false,
        glow: { texture: makeGlowTexture(), color: city.color, opacity: 0.08, visible: false },
        ripple: { color: city.color, opacity: 0.2 },
      })
      context.mapRoot.add(ground.group)
      const particles = buildParticles({ count: 380, opacity: 0.8, zMax: 13 })
      particles.visible = false
      context.mapRoot.add(particles)
      context.mapRoot.add(buildReflection(context.mapRoot, {
        predicate: (object) => object.isMesh && object.userData.district === 'merged',
      }))
    }

    renderer = createMapRenderer({
      type: 'city',
      mapBuilder,
      spotsBuilder,
      fxBuilder,
      pickingStrategy,
      introStrategy: () => {},
      labelStrategy: () => {},
      statsFactory: createStatsPanel,
      onContextLost: markWebGLLost,
      stage: {
        camera: { position: [0, 72, 92], minDistance: 30, maxDistance: 200, maxPolarAngle: 1.35 },
      },
    })
    renderer.mount(container)
  }

  function dispose(container) {
    renderer?.dispose()
    renderer = null
    mapRoot = null
    camera = null
    spots = []
    spotResult = null
  }

  function flyTo(attractionId, { onArrive } = {}) {
    if (!renderer || !camera || !mapRoot) {
      onArrive?.()
      return
    }
    // MapRenderer 未暴露 OrbitControls，使用代理对象保持动画接口一致（target 由真实控制器保持）
    flyCamera({
      attractionId,
      items: spots,
      camera,
      controls: { enabled: true, target: createVector3() },
      mapRoot,
      baseZ: DEPTH,
      onArrive,
    })
  }

  return { init, dispose, flyTo }
}
