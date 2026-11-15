<template>
  <div class="map-stage">
    <!-- 最底层：青绿山水画原图 + 米黄宣纸雾化遮罩（3D 画布透明，地图漂浮在画中水面） -->
    <div class="stage-bg" aria-hidden="true"></div>

    <!-- 画中河流：两层程序化无缝流光横向位移，参数见 feature.flags.riverFlow -->
    <div
      v-if="riverFlow.enabled"
      class="river-flow"
      :class="{ reverse: riverFlow.reversed }"
      :style="riverFlowStyle"
      aria-hidden="true"
    >
      <span class="flow-track flow-a"></span>
      <span class="flow-track flow-b"></span>
    </div>

    <!-- 山水之间的慢雾：3 团白色高斯模糊椭圆，极慢漂移（垫在 3D 画布之下） -->
    <div class="stage-mist" aria-hidden="true">
      <span class="cloud cloud-a"></span>
      <span class="cloud cloud-b"></span>
      <span class="cloud cloud-c"></span>
    </div>

    <!-- 夜空氛围层：四色光雾 + 星尘 + 底部悬浮辉光（纯装饰，垫在 3D 画布底下） -->
    <div class="nebula" aria-hidden="true"></div>
    <div class="starfield" aria-hidden="true">
      <span v-for="(s, i) in stars" :key="i" class="star" :style="s"></span>
      <span class="meteor"></span>
    </div>
    <div class="map-glow" aria-hidden="true"></div>

    <!-- 国风画卷装饰层：远山/云雾/飞鸟/水面/孤舟/卷轴（pointer-events none） -->
    <InkScenery />

    <!-- Three.js 画布容器：广西浮雕挤出地图 + 四城光柱 + 飞线/粒子/倒影/光圈 -->
    <div ref="stageRef" class="map-canvas" aria-label="广西3D地图"></div>

    <!-- CSS2D 标签层容器：14 市白色裸字标签（pointer-events none，不挡地图拖拽/点击） -->
    <div ref="labelEl" class="label-holder" aria-hidden="true"></div>

    <!-- 城市 hover 跟随提示 -->
    <div
      v-show="tooltip.show"
      class="city-tip"
      :class="{ four: tooltip.isFour }"
      :style="{ left: tooltip.x + 14 + 'px', top: tooltip.y + 14 + 'px' }"
    >
      {{ tooltip.name }}{{ tooltip.isFour ? ' · 点击进入' : '' }}
    </div>

    <header class="stage-hud">
      <h1 class="stage-title">桂见<span class="accent">广西</span></h1>
      <p class="ink-home-sub ink-title" aria-hidden="true">一纸水墨，半卷广西</p>
      <p class="stage-sub">拖动旋转　滚轮缩放　点击城市任意区域或光柱进入</p>
    </header>

    <!-- 左下四城图例条：点击直接下钻（与地图点击同路）；hover 展开城市口号 -->
    <nav class="legend-bar" aria-label="四城快速入口">
      <button
        v-for="c in store.cities"
        :key="c.id"
        class="legend-item"
        type="button"
        @click="drillTo(c)"
      >
        <span class="legend-dot" :style="{ background: c.color, boxShadow: `0 0 8px ${c.color}` }"></span>
        <span class="legend-name">{{ c.name }}</span>
        <span class="legend-slogan">{{ c.slogan }}</span>
      </button>
    </nav>

    <!-- 右上：数据大屏入口 + 数据徽标 -->
    <div class="top-right">
      <button class="screen-entry" type="button" @click="goScreen">
        <span class="ico">▦</span> 数据大屏
      </button>
      <aside class="stat-badge" aria-hidden="true">
        <span><b>4</b> 城市</span>
        <i></i>
        <span><b>9</b> 景区</span>
        <i></i>
        <span><b>4</b> 层 AI 能力</span>
      </aside>
    </div>
  </div>
</template>

<script>
// 模块级单例：开卷动画只在首次进页面播一次，返回省图直接呈现终态。
// <script setup> 里的 let 每组件实例都会重新执行，跨实例状态必须放这里
let introPlayed = false
</script>

<script setup>
import { ref, reactive, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useAppStore } from '@/stores/app'
import flags from '@/config/feature.flags'
import { useGuangxiMap3d } from '@/composables/useGuangxiMap3d'
import InkScenery from '@/components/InkScenery.vue'

