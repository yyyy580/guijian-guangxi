<template>
  <div class="city-map" :class="`ink-city-${city.id}`">
    <!-- 城市背景图：底层模糊 cover 补边 + 上层 contain 完整原图（无拉伸），再蒙宣纸雾 -->
    <div class="city-bg" aria-hidden="true">
      <div class="city-bg-blur" :style="bgStyle"></div>
      <div class="city-bg-photo" :style="bgStyle"></div>
    </div>

    <!-- 2D SVG 降级地图（无 WebGL / map3D 关闭 / map2DFallback 开启） -->
    <Map2D v-if="use2D" mode="city" :city="city" @pick="pickAttraction" @ready="emit('ready')" />
    <!-- Three.js 画布容器：区县挤出浮雕 + 景点光柱 + 氛围件（视觉与首页省图一致） -->
    <div v-else-if="use3D" ref="stageRef" class="map-canvas" :aria-label="`${city.name}3D地图`"></div>

    <!-- 景点 hover 跟随提示 -->
    <div
      v-show="tooltip.show"
      class="spot-tip ink-panel"
      :style="{ left: tooltip.x + 14 + 'px', top: tooltip.y + 14 + 'px' }"
    >
      <b>{{ tooltip.name }}</b>
      <span>{{ tooltip.summary }}</span>
      <i>点击查看故事 →</i>
    </div>

    <!-- 景点清单：信息展示 + 100% 可靠的卡片入口（不依赖 3D 拾取） -->
    <aside class="spot-list">
      <h3>{{ city.name }}景点</h3>
      <button
        v-for="a in store.cityAttractions"
        :key="a.id"
        class="spot-item"
        :data-testid="use3D ? `attraction-node-${a.id}` : null"
        :style="{ '--city-color': city.color }"
        @click="pickAttraction(a)"
      >
        <i class="dot" :style="{ background: city.color, boxShadow: `0 0 8px ${city.color}` }"></i>
        <span class="name">{{ a.name }}</span>
        <span class="tags">{{ (a.tags ?? []).join(' / ') }}</span>
      </button>
    </aside>

    <header class="city-hud">
      <button class="back-btn" @click="store.backToProvince()">
        <span class="arrow">←</span> 返回广西
      </button>
      <div class="city-head">
        <h2 :style="{ color: city.color }">{{ city.fullName }}</h2>
        <p>{{ city.slogan }}</p>
      </div>
      <div class="hud-right">
        <p class="hint ink-panel">拖动旋转　点击景点光柱，查看它的故事</p>
      </div>
    </header>

    <!-- 装饰性竖排短句：按城市由 ink.css 注入，pointer-events 穿透不挡交互 -->
    <p class="ink-city-poem ink-title" aria-hidden="true"></p>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue'
import { ElMessage } from 'element-plus'
import { useAppStore } from '@/stores/app'
import { useCityMap3d } from '@/composables/useCityMap3d'
import type { CityMap3dApi } from '@/composables/useCityMap3d'
import flags from '@/config/feature.flags'
import { isWebGLAvailable, useWebGLLost } from '@/utils/webgl'
import Map2D from '@/components/Map2D.vue'
import type { CityInfo } from '@/stores/app'

/** 景点拾取载荷（与 Map2D 本地 AttractionInfo / store AttractionInfo 的最小公共结构对齐） */
type CitySpotPick = { id: string; name: string; coord?: [number, number] }

const props = defineProps<{ city: CityInfo }>()
const emit = defineEmits(['ready'])

/** 四城背景图（严格按用户给定顺序：百色 / 南宁 / 桂林 / 北海） */
const CITY_BG: Record<string, string> = {
  baise: '/city-bg/baise.jpg',
  nanning: '/city-bg/nanning.jpg',
  guilin: '/city-bg/guilin.jpg',
  beihai: '/city-bg/beihai.jpg',
}
const bgUrl = computed(() => CITY_BG[props.city.id] || '')
const bgStyle = computed(() => (bgUrl.value ? { backgroundImage: `url("${bgUrl.value}")` } : {}))
const store = useAppStore()
const stageRef = ref<HTMLElement | null>(null)
let api: CityMap3dApi | null = null
const use2D = computed(() => ((!isWebGLAvailable() || !flags.map3D) && flags.map2DFallback) || useWebGLLost().value)
const use3D = computed(() => flags.map3D && isWebGLAvailable() && !useWebGLLost().value)
const tooltip = reactive({ show: false, name: '', summary: '', x: 0, y: 0 })

