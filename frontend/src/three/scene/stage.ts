import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js'
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js'

export interface StageOptions {
  container: HTMLElement
  camera: {
    position: [number, number, number]
    target?: [number, number, number]
    fov?: number
    near?: number
    far?: number
    minDistance?: number
    maxDistance?: number
    maxPolarAngle?: number
  }
  renderer?: {
    alpha?: boolean
    clearColor?: number | null
    dprLow?: number
    dprHigh?: number
    lowCores?: number
    infoAutoReset?: boolean
  }
  composer?: { enabled?: boolean }
  scene?: {
    background?: THREE.ColorRepresentation | null
    fog?: { color: THREE.ColorRepresentation; near: number; far: number } | null
  }
  onContextLost?: () => void
}

export interface StageHandles {
  scene: THREE.Scene
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer
  controls: OrbitControls
  composer: EffectComposer | null
  width: number
  height: number
  /** 移除 webglcontextlost 监听（destroy 时在 forceContextLoss 之前调用，避免正常销毁误报丢失） */
  disposeContextLost: () => void
}

/** 三场景共同脚手架：场景/相机/渲染器/控制器/光照/后期。合并自三份 init 骨架 */
export function createStage(options: StageOptions): StageHandles {
  const { container } = options
  const width = container.clientWidth || window.innerWidth
  const height = container.clientHeight || window.innerHeight
  const scene = new THREE.Scene()
  scene.background = options.scene?.background == null ? null : new THREE.Color(options.scene.background)
  const fog = options.scene?.fog
  scene.fog = fog === null ? null : new THREE.Fog(fog?.color ?? '#dfe8e3', fog?.near ?? 120, fog?.far ?? 300)

  const camera = new THREE.PerspectiveCamera(options.camera.fov ?? 46, width / height, options.camera.near ?? 0.1, options.camera.far ?? 1000)
  camera.position.set(...options.camera.position)

  const rendererOptions = options.renderer ?? {}
  const alpha = rendererOptions.alpha ?? true
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha })
  if (alpha) renderer.setClearColor(rendererOptions.clearColor ?? 0x000000, 0)
  const lowCores = rendererOptions.lowCores ?? 4
  const dprCap = (navigator.hardwareConcurrency || 8) <= lowCores
    ? (rendererOptions.dprLow ?? 1.25)
    : (rendererOptions.dprHigh ?? 1.75)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, dprCap))
  renderer.setSize(width, height)
  renderer.info.autoReset = rendererOptions.infoAutoReset ?? false
  container.appendChild(renderer.domElement)
  const handleContextLost = (event: Event): void => {
    event.preventDefault()
    options.onContextLost?.()
  }
  renderer.domElement.addEventListener('webglcontextlost', handleContextLost)
  const disposeContextLost = (): void => {
    renderer.domElement.removeEventListener('webglcontextlost', handleContextLost)
  }

  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.minDistance = options.camera.minDistance ?? 40
  controls.maxDistance = options.camera.maxDistance ?? 220
  controls.maxPolarAngle = options.camera.maxPolarAngle ?? 1.35
  controls.target.set(...(options.camera.target ?? [0, 0, 0]))

  scene.add(new THREE.HemisphereLight('#ffffff', '#cfd8cc', 0.9))
  scene.add(new THREE.AmbientLight('#ffffff', 0.65))
  const sun = new THREE.DirectionalLight('#fff8e8', 1.1)
  sun.position.set(60, 90, 40)
  scene.add(sun)
  const fill = new THREE.DirectionalLight('#dfe8e3', 0.35)
  fill.position.set(-70, 40, -50)
  scene.add(fill)

  let composer: EffectComposer | null = null
  if (options.composer?.enabled ?? true) {
    composer = new EffectComposer(renderer)
    composer.addPass(new RenderPass(scene, camera))
    composer.addPass(new OutputPass())
  }
  return { scene, camera, renderer, controls, composer, width, height, disposeContextLost }
}

/** 渲染循环骨架：每帧回调 elapsed，返回停止函数 */
export function animate(timer: THREE.Timer, frame: (elapsed: number) => void): () => void {
  let rafId = 0
  const loop = (): void => {
    timer.update()
    frame(timer.getElapsed())
    rafId = requestAnimationFrame(loop)
  }
  loop()
  return () => cancelAnimationFrame(rafId)
}

export interface ResizeContext {
  container: HTMLElement
  camera: THREE.PerspectiveCamera
  renderer: THREE.WebGLRenderer
  composer: EffectComposer | null
  onSize?: (width: number, height: number) => void
}

type ResizableContainer = HTMLElement & { __gxOnResize?: () => void }

/** 尺寸自适应骨架：返回卸载函数 */
export function onResize(context: ResizeContext): () => void {
  const container = context.container as ResizableContainer
  const handler = (): void => {
    const width = context.container.clientWidth || window.innerWidth
    const height = context.container.clientHeight || window.innerHeight
    if (!width || !height) return
    context.camera.aspect = width / height
    context.camera.updateProjectionMatrix()
    context.renderer.setSize(width, height)
    context.composer?.setSize(width, height)
    context.onSize?.(width, height)
  }
  window.addEventListener('resize', handler)
  container.__gxOnResize = handler
  return () => {
    window.removeEventListener('resize', handler)
    delete container.__gxOnResize
  }
}
