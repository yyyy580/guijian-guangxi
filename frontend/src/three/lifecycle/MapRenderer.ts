import * as THREE from 'three'
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js'
import { createStage, animate, onResize, type StageHandles, type StageOptions } from '../scene/stage'
import type { PickingStrategy } from '../picking/picking'
import type { Register } from '../geometry/geometry'
export interface MapRenderer {
  mount(element: HTMLElement): void
  resize(): void
  dispose(): void
  on(eventName: string, handler: (payload: unknown) => void): () => void
}
export interface BuildContext {
  mapRoot: THREE.Group
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer
  register: Register
}
export type MapBuilder = (context: BuildContext) => void
export type SpotsBuilder = (context: BuildContext) => void
export type FxBuilder = (context: BuildContext) => void
export type IntroStrategy = (context: BuildContext) => void
export type LabelStrategy = (context: BuildContext & { labelElement: HTMLElement; labelRenderer: CSS2DRenderer }) => void

export interface StatsPanel {
  update(renderer: THREE.WebGLRenderer): void
  dispose(): void
}
export interface MapRendererOptions {
  type: 'province' | 'city' | 'screen'
  mapBuilder: MapBuilder
  spotsBuilder: SpotsBuilder
  fxBuilder: FxBuilder
  pickingStrategy: PickingStrategy
  introStrategy: IntroStrategy
  labelStrategy: LabelStrategy
  statsFactory?: () => StatsPanel
  stage?: Partial<StageOptions>
  onContextLost?: () => void
}
type Disposable = { dispose?: () => void }

export class MapRendererImpl implements MapRenderer {
  private handles: StageHandles | null = null
  private labelRenderer: CSS2DRenderer | null = null
  private labelElement: HTMLElement | null = null
  private stats: StatsPanel | null = null
  private stopLoop: (() => void) | null = null
  private stopResize: (() => void) | null = null
  private detachPicking: (() => void) | null = null
  private readonly resources = new Set<Disposable>()
  private readonly listeners = new Map<string, Set<(payload: unknown) => void>>()
  private readonly register: Register = (resource) => {
    this.resources.add(resource as unknown as Disposable)
    return resource
  }

  constructor(private readonly options: MapRendererOptions) {}

  mount(element: HTMLElement): void {
    this.build(element)
  }

  resize(): void {
    window.dispatchEvent(new Event('resize'))
  }

  dispose(): void {
    this.destroy()
  }

  on(eventName: string, handler: (payload: unknown) => void): () => void {
    const handlers = this.listeners.get(eventName) ?? new Set<(payload: unknown) => void>()
    handlers.add(handler)
    this.listeners.set(eventName, handlers)
    return () => { handlers.delete(handler) }
  }

  private build(element: HTMLElement): void {
    const stage = createStage({ camera: { position: [0, 80, 100] }, ...this.options.stage, container: element, onContextLost: this.options.onContextLost })
    this.handles = stage
    const mapRoot = new THREE.Group()
    mapRoot.rotation.x = -Math.PI / 2
    stage.scene.add(mapRoot)
    const labelElement = document.createElement('div')
    labelElement.className = 'gx-label-layer'
    element.appendChild(labelElement)
    const labelRenderer = new CSS2DRenderer()
    labelRenderer.setSize(element.clientWidth || window.innerWidth, element.clientHeight || window.innerHeight)
    labelRenderer.domElement.className = 'gx-label-layer'
    labelElement.appendChild(labelRenderer.domElement)
    this.labelElement = labelElement
    this.labelRenderer = labelRenderer
    this.stats = this.options.statsFactory?.() ?? null
    const context: BuildContext = { mapRoot, scene: stage.scene, camera: stage.camera, renderer: stage.renderer, register: this.register }
    this.options.mapBuilder(context)
    this.options.spotsBuilder(context)
    this.options.fxBuilder(context)
    this.options.labelStrategy({ ...context, labelElement, labelRenderer })
    this.detachPicking = this.options.pickingStrategy.attach(stage.renderer.domElement, stage.camera)
    const timer = new THREE.Timer()
    this.stopLoop = animate(timer, () => {
      stage.controls.update()
      if (stage.composer) stage.composer.render()
      else stage.renderer.render(stage.scene, stage.camera)
      labelRenderer.render(stage.scene, stage.camera)
      this.stats?.update(stage.renderer)
    })
    this.stopResize = onResize({
      container: element,
      camera: stage.camera,
      renderer: stage.renderer,
      composer: stage.composer,
      onSize: (width, height) => labelRenderer.setSize(width, height),
    })
    this.options.introStrategy(context)
  }

  private destroy(): void {
    this.stopLoop?.()
    this.stopLoop = null
    this.stopResize?.()
    this.stopResize = null
    this.detachPicking?.()
    this.detachPicking = null
    this.handles?.controls.dispose()
    this.handles?.scene.traverse((object) => {
      const item = object as unknown as { geometry?: { dispose: () => void }; material?: THREE.Material | THREE.Material[] }
      item.geometry?.dispose()
      const materials = Array.isArray(item.material) ? item.material : [item.material]
      materials.forEach((material) => {
        (material as unknown as { map?: THREE.Texture } | undefined)?.map?.dispose()
        material?.dispose()
      })
    })
    this.resources.forEach((resource) => resource.dispose?.())
    this.resources.clear()
    this.handles?.composer?.dispose()
    this.handles?.renderer.dispose()
    this.handles?.disposeContextLost()
    this.handles?.renderer.forceContextLoss()
    const canvas = this.handles?.renderer.domElement
    canvas?.parentElement?.removeChild(canvas)
    this.labelElement?.remove()
    this.labelElement = null
    this.labelRenderer = null
    this.stats?.dispose()
    this.stats = null
    this.handles = null
    this.listeners.clear()
  }
}