/** 点击景点：flyTransition 开 → 贝塞尔飞抵光柱上方再弹卡片；关 → 硬切原逻辑 */
function pickAttraction(a: CitySpotPick): void {
  if (flags.flyTransition && api) {
    api.flyTo(a.id, { onArrive: () => store.openAttraction(a) })
  } else {
    store.openAttraction(a)
  }
}

onMounted(async () => {
  if (!use3D.value) {
    emit('ready')
    return
  }
  const container = stageRef.value
  if (!container) return
  const instance = useCityMap3d()
  api = instance
  try {
    await instance.init(container, {
      city: props.city,
      attractions: store.cityAttractions,
      onPick: pickAttraction,
      onHoverSpot: (info) => {
        tooltip.show = !!info
        if (info) {
          tooltip.name = info.attraction.name
          tooltip.summary = (info.attraction.summary ?? '').slice(0, 42) + '…'
          tooltip.x = info.x
          tooltip.y = info.y
        }
      },
    })
  } catch (err) {
    console.error('城市地图加载失败', err)
    const errMsg = err instanceof Error ? err.message : ''
    ElMessage.error(errMsg || `${props.city.fullName}地图加载失败`)
  }
})

onBeforeUnmount(() => {
  if (stageRef.value) api?.dispose(stageRef.value)
  api = null
})
</script>

<style scoped>
.city-map {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  isolation: isolate;
  background: radial-gradient(ellipse at 50% 30%, #0c2136 0%, var(--bg-deep) 70%);
}

/* ---------- 城市背景图 ---------- */
.city-bg {
  position: absolute;
  inset: 0;
  z-index: -2;
  overflow: hidden;
  pointer-events: none;
}

/* 底层：同图 cover + 模糊，填充 contain 留下的留白，不产生空白条 */
.city-bg-blur {
  position: absolute;
  inset: -48px;
  background-size: cover;
  background-position: center;
  filter: blur(30px) saturate(0.85);
  opacity: 0.55;
  transform: scale(1.06);
}

/* 上层：contain 完整显示原图，保持比例、无拉伸变形 */
.city-bg-photo {
  position: absolute;
  inset: 0;
  background-size: contain;
  background-position: center;
  background-repeat: no-repeat;
}

/* 宣纸雾化遮罩：降低背景对比度，保证地图与文字可读 */
.city-bg::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(245, 240, 230, 0.42);
}

.map-canvas {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  cursor: grab;
}

.map-canvas:active {
  cursor: grabbing;
}

/* ---------- 景点 hover 提示 ---------- */
.spot-tip {
  position: fixed;
  z-index: 20;
  pointer-events: none;
  display: flex;
  flex-direction: column;
  gap: 3px;
  max-width: 260px;
  padding: 9px 14px;
  border-radius: 8px;
  border: 1px solid rgba(125, 211, 252, 0.4);
  background: rgba(7, 19, 31, 0.9);
  color: #e8f1f8;
  font-size: 13px;
  backdrop-filter: blur(4px);
}

.spot-tip b {
  color: var(--city-color, #7dd3fc);
  letter-spacing: 1px;
}

.spot-tip span {
  font-size: 12px;
  color: rgba(232, 241, 248, 0.72);
  line-height: 1.5;
}

.spot-tip i {
  font-style: normal;
  font-size: 11px;
  color: rgba(125, 211, 252, 0.8);
}

.city-hud {
  position: absolute;
  top: 28px;
  left: 36px;
  z-index: 4;
  user-select: none;
}

.back-btn {
  pointer-events: auto;
  background: var(--bg-panel);
  color: var(--text-main);
  border: 1px solid rgba(125, 211, 252, 0.35);
  border-radius: 999px;
  padding: 8px 18px;
  font-size: 14px;
  cursor: pointer;
  transition: all 0.25s ease;
}

.back-btn:hover {
  border-color: var(--accent);
  background: rgba(56, 189, 248, 0.12);
}

.back-btn .arrow {
  margin-right: 4px;
}

.city-head {
  margin-top: 18px;
}

.city-head h2 {
  font-size: 40px;
  font-weight: 700;
  letter-spacing: 8px;
}

.city-head p {
  margin-top: 6px;
  /* 基线（inkTheme=false）：浅色 3D 城市背景上用深墨蓝字 + 浅色微描边；
     inkTheme=true 由 html.ink-theme .city-head p 接管 color，text-shadow 被 ink.css 置 none */
  color: #0b2239;
  text-shadow: 0 1px 2px rgba(255, 255, 255, 0.55);
  font-size: 14px;
  letter-spacing: 2px;
}

.hud-right {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 6px;
}

.hint {
  margin-top: 4px;
  font-size: 12px;
  /* 基线（inkTheme=false）：浅色背景上改深墨蓝字提升对比；inkTheme=true 由 html.ink-theme .hint.ink-panel 接管 color。
     P1-8 对比度断言：移除原 opacity:.8（否则 theme-on 实际对比度 3.53:1 < 4.5:1），双主题均满足 WCAG AA。 */
  color: #0b2239;
  text-shadow: 0 1px 2px rgba(255, 255, 255, 0.55);
}

.spot-list {
  position: absolute;
  left: 36px;
  bottom: 36px;
  z-index: 4;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 240px;
}

.spot-list h3 {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-dim);
  /* 基线（inkTheme=false）：浅色场景上为 --text-dim 叠加深色轮廓描边；inkTheme=true 时 ink.css 将全域 text-shadow 置 none，保持原视觉不变 */
  text-shadow:
    0 0 2px rgba(7, 19, 31, 0.9),
    0 1px 3px rgba(7, 19, 31, 0.9),
    0 0 8px rgba(7, 19, 31, 0.75);
  letter-spacing: 3px;
  margin-bottom: 2px;
}