const stageRef = ref(null)
const labelEl = ref(null)
const store = useAppStore()
const router = useRouter()
const emit = defineEmits(['drill', 'ready'])
const tooltip = reactive({ show: false, name: '', x: 0, y: 0, isFour: false })
let api = null

/** 河流流光纹理：程序化正弦水纹，横向整周期 → repeat-x 无缝；双层柔笔 + 飞白短光。
 *  生成一次 data URL，运行期只做 transform 位移（GPU 合成，不逐帧重绘）。 */
function makeRiverTexture({ width = 1024, height = 256, strokes = 12, seed = 7 } = {}) {
  let s = seed >>> 0
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const g = c.getContext('2d')
  g.lineCap = 'round'
  for (let i = 0; i < strokes; i++) {
    const baseY = (i + 0.5) * (height / strokes) + (rand() - 0.5) * 6
    const amp = 2 + rand() * 5
    const waves = 2 + Math.floor(rand() * 2) // 2~3 个整周期，首尾同相 → 横向无缝
    const alpha = 0.24 + rand() * 0.26
    const lw = 1.6 + rand() * 2.2
    const phase = rand() * Math.PI * 2
    const cool = rand() > 0.3
    const waveY = (x) => baseY + Math.sin((x / width) * Math.PI * 2 * waves + phase) * amp
    const trace = (from, to, dy = 0) => {
      g.beginPath()
      for (let x = from; x <= to; x += 6) {
        const y = waveY(x) + dy
        x === from ? g.moveTo(x, y) : g.lineTo(x, y)
      }
      g.stroke()
    }
    // 暗色水纹底：在亮线下方压一道淡墨青，让水面有起伏而非"雨丝"
    g.strokeStyle = `rgba(56,84,88,${alpha * 0.32})`
    g.lineWidth = lw * 3.4
    trace(0, width, 1.6)
    // 柔边底笔 + 亮笔：双层描边，避免 1px 细线像雨丝
    g.strokeStyle = cool ? `rgba(255,255,255,${alpha * 0.5})` : `rgba(86,132,142,${alpha * 0.5})`
    g.lineWidth = lw * 2.6
    trace(0, width)
    g.strokeStyle = cool ? `rgba(255,255,255,${alpha})` : `rgba(86,132,142,${alpha * 0.9})`
    g.lineWidth = lw
    trace(0, width)
    // 飞白短光：沿同一波形 2~3 段更亮的短线，暗示流向
    if (cool) {
      for (let k = 0; k < 3; k++) {
        const from = 24 + rand() * (width - 160)
        const to = from + 28 + rand() * 70
        g.strokeStyle = `rgba(255,255,255,${Math.min(0.55, alpha + 0.16)})`
        g.lineWidth = lw * 0.8
        trace(from, to)
      }
    }
  }
  return c.toDataURL('image/png')
}

// 河流参数接口：feature.flags.riverFlow（enabled / speed / direction / opacity）
const flowCfg = flags.riverFlow || {}
const riverFlow = {
  enabled: flowCfg.enabled !== false,
  reversed: flowCfg.direction === -1,
  speed: Math.min(3, Math.max(0.1, Number(flowCfg.speed) || 1)),
  opacity: Math.min(1, Math.max(0, flowCfg.opacity ?? 1)),
}
const riverFlowStyle = !riverFlow.enabled ? {} : {
  '--flow-img-a': `url("${makeRiverTexture({ width: 1024, height: 256, strokes: 12, seed: 7 })}")`,
  '--flow-img-b': `url("${makeRiverTexture({ width: 1360, height: 320, strokes: 14, seed: 23 })}")`,
  '--flow-dur-a': `${(64 / riverFlow.speed).toFixed(1)}s`,
  '--flow-dur-b': `${(96 / riverFlow.speed).toFixed(1)}s`,
  '--flow-opacity': `${riverFlow.opacity}`,
}

/** 跳转数据大屏（/screen 独立路由，全屏展示人口光柱/飞线/图层开关） */
function goScreen() {
  router.push('/screen')
}

/** 图例条下钻：与地图点击同一条路（selectCity + drill 事件由 HomeView 触发欢迎语） */
function drillTo(city) {
  if (!flags.cityDrilldown) return
  store.selectCity(city)
  emit('drill', city)
}

