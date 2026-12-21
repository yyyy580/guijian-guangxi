<script lang="ts">
// 模块级单例：开卷动画只在首次进省图播一次，返回省图直接呈现终态。
let introPlayed = false
</script>

<script setup lang="ts">
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { ElMessage } from 'element-plus'
import { useAppStore } from '@/stores/app'
import { useGuangxiMap3d } from '@/composables/useGuangxiMap3d'
import InkScenery from '@/components/InkScenery.vue'
import { isWebGLAvailable, useWebGLLost } from '@/utils/webgl'
import Map2D from '@/components/Map2D.vue'
import flags from '@/config/feature.flags'

interface StageApi {
  init: (element: HTMLElement, handlers: Record<string, unknown>) => Promise<unknown>
  dispose: (element: HTMLElement) => void
  cancelIntro: () => void
}

const props = withDefaults(defineProps<{ mode?: 'province' | 'city' | 'screen' }>(), { mode: 'province' })
const emit = defineEmits<{
  drill: [city: unknown]
  pending: [name: string]
  hover: [info: { name: string; city: unknown; x: number; y: number } | null]
  ready: []
}>()
const stageRef = ref<HTMLElement | null>(null)
const store = useAppStore()
const stars = Array.from({ length: 130 }, () => ({
  left: `${(Math.random() * 100).toFixed(2)}%`,
  top: `${(Math.random() * 100).toFixed(2)}%`,
  width: `${(Math.random() * 1.6 + 0.7).toFixed(2)}px`,
  height: `${(Math.random() * 1.6 + 0.7).toFixed(2)}px`,
  animationDelay: `${(Math.random() * 6).toFixed(2)}s`,
  animationDuration: `${(Math.random() * 3 + 3).toFixed(2)}s`,
}))
let api: StageApi | null = null
const use2D = computed(() => ((!isWebGLAvailable() || !flags.map3D) && flags.map2DFallback) || useWebGLLost().value)
const use3D = computed(() => flags.map3D && isWebGLAvailable() && !useWebGLLost().value)

function onMap2DDrill(city: unknown): void { emit('drill', city) }
function onMap2DReady(): void { emit('ready') }

onMounted(async () => {
  if (props.mode !== 'province') {
    console.warn(`[MapStageHost] mode "${props.mode}" 暂未接入`)
    emit('ready')
    return
  }
  if (!use3D.value) {
    emit('ready')
    return
  }
  if (!stageRef.value) return
  api = useGuangxiMap3d() as StageApi
  try {
    await api.init(stageRef.value, {
      cities: store.cities,
      skipIntro: introPlayed,
      onDrill: (city: unknown) => emit('drill', city),
      onPending: (name: string) => emit('pending', name),
      onHover: (info: { name: string; city: unknown; x: number; y: number } | null) => emit('hover', info),
    })
    introPlayed = true
    emit('ready')
  } catch (err) {
    ElMessage.error((err as Error)?.message || '3D 地图初始化失败')
    emit('ready')
  }
})

onBeforeUnmount(() => {
  if (!api) return
  api.cancelIntro()
  if (stageRef.value) api.dispose(stageRef.value)
  api = null
})
</script>

<template>
  <div class="map-host">
    <div class="stage-bg" aria-hidden="true"></div>
    <div class="stage-mist" aria-hidden="true"><span class="cloud cloud-a"></span><span class="cloud cloud-b"></span><span class="cloud cloud-c"></span></div>
    <div class="nebula" aria-hidden="true"></div>
    <div class="starfield" aria-hidden="true"><span v-for="(s, i) in stars" :key="i" class="star" :style="s"></span><span class="meteor"></span></div>
    <div class="map-glow" aria-hidden="true"></div>
    <InkScenery />
    <Map2D v-if="use2D" mode="province" @drill="onMap2DDrill" @ready="onMap2DReady" />
    <div v-else-if="use3D" ref="stageRef" class="map-canvas" data-testid="map-3d" aria-label="广西3D地图"></div>
  </div>
</template>

