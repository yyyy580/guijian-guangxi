import * as THREE from 'three'
import gsap from 'gsap'
interface IntroOptions {
  mapRoot: THREE.Object3D
  camera: THREE.PerspectiveCamera
  cityGroups: Record<string, THREE.Group>
  beams: THREE.Object3D[]
  order: string[]
  step?: number
  lowDepthRatio?: number
}
function findSprite(object: THREE.Object3D): THREE.Sprite | null {
  const sprite = object.children.find((child) => child instanceof THREE.Sprite)
  return sprite instanceof THREE.Sprite ? sprite : null
}
/** 开卷动画：地形升起 + 四城依次拔起。复制自 useGuangxiMap3d.js:787 */
export function playIntro({ mapRoot, camera, cityGroups, beams, order, step = 2, lowDepthRatio = 0.48 }: IntroOptions): gsap.core.Timeline {
  Object.values(cityGroups).forEach((group) => { group.scale.z = lowDepthRatio })
  const timeline = gsap.timeline()
  timeline.from(mapRoot.scale, { x: 0.55, y: 0.55, z: 0.55, duration: 2.2, ease: 'power2.out' }, 0)
  timeline.from(camera.position, { y: 150, z: 185, duration: 2.6, ease: 'power3.out' }, 0)
  order.forEach((name, index) => {
    const group = cityGroups[name]
    const at = 2.2 + index * step
    if (group) timeline.to(group.scale, { z: 1, duration: 0.9, ease: 'power2.inOut' }, at)
    const beam = beams.find((item) => item.userData.cityKey === name)
    if (!beam) return
    timeline.fromTo(beam.scale, { z: 0.01 }, { z: 1, duration: 0.9, ease: 'power2.out' }, at + 0.15)
    const sprite = findSprite(beam)
    if (sprite) timeline.to(sprite.material, { opacity: 1, duration: 0.5 }, at + 0.6)
  })
  return timeline
}
/** 二次进入：跳过动画直接终态。复制自 useGuangxiMap3d.js:807 */
export function finishIntroNow({ cityGroups, beams }: Pick<IntroOptions, 'cityGroups' | 'beams'>): void {
  Object.values(cityGroups).forEach((group) => { group.scale.z = 1 })
  beams.forEach((beam) => {
    beam.scale.z = 1
    const sprite = findSprite(beam)
    if (sprite) sprite.material.opacity = 1
  })
}
/** 中断开卷动画。复制自 useGuangxiMap3d.js:936 */
export function cancelIntro(timeline: gsap.core.Timeline | null): void {
  timeline?.kill()
}

interface FlyToOptions {
  attractionId: string
  items: Array<{ a: { id: string }; x: number; y: number; h: number }>
  camera: THREE.PerspectiveCamera
  controls: { enabled: boolean; target: THREE.Vector3 }
  mapRoot: THREE.Object3D
  baseZ?: number
  duration?: number
  destOffset?: [number, number, number]
  ctrlLift?: number
  onArrive?: () => void
}

/** 景点飞行运镜：二次贝塞尔先升后俯冲。复制自 useCityMap3d.js:538，返回 tween 供中断 */
export function flyTo({ attractionId, items, camera, controls, mapRoot, baseZ = 2.2, duration = 1.25, destOffset = [0, 10, 18], ctrlLift = 16, onArrive }: FlyToOptions): gsap.core.Tween | null {
  const item = items.find((entry) => entry.a.id === attractionId)
  if (!item) {
    onArrive?.()
    return null
  }
  const target = mapRoot.localToWorld(new THREE.Vector3(item.x, item.y, baseZ + item.h * 0.5))
  controls.enabled = false
  const from = camera.position.clone()
  const fromLook = controls.target.clone()
  const destination = target.clone().add(new THREE.Vector3(...destOffset))
  const control = from.clone().lerp(destination, 0.45)
  control.y += ctrlLift
  const state = { t: 0 }
  const curve = new THREE.QuadraticBezierCurve3(from, control, destination)
  return gsap.to(state, {
    t: 1,
    duration,
    ease: 'power2.inOut',
    onUpdate: () => {
      camera.position.copy(curve.getPoint(state.t))
      controls.target.lerpVectors(fromLook, target, state.t)
    },
    onComplete: () => {
      controls.enabled = true
      onArrive?.()
    },
  })
}
