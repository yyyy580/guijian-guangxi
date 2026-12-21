/**
 * 阶段 7 R-04：为 JS 模块补充类型声明（TS7016）。
 * 通过 tsconfig paths 的 `@/*` → `src/*` 映射匹配真实模块路径。
 * 各模块独立声明，不互相 import（块内仅 import type），未知字段用 [key: string]: unknown 兜底。
 * 声明必须与对应 `.js` 文件的真实导出逐字对齐；`.js` 增删导出时同步维护本文件。
 */

declare module '@/utils/webgl' {
  import type { Ref } from 'vue'

  /** 探测浏览器是否支持 WebGL；异常返回 false（不抛错） */
  export function isWebGLAvailable(): boolean
  /** 标记 WebGL 上下文已丢失（触发响应式 2D 降级） */
  export function markWebGLLost(): void
  /** 重置丢失标志（仅测试用） */
  export function resetWebGLLost(): void
  /** 供组件 computed 响应式读取 */
  export function useWebGLLost(): Ref<boolean>
}

declare module '@/config/feature.flags' {
  /** 首页山水画水面流光配置 */
  export interface RiverFlowConfig {
    enabled: boolean
    speed: number
    direction: number
    opacity: number
  }

  /** 全站功能开关（与 feature.flags.js 默认导出逐字对齐） */
  export interface FeatureFlags {
    /** 3D 浮雕地图（Three.js：省图 + 四城地图 + 数据大屏） */
    map3D: boolean
    /** 2D SVG 降级地图（答辩无 WebGL 时切换） */
    map2DFallback: boolean
    /** 景点飞行运镜 */
    flyTransition: boolean
    /** hover/进入城市时欢迎语音 */
    voiceWelcome: boolean
    /** 城市下钻转场动画 */
    cityDrilldown: boolean
    /** 宣纸青绿主题层 */
    inkTheme: boolean
    /** 首页山水画水面流光 */
    riverFlow: RiverFlowConfig
    /** 唤醒风景：静照切 AI 图生视频 */
    awakenVideo: boolean
    /** RAG 知识问答 */
    ragChat: boolean
    /** AI 讲解员：流式字幕 + 真 TTS */
    ttsNarrator: boolean
    /** 语音提问（Web Speech API 语音转文字） */
    sttInput: boolean
    /** 未知字段兜底 */
    [key: string]: unknown
  }

  const flags: FeatureFlags
  export default flags
}

declare module '@/stores/app' {
  /** 城市对象（与 content/cities.json 结构对齐；除 id/name 外均可缺省） */
  export interface CityInfo {
    id: string
    name: string
    fullName?: string
    adcode?: number
    coord?: [number, number]
    color?: string
    colorName?: string
    welcome?: string
    slogan?: string
    pillarHeight?: number
    attractions?: string[]
    [key: string]: unknown
  }

  /** 景点对象（与 content/attractions/*.json 结构对齐；除 id/name 外均可缺省） */
  export interface AttractionInfo {
    id: string
    name: string
    cityId?: string
    coord?: [number, number]
    status?: string
    tags?: string[]
    summary?: string
    narrative?: { geo: string; legend: string; history: string; extended: string }
    assets?: { cover?: string; gallery?: string[]; awakenVideo?: string }
    [key: string]: unknown
  }

  /** Pinia store 实例（与 stores/app.js 的 state/getters/actions 逐字对齐） */
  export interface AppStore {
    // state
    cities: CityInfo[]
    attractions: Record<string, AttractionInfo>
    currentCity: CityInfo | null
    currentAttraction: AttractionInfo | null
    provinceReady: boolean
    // getters
    cityAttractions: AttractionInfo[]
    // actions
    setCities(cities: CityInfo[]): void
    setAttractions(list: AttractionInfo[]): void
    selectCity(city: CityInfo): void
    backToProvince(): void
    openAttraction(attraction: AttractionInfo): void
    closeAttraction(): void
    setProvinceReady(): void
    [key: string]: unknown
  }

  export function useAppStore(): AppStore
}

declare module '@/composables/useGuangxiMap3d' {
  import type { CanvasTexture, ShaderMaterial, Group } from 'three'
  import type { CityInfo } from '@/stores/app'

  /** 省图 3D 悬停信息（与 picking 策略 onHover 载荷对齐） */
  export interface GuangxiMapHoverInfo {
    name: string
    city: CityInfo | null
    x: number
    y: number
  }