.spot-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  background: var(--bg-panel);
  border: 1px solid rgba(125, 211, 252, 0.18);
  border-radius: 12px;
  color: var(--text-main);
  font-size: 14px;
  cursor: pointer;
  transition: all 0.25s ease;
  text-align: left;
}

.spot-item:hover {
  border-color: var(--city-color, var(--accent));
  transform: translateX(4px);
  background: rgba(56, 189, 248, 0.08);
}

.spot-item .dot {
  flex: none;
  width: 9px;
  height: 9px;
  border-radius: 50%;
}

.spot-item .name {
  font-weight: 600;
  letter-spacing: 1px;
}

.spot-item .tags {
  font-size: 11px;
  color: var(--text-dim);
  margin-left: auto;
}
/* ---------- inkTheme 水墨风覆盖（原 ink.css §8.4/§8.8，6g-5c 迁入 scoped） ---------- */
html.ink-theme .city-map{background:var(--ink-bg)}
html.ink-theme .city-head h2{color:var(--ink-text) !important}
html.ink-theme .city-head p{color:var(--ink-text-2)}
html.ink-theme .hint.ink-panel{padding:6px 14px;border-radius:3px 8px 4px 7px;color:var(--ink-text-2)}
html.ink-theme .spot-tip.ink-panel{background:var(--ink-panel);border:1px solid var(--ink-line);border-radius:3px 8px 4px 7px}
html.ink-theme .hint.ink-panel::before,html.ink-theme .spot-tip.ink-panel::before{display:none}
html.ink-theme .spot-tip b{color:var(--ink-text)}
html.ink-theme .spot-tip span,html.ink-theme .spot-tip i{color:var(--ink-text-2)}
html.ink-theme .back-btn{background:rgba(255,255,255,.55);color:var(--ink-text)}
html.ink-theme .spot-item{position:relative;background:#f7f0dd;border:1px solid var(--ink-line);border-left:3px solid #8a7a5e;border-radius:1px;color:var(--ink-text)}
html.ink-theme .spot-item::before{content:'';position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--ink-bamboo);opacity:0;transition:opacity 160ms var(--ink-ease)}
html.ink-theme .spot-item:hover,html.ink-theme .spot-item:focus-visible{border-color:var(--ink-blue);background-color:rgba(255,255,255,.72);background-image:radial-gradient(120% 120% at 20% 20%,color-mix(in srgb,var(--ink-bamboo) 20%,transparent),transparent 65%),radial-gradient(120% 120% at 80% 80%,color-mix(in srgb,var(--ink-blue) 16%,transparent),transparent 68%)}
html.ink-theme .spot-item:hover::before,html.ink-theme .spot-item:focus-visible::before{opacity:1}
html.ink-theme .spot-item .dot{display:none}
html.ink-theme .spot-item .tags{color:var(--ink-text-2)}
html.ink-theme .ink-city-poem{position:absolute;top:50%;right:34px;transform:translateY(-50%);writing-mode:vertical-rl;font-size:18px;letter-spacing:.3em;color:var(--ink-text);opacity:.3;pointer-events:none;user-select:none;z-index:5}
html.ink-theme .ink-city-guilin .ink-city-poem::after{content:'江作青罗带，山如碧玉篸'}
html.ink-theme .ink-city-nanning .ink-city-poem::after{content:'绿城半入云，邕水绕青山'}
html.ink-theme .ink-city-baise .ink-city-poem::after{content:'千峰赤壁立，一水绕边城'}
html.ink-theme .ink-city-beihai .ink-city-poem::after{content:'潮平两岸阔，银滩接天光'}
</style>

