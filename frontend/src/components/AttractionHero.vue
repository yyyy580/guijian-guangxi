<template>
  <!-- 全屏背景墙：实拍图铺满整页固定不动，Ken Burns 缓放；无图时 CSS 艺术风景兜底 -->
  <div class="bg-layer" :class="{ immersed: awakened }" :style="{ '--c': cityColor }" aria-hidden="true">
    <img
      v-if="cover"
      class="bg-img"
      :class="{ loaded: bgLoaded }"
      :src="cover"
      alt=""
      @load="bgLoaded = true"
      @error="coverError = true"
    />
    <div v-else class="bg-art"></div>
    <!-- 唤醒视频层：首帧与静照对齐，就绪后淡入实现"无缝唤醒"；懒加载（点击才挂载）。
         点击唤醒是有效用户手势，浏览器允许带声音自动播放；若被策略拦截自动降级静音 -->
    <video
      v-if="awakened && !videoError"
      class="bg-video"
      data-testid="awaken-video"
      :class="{ ready: videoReady }"
      :src="awakenVideo"
      autoplay
      loop
      playsinline
      @canplay="emit('video-ready', $event)"
      @error="emit('video-error', $event)"
    ></video>
    <template v-if="!cover">
      <svg class="hills hills-far" viewBox="0 0 1440 320" preserveAspectRatio="none">
        <path d="M0,224 C240,140 420,190 640,150 C860,110 1080,180 1440,130 L1440,320 L0,320 Z" />
      </svg>
      <svg class="hills hills-near" viewBox="0 0 1440 320" preserveAspectRatio="none">
        <path d="M0,288 C200,220 480,260 720,230 C960,200 1200,260 1440,226 L1440,320 L0,320 Z" />
      </svg>
      <div class="sun"></div>
    </template>
    <div class="bg-shade"></div>
  </div>

  <!-- 视频加载失败降级提示：保留静景，文案逐字 C-08 -->
  <p v-if="videoError" class="awaken-fallback" data-testid="awaken-fallback">视频暂不可用，已为你保留静景。</p>

  <button class="back-btn" :class="{ dim: awakened }" @click="emit('back')">
    <span class="arrow">←</span> 返回{{ city?.name }}
  </button>

  <!-- 沉浸模式控制：唤醒后唯一常驻按钮，点击回到静照 -->
  <button v-if="awakened" class="unawaken-btn" @click="emit('awaken')">◻ 回到静照</button>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAppStore } from '@/stores/app'

interface HeroAttraction {
  name?: string
  assets?: { cover?: string; awakenVideo?: string }
}

const props = defineProps<{
  attraction: HeroAttraction
  awakened: boolean
  videoReady: boolean
  videoError: boolean
  awakenVideo: string
}>()

const emit = defineEmits<{
  awaken: []
  'video-ready': [event: Event]
  'video-error': [event: Event]
  back: []
}>()

const store = useAppStore()
const city = computed(() => store.currentCity)
const cityColor = computed(() => city.value?.color || 'var(--accent)')
const coverError = ref(false)
const bgLoaded = ref(false)
const cover = computed(() => (coverError.value ? '' : props.attraction?.assets?.cover || ''))
</script>

<style scoped>
/* ---------- 背景墙：fixed 铺满整页，滚动时纹丝不动 ---------- */
.bg-layer{position:fixed;inset:0;z-index:0;overflow:hidden}
.bg-img{width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .9s ease;animation:kenburns 26s ease-in-out infinite alternate}
.bg-img.loaded{opacity:1}
.bg-art{position:absolute;inset:-6%;background:radial-gradient(circle at 72% 30%,color-mix(in srgb,var(--c) 65%,#ffffff 10%) 0%,transparent 34%),radial-gradient(ellipse at 20% 110%,color-mix(in srgb,var(--c) 50%,#0c2136) 0%,transparent 55%),linear-gradient(180deg,#0a1c30 0%,color-mix(in srgb,var(--c) 38%,#0c2136) 62%,color-mix(in srgb,var(--c) 55%,#07131f) 100%);animation:kenburns 26s ease-in-out infinite alternate}
.hills{position:absolute;bottom:0;left:0;width:100%;height:62%}
.hills-far path{fill:color-mix(in srgb,var(--c) 26%,#07131f);opacity:.85}
.hills-near path{fill:color-mix(in srgb,var(--c) 45%,#050e18)}
.sun{position:absolute;top:16%;left:70%;width:74px;height:74px;border-radius:50%;background:radial-gradient(circle,rgba(255,244,214,.95) 0%,color-mix(in srgb,var(--c) 60%,#ffd166) 45%,transparent 72%);filter:blur(1px);animation:sunGlow 6s ease-in-out infinite alternate}
/* 压暗渐变：顶部透出风景，底部加深直接托住正文文字（无面板） */
.bg-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(4,12,22,.32) 0%,rgba(4,12,22,.5) 42%,rgba(5,13,23,.94) 100%);transition:opacity .6s ease}
.bg-layer.immersed .bg-shade{opacity:.18}
/* 唤醒视频层：就绪后淡入，盖在静照上 */
.bg-video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .8s ease}
.bg-video.ready{opacity:1}
@keyframes kenburns{from{transform:scale(1) translate(0,0)}to{transform:scale(1.12) translate(-1.6%,1.2%)}}
@keyframes sunGlow{from{transform:scale(1);opacity:.85}to{transform:scale(1.15);opacity:1}}

/* ---------- 固定返回按钮（滚动时不随内容移动） ---------- */
.back-btn{position:fixed;top:28px;left:36px;z-index:10;background:var(--bg-panel);color:var(--text-main);border:1px solid rgba(125,211,252,.35);border-radius:999px;padding:8px 18px;font-size:14px;cursor:pointer;transition:all .25s ease}
.back-btn:hover{border-color:var(--accent);background:rgba(56,189,248,.12)}
/* 沉浸模式下返回按钮半透明防干扰，hover 恢复醒目 */
.back-btn.dim{opacity:.25}
.back-btn.dim:hover{opacity:1}

.awaken-fallback{position:fixed;left:50%;bottom:96px;transform:translateX(-50%);z-index:11;margin:0;padding:8px 18px;border-radius:999px;border:1px solid rgba(125,211,252,.35);background:rgba(7,19,31,.72);color:#e8f1f8;font-size:13px;letter-spacing:1px;pointer-events:none}

/* 沉浸模式专属："回到静照"悬浮胶囊按钮 */
.unawaken-btn{position:fixed;bottom:42px;left:50%;transform:translateX(-50%);z-index:12;padding:11px 28px;border-radius:999px;border:1px solid rgba(125,211,252,.55);background:rgba(7,19,31,.55);color:var(--text-main);font-size:14px;letter-spacing:2px;cursor:pointer;backdrop-filter:blur(4px);transition:border-color .25s ease,background .25s ease;animation:fadeUp .6s ease}
.unawaken-btn:hover{border-color:var(--accent);background:rgba(56,189,248,.18)}
@keyframes fadeUp{from{opacity:0;transform:translate(-50%,12px)}to{opacity:1;transform:translate(-50%,0)}}
/* ---------- inkTheme 水墨风覆盖（原 ink.css §8.3，6g-5c 迁入 scoped） ---------- */
html.ink-theme .back-btn,html.ink-theme .unawaken-btn{background:rgba(255,255,255,.55);color:var(--ink-text)}
</style>