  /** 省图 3D 初始化入参（MapStageHost.vue 传入） */
  export interface GuangxiMap3dHandlers {
    cities: CityInfo[]
    skipIntro?: boolean
    onDrill?: (city: CityInfo) => void
    onPending?: (name: string) => void
    onHover?: (info: GuangxiMapHoverInfo | null) => void
    [key: string]: unknown
  }

  /** 省图 3D 实例（init / dispose / cancelIntro） */
  export interface GuangxiMap3dApi {
    init(container: HTMLElement, handlers: GuangxiMap3dHandlers): Promise<null>
    dispose(container?: HTMLElement): void
    cancelIntro(): void
  }

  export function useGuangxiMap3d(): GuangxiMap3dApi

  // 模块级 re-export（对应 useGuangxiMap3d.js L17-19）
  export function makeTerrainTexture(options?: { base?: string }): CanvasTexture
  export function makeGlowTexture(inner?: string, outer?: string): CanvasTexture
  export function makeSideMaterial(depth: number, options?: { cBottom?: string; cTop?: string; cEdge?: string }): ShaderMaterial
  /** 实际实现（three/geo/geo.ts）要求入参含 features 数组，原地归一后返回同一对象 */
  export function normalizeRingWinding<T extends { features: unknown[] }>(geojson: T): T
  export function makeInkRippleGroup(options?: { radii?: number[]; color?: string; z?: number }): Group
}

declare module '@/composables/useCityMap3d' {
  import type { AttractionInfo, CityInfo } from '@/stores/app'

  /** 城市图景点悬停信息 */
  export interface CityMapHoverSpotInfo {
    attraction: AttractionInfo
    x: number
    y: number
  }

  /** 城市图 3D 初始化入参（CityMap.vue 传入） */
  export interface CityMap3dInitOptions {
    city: CityInfo
    attractions: AttractionInfo[]
    onPick?: (attraction: AttractionInfo) => void
    onHoverSpot?: (info: CityMapHoverSpotInfo | null) => void
    [key: string]: unknown
  }

  export interface CityMap3dApi {
    init(container: HTMLElement, options: CityMap3dInitOptions): Promise<void>
    dispose(container?: HTMLElement): void
    flyTo(attractionId: string, options?: { onArrive?: () => void }): void
  }

  export function useCityMap3d(): CityMap3dApi
}

declare module '@/composables/useGuangxiScreen' {
  /** init() 实际返回的控制句柄（useGuangxiScreen.js L162） */
  export interface GuangxiScreenInitResult {
    setLayerVisible(key: string, visible: boolean): void
    setColorMode(colorful: boolean): void
  }

  export interface GuangxiScreenApi {
    init(container: HTMLElement): Promise<GuangxiScreenInitResult>
    dispose(container?: HTMLElement): void
    setLayerVisible(key: string, visible: boolean): void
    setColorMode(colorful: boolean): void
  }

  export function useGuangxiScreen(): GuangxiScreenApi

  /** 14 地级市人口数据（单位：万；数据大屏光柱高度依据） */
  export const CITY_POPULATION: Record<string, number>
}

declare module '@/composables/useAttractionState' {
  import type { ComputedRef, Ref } from 'vue'
  import type { AttractionInfo, AppStore, CityInfo } from '@/stores/app'
  import type { FeatureFlags } from '@/config/feature.flags'

  /** useAttractionState 返回的状态对象（与 6g-4a 版 return 逐字对齐） */
  export interface AttractionState {
    store: AppStore
    flags: FeatureFlags
    attraction: ComputedRef<AttractionInfo | null>
    city: ComputedRef<CityInfo | null>
    cityColor: ComputedRef<string>
    tab: Ref<string>
    coverError: Ref<boolean>
    cover: ComputedRef<string>
    bgLoaded: Ref<boolean>
    awakened: Ref<boolean>
    videoReady: Ref<boolean>
    videoError: Ref<boolean>
    awakenVideo: ComputedRef<string>
    onAwaken(): void
    onVideoReady(e?: Event | { target?: HTMLVideoElement | null }): void
    onVideoError(): void
    [key: string]: unknown
  }

  export function useAttractionState(): AttractionState
}

declare module '@/composables/useTts' {
  /** 一次服务端 TTS 不可用时的静默切换记录（recordTtsFallback 写入内存日志） */
  export interface TtsFallbackEvent {
    at: string
    status: number
    code: string | null
    reason: string
    detail: string
    mode: string
  }