/** 星尘背景：实例化时随机撒一次，纯装饰不参与交互 */
const stars = Array.from({ length: 130 }, () => ({
  left: `${(Math.random() * 100).toFixed(2)}%`,
  top: `${(Math.random() * 100).toFixed(2)}%`,
  width: `${(Math.random() * 1.6 + 0.7).toFixed(2)}px`,
  height: `${(Math.random() * 1.6 + 0.7).toFixed(2)}px`,
  animationDelay: `${(Math.random() * 6).toFixed(2)}s`,
  animationDuration: `${(Math.random() * 3 + 3).toFixed(2)}s`,
}))

onMounted(async () => {
  api = useGuangxiMap3d()
  try {
    await api.init(stageRef.value, labelEl.value, {
      cities: store.cities,
      skipIntro: introPlayed, // 返回省图：跳过开卷动画直接终态
      onDrill: drillTo,
      onPending: (name) => ElMessage(`${name}·更多城市，敬请期待`),
      onHover: (info) => {
        tooltip.show = !!info
        if (info) {
          tooltip.name = info.name
          tooltip.isFour = !!info.city
          tooltip.x = info.x
          tooltip.y = info.y
        }
      },
    })
    introPlayed = true
    store.setProvinceReady() // 3D 场景就绪走 store（比组件事件链可靠，诊断脚本亦可断言）
  } catch (err) {
    ElMessage.error(err?.message || '3D 地图初始化失败')
    store.setProvinceReady() // 失败也放行，避免遮罩卡死（错误信息已 toast）
  }
})

onBeforeUnmount(() => {
  api?.cancelIntro() // 开卷动画 timeline 经 composable 引用持有（GSAP timeline 是 thenable，不可从 init 返回）
  api?.dispose(stageRef.value, labelEl.value)
  api = null
})
</script>

<style scoped>
.map-stage {
  position: relative;
  width: 100%;
  height: 100%;
  background: radial-gradient(ellipse at 50% 30%, #0c2136 0%, var(--bg-deep) 70%);
  overflow: hidden; /* 光雾/流星出界不产生滚动 */
  isolation: isolate; /* 建立层叠上下文，保证负层背景图留在舞台内部 */
}

/* ---------- 青绿山水画底层 ---------- */
.stage-bg {
  position: absolute;
  inset: 0;
  z-index: -3;
  pointer-events: none;
  background-image: url('/shanshui-bg.jpg');
  background-size: cover;
  background-position: center;
}

/* 米黄宣纸雾化遮罩：压低原图对比度，让 3D 地图成为视觉主体 */
.stage-bg::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(245, 240, 230, 0.4);
}

