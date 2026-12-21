<script setup lang="ts">
import { computed, reactive } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useAppStore } from '@/stores/app'
import type { CityInfo } from '@/stores/app'
import flags from '@/config/feature.flags'
import MapStageHost from '@/components/MapStageHost.vue'
import RiverFlowLayer from '@/components/RiverFlowLayer.vue'
import { isWebGLAvailable, useWebGLLost } from '@/utils/webgl'

const store = useAppStore()
const use3D = computed(() => flags.map3D && isWebGLAvailable() && !useWebGLLost().value)
const router = useRouter()
const emit = defineEmits<{
  drill: [city: CityInfo]
  ready: []
}>()
const tooltip = reactive({ show: false, name: '', x: 0, y: 0, isFour: false })

function goScreen(): void {
  router.push('/screen')
}

/** 运行时载荷守卫：省图 2D / 3D 拾取载荷均至少携带 id / name */
function isCityInfo(value: unknown): value is CityInfo {
  if (typeof value !== 'object' || value === null) return false
  return 'id' in value && typeof value.id === 'string'
    && 'name' in value && typeof value.name === 'string'
}

function drillTo(city: unknown): void {
  if (!flags.cityDrilldown || !isCityInfo(city)) return
  store.selectCity(city)
  emit('drill', city)
}

function onPending(name: string): void {
  ElMessage(`${name}·更多城市，敬请期待`)
}

function onHover(info: { name: string; city: unknown; x: number; y: number } | null): void {
  tooltip.show = !!info
  if (info) {
    tooltip.name = info.name
    tooltip.isFour = !!info.city
    tooltip.x = info.x
    tooltip.y = info.y
  }
}

function onReady(): void {
  store.setProvinceReady()
  emit('ready')
}
</script>

<template>
  <div class="map-stage">
    <MapStageHost mode="province" @drill="drillTo" @pending="onPending" @hover="onHover" @ready="onReady" />
    <RiverFlowLayer />
    <div v-show="tooltip.show" class="city-tip" :class="{ four: tooltip.isFour }" :style="{ left: tooltip.x + 14 + 'px', top: tooltip.y + 14 + 'px' }">
      {{ tooltip.name }}{{ tooltip.isFour ? ' · 点击进入' : '' }}
    </div>
    <header class="stage-hud">
      <h1 class="stage-title">桂见<span class="accent">广西</span></h1>
      <p class="ink-home-sub ink-title" aria-hidden="true">一纸水墨，半卷广西</p>
      <p class="stage-sub">拖动旋转　滚轮缩放　点击城市任意区域或光柱进入</p>
    </header>
    <nav class="legend-bar" aria-label="四城快速入口">
      <button v-for="c in store.cities" :key="c.id" class="legend-item" :data-testid="use3D ? `city-node-${c.id}` : null" type="button" @click="drillTo(c)">
        <span class="legend-dot" :style="{ background: c.color, boxShadow: `0 0 8px ${c.color}` }"></span>
        <span class="legend-name">{{ c.name }}</span>
        <span class="legend-slogan">{{ c.slogan }}</span>
      </button>
    </nav>
    <div class="top-right">
      <button class="screen-entry" type="button" @click="goScreen"><span class="ico">▦</span> 数据大屏</button>
      <aside class="stat-badge" aria-hidden="true"><span><b>4</b> 城市</span><i></i><span><b>9</b> 景区</span><i></i><span><b>4</b> 层 AI 能力</span></aside>
    </div>
  </div>
</template>