<style scoped>
.map-host{position:absolute;inset:0}
.stage-bg{position:absolute;inset:0;z-index:-3;pointer-events:none;background-image:url('/shanshui-bg.jpg');background-size:cover;background-position:center}
.stage-bg::after{content:'';position:absolute;inset:0;background:rgba(245,240,230,.4)}
.stage-mist{position:absolute;inset:0;z-index:-1;overflow:hidden;pointer-events:none}
.cloud{position:absolute;display:block;border-radius:50%;background:#fff;opacity:.2;filter:blur(40px);will-change:transform;animation-timing-function:ease-in-out;animation-iteration-count:infinite;animation-direction:alternate}
.cloud-a{left:3%;top:15%;width:38%;height:16%;animation-name:cloud-drift-a;animation-duration:120s}
.cloud-b{right:1%;top:33%;width:46%;height:18%;animation-name:cloud-drift-b;animation-duration:160s;animation-delay:-40s}
.cloud-c{left:24%;bottom:13%;width:40%;height:15%;animation-name:cloud-drift-c;animation-duration:200s;animation-delay:-90s}
@keyframes cloud-drift-a{from{transform:translate3d(-2%,0,0) scale(1)}to{transform:translate3d(7%,3%,0) scale(1.08)}}
@keyframes cloud-drift-b{from{transform:translate3d(3%,0,0) scale(1.04)}to{transform:translate3d(-6%,-2%,0) scale(1)}}
@keyframes cloud-drift-c{from{transform:translate3d(0,2%,0) scale(1)}to{transform:translate3d(6%,-3%,0) scale(1.1)}}
.nebula{position:absolute;inset:0;pointer-events:none;background:radial-gradient(46% 60% at 8% 10%,rgba(38,198,218,.17) 0%,rgba(38,198,218,.04) 52%,transparent 74%),radial-gradient(44% 55% at 92% 6%,rgba(58,134,255,.17) 0%,rgba(58,134,255,.04) 52%,transparent 74%),radial-gradient(48% 58% at 5% 90%,rgba(230,57,70,.15) 0%,rgba(230,57,70,.04) 52%,transparent 74%),radial-gradient(46% 56% at 95% 92%,rgba(76,175,80,.15) 0%,rgba(76,175,80,.04) 52%,transparent 74%);animation:nebula-breathe 18s ease-in-out infinite}
@keyframes nebula-breathe{0%,100%{opacity:.85}50%{opacity:1}}
.starfield{position:absolute;inset:0;pointer-events:none;overflow:hidden}
.star{position:absolute;border-radius:50%;background:#e8f1f8;animation:star-twinkle 4s ease-in-out infinite}
@keyframes star-twinkle{0%,100%{opacity:.12}50%{opacity:.85}}
.meteor{position:absolute;top:14%;left:72%;width:130px;height:1.5px;border-radius:999px;background:linear-gradient(90deg,rgba(232,241,248,.95),transparent);opacity:0;transform:rotate(26deg);animation:meteor-fall 11s ease-in 5s infinite}
@keyframes meteor-fall{0%{opacity:0;transform:translate(0,0) rotate(26deg)}7%{opacity:0;transform:translate(-300px,146px) rotate(26deg)}100%{opacity:0;transform:translate(-300px,146px) rotate(26deg)}}
.map-glow{position:absolute;left:50%;bottom:-8%;width:74%;height:28%;transform:translateX(-50%);pointer-events:none;background:radial-gradient(50% 50% at 50% 50%,rgba(56,189,248,.16) 0%,rgba(56,189,248,.05) 45%,transparent 72%)}
.map-canvas{width:100%;height:100%;cursor:grab}
.map-canvas:active{cursor:grabbing}
:deep(.gx-label-layer){position:absolute;inset:0;pointer-events:none;overflow:hidden}
:deep(.gx-map-label){color:#eaf6ff;font-size:12px;letter-spacing:2px;white-space:nowrap;text-shadow:0 0 6px rgba(46,230,255,.9),0 0 14px rgba(0,180,255,.5),0 1px 3px rgba(0,0,0,.65)}
:deep(.gx-map-label.four){font-size:14.5px;font-weight:600;color:#fff;letter-spacing:3px}
/* ---------- inkTheme 水墨风覆盖（原 ink.css §8.7，6g-5c 迁入 scoped） ---------- */
html.ink-theme .map-canvas{position:relative;z-index:1}
</style>