/* ---------- 画中河流：横向流动的粼光 ---------- */
.river-flow {
  position: absolute;
  left: 0;
  right: 0;
  top: 56%;
  height: 22%;
  z-index: -2;
  overflow: hidden;
  pointer-events: none;
  opacity: var(--flow-opacity, 1);
  /* 椭圆遮罩贴合地图下方水面：横向避开两岸山脚，纵向避开前景村落 */
  -webkit-mask-image: radial-gradient(ellipse 40% 58% at 50% 60%, #000 0%, #000 55%, transparent 85%);
  mask-image: radial-gradient(ellipse 40% 58% at 50% 60%, #000 0%, #000 55%, transparent 85%);
}

.flow-track {
  position: absolute;
  top: 0;
  bottom: 0;
  left: 0;
  background-repeat: repeat-x;
  will-change: transform;
  animation-timing-function: linear;
  animation-iteration-count: infinite;
}

/* 主流水：周期 1024px，位移一个周期后与原图案完全重合 → 无缝循环 */
.flow-a {
  width: calc(100% + 1024px);
  background-image: var(--flow-img-a);
  background-size: 1024px 100%;
  animation-name: river-scroll-a;
  animation-duration: var(--flow-dur-a, 64s);
}

/* 副流水：不同周期/速度/高度，打散重复感 */
.flow-b {
  width: calc(100% + 1360px);
  background-image: var(--flow-img-b);
  background-size: 1360px 100%;
  opacity: 0.55;
  animation-name: river-scroll-b;
  animation-duration: var(--flow-dur-b, 96s);
}

.river-flow.reverse .flow-track {
  animation-direction: reverse;
}

@keyframes river-scroll-a {
  from { transform: translate3d(-1024px, 0, 0); }
  to { transform: translate3d(0, 0, 0); }
}

@keyframes river-scroll-b {
  from { transform: translate3d(-1360px, 0, 0); }
  to { transform: translate3d(0, 0, 0); }
}

/* ---------- 山水之间的慢雾 ---------- */
.stage-mist {
  position: absolute;
  inset: 0;
  z-index: -1;
  overflow: hidden;
  pointer-events: none;
}

.cloud {
  position: absolute;
  display: block;
  border-radius: 50%;
  background: #ffffff;
  opacity: 0.2;
  filter: blur(40px);
  will-change: transform;
  animation-timing-function: ease-in-out;
  animation-iteration-count: infinite;
  animation-direction: alternate;
}

.cloud-a {
  left: 3%;
  top: 15%;
  width: 38%;
  height: 16%;
  animation-name: cloud-drift-a;
  animation-duration: 120s;
}

.cloud-b {
  right: 1%;
  top: 33%;
  width: 46%;
  height: 18%;
  animation-name: cloud-drift-b;
  animation-duration: 160s;
  animation-delay: -40s;
}

.cloud-c {
  left: 24%;
  bottom: 13%;
  width: 40%;
  height: 15%;
  animation-name: cloud-drift-c;
  animation-duration: 200s;
  animation-delay: -90s;
}

@keyframes cloud-drift-a {
  from { transform: translate3d(-2%, 0, 0) scale(1); }
  to { transform: translate3d(7%, 3%, 0) scale(1.08); }
}

@keyframes cloud-drift-b {
  from { transform: translate3d(3%, 0, 0) scale(1.04); }
  to { transform: translate3d(-6%, -2%, 0) scale(1); }
}

@keyframes cloud-drift-c {
  from { transform: translate3d(0, 2%, 0) scale(1); }
  to { transform: translate3d(6%, -3%, 0) scale(1.1); }
}

/* ---------- 夜空氛围层 ---------- */
.nebula {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    radial-gradient(46% 60% at 8% 10%, rgba(38, 198, 218, 0.17) 0%, rgba(38, 198, 218, 0.04) 52%, transparent 74%),
    radial-gradient(44% 55% at 92% 6%, rgba(58, 134, 255, 0.17) 0%, rgba(58, 134, 255, 0.04) 52%, transparent 74%),
    radial-gradient(48% 58% at 5% 90%, rgba(230, 57, 70, 0.15) 0%, rgba(230, 57, 70, 0.04) 52%, transparent 74%),
    radial-gradient(46% 56% at 95% 92%, rgba(76, 175, 80, 0.15) 0%, rgba(76, 175, 80, 0.04) 52%, transparent 74%);
  animation: nebula-breathe 18s ease-in-out infinite;
}

@keyframes nebula-breathe {
  0%,
  100% {
    opacity: 0.85;
  }
  50% {
    opacity: 1;
  }
}

.starfield {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

.star {
  position: absolute;
  border-radius: 50%;
  background: #e8f1f8;
  animation: star-twinkle 4s ease-in-out infinite;
}

@keyframes star-twinkle {
  0%,
  100% {
    opacity: 0.12;
  }
  50% {
    opacity: 0.85;
  }
}

.meteor {
  position: absolute;
  top: 14%;
  left: 72%;
  width: 130px;
  height: 1.5px;
  border-radius: 999px;
  background: linear-gradient(90deg, rgba(232, 241, 248, 0.95), transparent);
  opacity: 0;
  transform: rotate(26deg);
  animation: meteor-fall 11s ease-in 5s infinite;
}

@keyframes meteor-fall {
  0% {
    opacity: 0;
    transform: translate(0, 0) rotate(26deg);
  }
  7% {
    opacity: 0;
    transform: translate(-300px, 146px) rotate(26deg);
  }
  100% {
    opacity: 0;
    transform: translate(-300px, 146px) rotate(26deg);
  }
}

.map-glow {
  position: absolute;
  left: 50%;
  bottom: -8%;
  width: 74%;
  height: 28%;
  transform: translateX(-50%);
  pointer-events: none;
  background: radial-gradient(
    50% 50% at 50% 50%,
    rgba(56, 189, 248, 0.16) 0%,
    rgba(56, 189, 248, 0.05) 45%,
    transparent 72%
  );
}

/* ---------- Three.js 画布 ---------- */
.map-canvas {
  width: 100%;
  height: 100%;
  cursor: grab;
}

.map-canvas:active {
  cursor: grabbing;
}

/* CSS2D 标签层宿主：整面覆盖画布但不拦截交互 */
.label-holder {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

/* ---------- 城市 hover 提示 ---------- */
.city-tip {
  position: fixed;
  z-index: 20;
  pointer-events: none;
  padding: 6px 14px;
  border-radius: 8px;
  border: 1px solid rgba(125, 211, 252, 0.4);
  background: rgba(7, 19, 31, 0.88);
  color: #e8f1f8;
  font-size: 13px;
  letter-spacing: 2px;
  backdrop-filter: blur(4px);
}

.city-tip.four {
  border-color: rgba(46, 230, 255, 0.75);
  color: #9feaff;
  box-shadow: 0 0 14px rgba(46, 230, 255, 0.35);
}

/* ---------- 左下四城图例条 ---------- */
.legend-bar {
  position: absolute;
  left: 36px;
  bottom: 30px;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 10px;
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 14px;
  border-radius: 999px;
  border: 1px solid rgba(125, 211, 252, 0.16);
  background: rgba(7, 19, 31, 0.55);
  color: var(--text-dim);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.25s ease;
}

.legend-item:hover {
  border-color: rgba(125, 211, 252, 0.5);
  background: rgba(12, 33, 54, 0.82);
  transform: translateY(-2px);
}

.legend-dot {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  flex-shrink: 0;
}

.legend-name {
  color: #e8f1f8;
  letter-spacing: 2px;
}

.legend-slogan {
  max-width: 0;
  opacity: 0;
  overflow: hidden;
  white-space: nowrap;
  font-size: 12px;
  color: var(--text-dim);
  transition: all 0.3s ease;
}

.legend-item:hover .legend-slogan {
  max-width: 200px;
  opacity: 1;
}

/* ---------- 右上：大屏入口 + 数据徽标 ---------- */
.top-right {
  position: absolute;
  top: 34px;
  right: 36px;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: 14px;
}

.screen-entry {
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 8px 16px;
  border-radius: 999px;
  border: 1px solid rgba(46, 230, 255, 0.4);
  background: rgba(7, 19, 31, 0.55);
  color: #9feaff;
  font-size: 13px;
  letter-spacing: 2px;
  cursor: pointer;
  transition: all 0.25s ease;
}

.screen-entry .ico {
  font-size: 14px;
  line-height: 1;
}

.screen-entry:hover {
  border-color: rgba(46, 230, 255, 0.85);
  background: rgba(12, 33, 54, 0.85);
  box-shadow: 0 0 14px rgba(46, 230, 255, 0.35);
  transform: translateY(-2px);
}

.stat-badge {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 12.5px;
  letter-spacing: 2px;
  color: rgba(232, 241, 248, 0.55);
  pointer-events: none;
  user-select: none;
}

.stat-badge b {
  color: var(--accent);
  font-weight: 600;
  font-size: 15px;
  margin-right: 2px;
}

.stat-badge i {
  width: 3px;
  height: 3px;
  border-radius: 50%;
  background: rgba(125, 211, 252, 0.45);
}

/* ---------- HUD ---------- */
.stage-hud {
  position: absolute;
  top: 28px;
  left: 36px;
  pointer-events: none;
  user-select: none;
}

.stage-title {
  font-size: 34px;
  font-weight: 700;
  letter-spacing: 6px;
}

.stage-title .accent {
  background: linear-gradient(120deg, var(--accent), #7dd3fc);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
}

.stage-sub {
  margin-top: 8px;
  font-size: 13px;
  color: var(--text-dim);
  letter-spacing: 1px;
}
</style>

<style>
/* CSS2D 标签（JS 动态创建，scoped 样式不生效，必须全局）：
   白色裸字贴顶面，四城加大加重，青蓝辉光描边 */
.gx-label-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

.gx-map-label {
  color: #eaf6ff;
  font-size: 12px;
  letter-spacing: 2px;
  white-space: nowrap;
  text-shadow:
    0 0 6px rgba(46, 230, 255, 0.9),
    0 0 14px rgba(0, 180, 255, 0.5),
    0 1px 3px rgba(0, 0, 0, 0.65);
}

.gx-map-label.four {
  font-size: 14.5px;
  font-weight: 600;
  color: #ffffff;
  letter-spacing: 3px;
}
</style>