<style scoped>
.map-stage{position:relative;width:100%;height:100%;background:radial-gradient(ellipse at 50% 30%,#0c2136 0%,var(--bg-deep) 70%);overflow:hidden;isolation:isolate}
.city-tip{position:fixed;z-index:20;pointer-events:none;padding:6px 14px;border-radius:8px;border:1px solid rgba(125,211,252,.4);background:rgba(7,19,31,.88);color:#e8f1f8;font-size:13px;letter-spacing:2px;backdrop-filter:blur(4px)}
.city-tip.four{border-color:rgba(46,230,255,.75);color:#9feaff;box-shadow:0 0 14px rgba(46,230,255,.35)}
.stage-hud{position:absolute;top:28px;left:36px;z-index:5;padding:10px;border:1px solid rgba(125,211,252,.25);border-radius:4px;background:rgba(7,19,31,.62);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);pointer-events:none;user-select:none}
.stage-title{font-size:34px;font-weight:700;letter-spacing:6px;color:var(--text-main)}
.stage-title .accent{background:linear-gradient(120deg,var(--accent),#7dd3fc);-webkit-background-clip:text;background-clip:text;color:transparent}
.stage-sub{margin-top:8px;font-size:13px;color:var(--text-main);letter-spacing:1px}
.legend-bar{position:absolute;left:36px;bottom:30px;z-index:5;display:flex;align-items:center;gap:10px}
.legend-item{display:flex;align-items:center;gap:8px;padding:8px 14px;border-radius:999px;border:1px solid rgba(125,211,252,.16);background:rgba(7,19,31,.55);color:var(--text-dim);font-size:13px;cursor:pointer;transition:all .25s ease}
.legend-item:hover{border-color:rgba(125,211,252,.5);background:rgba(12,33,54,.82);transform:translateY(-2px)}
.legend-dot{width:9px;height:9px;border-radius:50%;flex-shrink:0}
.legend-name{color:#e8f1f8;letter-spacing:2px}
.legend-slogan{max-width:0;opacity:0;overflow:hidden;white-space:nowrap;font-size:12px;color:var(--text-dim);transition:all .3s ease}
.legend-item:hover .legend-slogan{max-width:200px;opacity:1}
.top-right{position:absolute;top:34px;right:36px;z-index:5;display:flex;align-items:center;gap:14px;padding:6px 12px;border:1px solid rgba(125,211,252,.25);border-radius:999px;background:rgba(7,19,31,.62);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.screen-entry{display:flex;align-items:center;gap:7px;padding:8px 16px;border-radius:999px;border:1px solid rgba(46,230,255,.4);background:rgba(7,19,31,.55);color:#9feaff;font-size:13px;letter-spacing:2px;cursor:pointer;transition:all .25s ease}
.screen-entry .ico{font-size:14px;line-height:1}
.screen-entry:hover{border-color:rgba(46,230,255,.85);background:rgba(12,33,54,.85);box-shadow:0 0 14px rgba(46,230,255,.35);transform:translateY(-2px)}
.stat-badge{display:flex;align-items:center;gap:12px;font-size:12.5px;letter-spacing:2px;color:rgba(232,241,248,.95);pointer-events:none;user-select:none}
.stat-badge b{color:#7dd3fc;font-weight:600;font-size:15px;margin-right:2px}
.stat-badge i{width:3px;height:3px;border-radius:50%;background:rgba(125,211,252,.45)}
/* ---------- inkTheme 水墨风覆盖（原 ink.css §8.7/§8.8，6g-5c 迁入 scoped） ---------- */
html.ink-theme .map-stage{background:var(--ink-bg)}
html.ink-theme .map-stage .stage-hud,html.ink-theme .map-stage .top-right{padding:10px;border:1px solid rgba(43,43,43,.12);border-radius:4px;background:rgba(255,255,255,.6);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px)}
html.ink-theme .map-stage .stage-hud{z-index:4}
html.ink-theme .map-stage .nebula,html.ink-theme .map-stage .starfield,html.ink-theme .map-stage .map-glow{display:none}
html.ink-theme .map-stage .stage-title{color:var(--ink-text);letter-spacing:.16em}
html.ink-theme .map-stage .stage-title .accent{color:var(--ink-accent)}
html.ink-theme .map-stage .stage-sub{color:var(--ink-text-2);font-weight:400;letter-spacing:.18em;opacity:.9}
html.ink-theme .map-stage .city-tip{background:var(--ink-panel);border:1px solid var(--ink-line);border-radius:3px 8px 4px 7px;color:var(--ink-text)}
html.ink-theme .map-stage .city-tip.four{border-color:var(--ink-bamboo);color:var(--ink-bamboo)}
html.ink-theme .map-stage .stat-badge{background:rgba(255,255,255,.4);border:1px solid var(--ink-line);border-radius:2px;color:var(--ink-text-2);column-gap:16px;letter-spacing:.1em}
html.ink-theme .map-stage .stat-badge b{color:var(--ink-text)}
html.ink-theme .map-stage .stat-badge i{display:none}
html.ink-theme .map-stage .legend-name{color:var(--ink-text)}
html.ink-theme .map-stage .legend-slogan{color:var(--ink-text-2)}
html.ink-theme .map-stage .legend-dot{display:none}
html.ink-theme .map-stage .legend-item{border:1px solid rgba(43,43,43,.14);border-radius:0;background:#faf6ea;letter-spacing:.08em}
html.ink-theme .map-stage .legend-item:hover{border-color:rgba(43,43,43,.24);background-color:#fdf9ee;background-image:radial-gradient(120% 120% at 20% 20%,color-mix(in srgb,var(--ink-bamboo) 14%,transparent),transparent 65%),radial-gradient(120% 120% at 80% 80%,color-mix(in srgb,var(--ink-blue) 10%,transparent),transparent 68%)}
html.ink-theme .map-stage .screen-entry{border:1px solid var(--ink-line);border-radius:2px;background:rgba(255,255,255,.45)}
html.ink-theme .map-stage .ink-home-sub{margin-top:6px;font-size:14px;line-height:1.6;letter-spacing:.3em;color:var(--ink-text-2);opacity:.3;pointer-events:none}
</style>
