import * as THREE from 'three'

export interface PickCity { name: string; color?: string }
export interface PickAttraction { id: string; name: string; coord?: [number, number] }
export interface PickedInfo { name: string; city: PickCity | null }
export interface PickingStrategy { attach(dom: HTMLElement, camera: THREE.Camera): () => void }

export interface CityPickTarget { mesh: THREE.Object3D; name: string; city: PickCity | null; material?: THREE.MeshPhongMaterial }

export interface RaycastPickingOptions {
  cityTargets: CityPickTarget[]; plainMesh: THREE.Mesh | null
  onDrill: (city: PickCity) => void; onPending: (name: string) => void
  onHover: (info: { name: string; city: PickCity | null; x: number; y: number } | null) => void
}

export interface SpotPickTarget { beams: THREE.InstancedMesh; hits: THREE.InstancedMesh; items: Array<{ a: PickAttraction }> }

export interface SpotPickingOptions {
  target: SpotPickTarget; onPick: (attraction: PickAttraction) => void
  onHoverSpot: (info: { attraction: PickAttraction; x: number; y: number } | null) => void
}

interface PlainRange { start: number; end: number; name: string }

function bindPointer(
  dom: HTMLElement,
  onTap: (event: PointerEvent) => void,
  onHover: (event: PointerEvent) => void,
): () => void {
  let down: [number, number] | null = null
  const handleDown = (event: PointerEvent): void => { down = [event.clientX, event.clientY] }
  const handleUp = (event: PointerEvent): void => {
    if (!down || Math.hypot(event.clientX - down[0], event.clientY - down[1]) > 6) return
    onTap(event)
  }
  dom.addEventListener('pointerdown', handleDown)
  dom.addEventListener('pointerup', handleUp)
  dom.addEventListener('pointermove', onHover)
  return () => {
    dom.removeEventListener('pointerdown', handleDown)
    dom.removeEventListener('pointerup', handleUp)
    dom.removeEventListener('pointermove', onHover)
  }
}

function toNdc(dom: HTMLElement, event: PointerEvent, ndc: THREE.Vector2): void {
  const rect = dom.getBoundingClientRect()
  ndc.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
}

/** 省图拾取：合并网格按 faceIndex 落段查市名，LOD 沿父链回溯。复制自 useGuangxiMap3d.js:733 */
function pickCity(
  event: PointerEvent, dom: HTMLElement, camera: THREE.Camera,
  raycaster: THREE.Raycaster, ndc: THREE.Vector2,
  targets: CityPickTarget[], plainMesh: THREE.Mesh | null,
): PickedInfo | null {
  toNdc(dom, event, ndc)
  raycaster.setFromCamera(ndc, camera)
  const objects: THREE.Object3D[] = targets.map((target) => target.mesh)
  if (plainMesh) objects.push(plainMesh)
  const hit = raycaster.intersectObjects(objects, true)[0]
  if (!hit) return null
  if (plainMesh && hit.object === plainMesh) {
    const ranges = (plainMesh.userData as { plainRanges?: PlainRange[] }).plainRanges ?? []
    const faceIndex = hit.faceIndex ?? -1
    const range = ranges.find((item) => faceIndex >= item.start && faceIndex < item.end)
    return range ? { name: range.name, city: null } : null
  }
  let node: THREE.Object3D | null = hit.object
  while (node) {
    const picked = (node.userData as { pick?: PickedInfo }).pick
    if (picked) return picked
    node = node.parent
  }
  return null
}

/** 城市拾取：InstancedMesh instanceId → 景点。复制自 useCityMap3d.js:365 */
function pickSpot(
  event: PointerEvent, dom: HTMLElement, camera: THREE.Camera,
  raycaster: THREE.Raycaster, ndc: THREE.Vector2, target: SpotPickTarget,
): PickAttraction | null {
  toNdc(dom, event, ndc)
  raycaster.setFromCamera(ndc, camera)
  const hit = raycaster.intersectObjects([target.beams, target.hits], false)[0]
  if (!hit || hit.instanceId == null) return null
  return target.items[hit.instanceId]?.a ?? null
}

export class RaycastPickingStrategy implements PickingStrategy {
  constructor(private readonly options: RaycastPickingOptions) {}

  attach(dom: HTMLElement, camera: THREE.Camera): () => void {
    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    let hoverName: string | null = null
    const pick = (event: PointerEvent): PickedInfo | null =>
      pickCity(event, dom, camera, raycaster, ndc, this.options.cityTargets, this.options.plainMesh)
    return bindPointer(dom, (event) => {
      const info = pick(event)
      if (!info) return
      if (info.city) this.options.onDrill(info.city)
      else this.options.onPending(info.name)
    }, (event) => {
      const info = pick(event)
      dom.style.cursor = info ? 'pointer' : 'grab'
      const name = info?.name ?? null
      if (name !== hoverName) {
        this.options.cityTargets.forEach((target) => {
          const material = target.material
          if (!material) return
          if (target.name === hoverName) material.emissive.setScalar(0)
          if (name && target.name === name) material.emissive.copy(material.color).multiplyScalar(0.35)
        })
        hoverName = name
      }
      this.options.onHover(info ? { name: info.name, city: info.city, x: event.clientX, y: event.clientY } : null)
    })
  }
}

export class SpotPickingStrategy implements PickingStrategy {
  constructor(private readonly options: SpotPickingOptions) {}

  attach(dom: HTMLElement, camera: THREE.Camera): () => void {
    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    const pick = (event: PointerEvent): PickAttraction | null =>
      pickSpot(event, dom, camera, raycaster, ndc, this.options.target)
    return bindPointer(dom, (event) => {
      const attraction = pick(event)
      if (attraction) this.options.onPick(attraction)
    }, (event) => {
      const attraction = pick(event)
      dom.style.cursor = attraction ? 'pointer' : 'grab'
      this.options.onHoverSpot(attraction ? { attraction, x: event.clientX, y: event.clientY } : null)
    })
  }
}

/** 大屏策略：不拾取、不注册监听 */
export class NoopPickingStrategy implements PickingStrategy {
  attach(): () => void {
    return () => undefined
  }
}