  /** 智能挑选最优中文音色：在线自然音色 > 本地音色 > 浏览器默认；不可用返回 null */
  export function pickBestVoice(): SpeechSynthesisVoice | null
  /** 停止所有本地朗读（speechSynthesis.cancel） */
  export function stopSpeaking(): void
  /** 语音队列是否繁忙 */
  export function isTtsBusy(): boolean
  /** 是否已有句子进入语音队列 */
  export function ttsQueueActive(): boolean
  /** 读取本次会话的 TTS 静默切换记录（返回副本） */
  export function getTtsFallbackEvents(): TtsFallbackEvent[]
  /** 入队一句并立即预取音频 */
  export function enqueueTtsSentence(
    text: string,
    opts?: { onPlay?: () => void; onAllPlayed?: () => void },
  ): void
  /** 清空队列并打断当前播放 */
  export function clearTtsQueue(): void
}

declare module '@/composables/useStt' {
  interface StartListeningOptions {
    onText?: (text: string) => void
    onFinal?: (text: string) => void
    onError?: (code: string) => void
    onDone?: (text: string) => void
  }

  /** 会话控制器：仅暴露 stop() 手动结束识别 */
  interface SttController {
    stop(): void
  }

  /** 浏览器是否支持语音识别（Chrome/Edge 提供 webkit 前缀实现） */
  export function sttSupported(): boolean
  /** 开启一段语音识别；不支持或启动失败时返回 null（走 onError / onDone 回调） */
  export function startListening(opts?: StartListeningOptions): SttController | null
}

declare module '@/composables/useVoice' {
  import type { CityInfo } from '@/stores/app'

  /** 浏览器本地语音朗读（speechSynthesis）；受 flags.voiceWelcome 控制 */
  export function speak(text: string): void
  /** 整段朗读（讲解员真 TTS 失败时的兜底）；先 cancel 再播，支持结束回调 */
  export function speakFull(text: string, onend?: () => void): void
  /** 城市欢迎语彩蛋：每次会话每城只播一次 */
  export function welcomeOnce(city: CityInfo): void

  // 9 个 re-export（与 useVoice.js L5-13 逐字对齐，一个都不能少）
  export {
    pickBestVoice,
    stopSpeaking,
    isTtsBusy,
    ttsQueueActive,
    getTtsFallbackEvents,
    enqueueTtsSentence,
    clearTtsQueue,
  } from '@/composables/useTts'
  export { sttSupported, startListening } from '@/composables/useStt'
}

declare module '@/composables/useChatPanelState' {
  import type { ComputedRef, Ref } from 'vue'

  /** 工具调用（tool_call 事件） */
  export interface ToolCall { name: string; status: string; summary: string }
  /** 计划项（plan.days[].items[]） */
  export interface PlanItem { attractionId: string; title: string; period: string }
  /** 知识来源（对应 chat.service ChatSourceItem：仅 attractionId/title，无 period） */
  export interface ChatSource { attractionId: string; title: string }
  /** 计划日（plan.days[]） */
  export interface PlanDay { day: number; cityId: string; items: PlanItem[] }
  /** 消息（与 useChatPanelState.js L8-12 JSDoc @typedef 对齐） */
  export interface ChatMessage {
    role: 'user' | 'assistant'
    text: string
    image?: string
    vision?: 'result' | 'degraded'
    sources?: ChatSource[]
    plan?: PlanDay[]
    tools?: ToolCall[]
    [key: string]: unknown
  }

  /** useChatPanelState 返回对象（与 useChatPanelState.js L123 return 逐字对齐） */
  export interface ChatPanelState {
    messages: Ref<ChatMessage[]>
    streaming: Ref<boolean>
    thinking: Ref<boolean>
    quickQuestions: string[]
    placeholder: ComputedRef<string>
    draft: Ref<string>
    degraded: Ref<boolean>
    ask(q: string): void
    onPickImage(file: File): Promise<void>
    close(): void
    [key: string]: unknown
  }

  export function useChatPanelState(): ChatPanelState
}

declare module '@/composables/useNarratorState' {
  import type { ComputedRef, Ref } from 'vue'

  /** useNarratorState 返回对象（与 useNarratorState.js L96 return 逐字对齐） */
  export interface NarratorState {
    subtitle: Ref<string>
    playing: Ref<boolean>
    loading: Ref<boolean>
    ttsMode: ComputedRef<string>
    toggle(): void
    stop(): void
    [key: string]: unknown
  }

  export function useNarratorState(): NarratorState
}
