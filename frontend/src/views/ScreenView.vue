<template>
  <div class="screen-root" data-testid="screen-view">
    <!-- 2D SVG 降级大屏（无 WebGL / map3D 关闭 / map2DFallback 开启） -->
    <Screen2D v-if="use2D" />
    <!-- 3D 画布（CSS2D 标签层由 MapRenderer 在画布容器内自建） -->
    <div v-else-if="use3D" ref="canvasEl" class="stage"></div>

    <!-- 数据加载失败提示 -->
    <div v-if="loadError" class="load-error">{{ loadError }}</div>

    <!-- 顶部标题 -->
    <header class="hd">
      <div class="hd-line"></div>
      <h1>{{ use2D ? '广西数据可视化大屏（2D 降级）' : '广西壮族自治区 · 3D 数据可视化大屏' }}</h1>
      <div class="hd-line"></div>
    </header>

    <!-- 竖排淡墨装饰字：绝对定位，不占用文档流 -->
    <div class="ink-screen-side" aria-hidden="true">山水广西</div>

    <!-- 返回文旅首页 -->
    <button class="back" @click="$router.push('/')">‹ 返回首页</button>

    <!-- 右侧悬浮控制面板：开关与 Three.js 对象 visible 双向同步（2D 模式隐藏） -->
    <aside v-if="!use2D" class="panel ink-panel">
      <h2>图层控制</h2>
      <label v-for="item in switchItems" :key="item.key" class="row">
        <span class="row-name">{{ item.name }}</span>
        <button
          class="switch"
          :class="{ on: toggles[item.key] }"
          role="switch"
          :aria-checked="toggles[item.key]"
          @click="toggle(item.key)"
        >
          <i class="knob"></i>
        </button>
      </label>
      <p class="panel-tip">数据：2020 第七次全国人口普查</p>
    </aside>
    <!-- 底部状态条 -->
    <footer class="ft">
      <span>14 地级市</span><i></i><span>飞线中心：南宁</span><i></i><span>{{ use2D ? '2D 降级 · Vue3' : 'Three.js · Vue3 · BLOOM' }}</span>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted, watch } from 'vue'
import { useGuangxiScreen } from '@/composables/useGuangxiScreen'
import { isWebGLAvailable, useWebGLLost } from '@/utils/webgl'
import Screen2D from '@/components/Screen2D.vue'
import flags from '@/config/feature.flags'

const canvasEl = ref<HTMLElement | null>(null)
const { init, dispose, setLayerVisible, setColorMode } = useGuangxiScreen()
const use2D = computed(() => ((!isWebGLAvailable() || !flags.map3D) && flags.map2DFallback) || useWebGLLost().value)
const use3D = computed(() => flags.map3D && isWebGLAvailable() && !useWebGLLost().value)

/** 图层开关状态：watch 后同步到 Three.js 对象 visible */
const toggles = reactive({
  blocks: true,     // 刷色图：各市分区着色
  beams: true,      // 光柱
  flights: true,    // 飞线
  labels: true,     // 标牌（CSS2D）
  particles: true,  // 粒子
  reflection: true, // 倒影
  ripple: true,     // 波纹
  ring: true,       // 虚线光圈
})

type ToggleKey = keyof typeof toggles
const switchItems: Array<{ key: ToggleKey; name: string }> = [
  { key: 'blocks', name: '刷色图' },
  { key: 'beams', name: '光柱' },
  { key: 'flights', name: '飞线' },
  { key: 'labels', name: '标牌' },
  { key: 'particles', name: '粒子' },
  { key: 'reflection', name: '倒影' },
  { key: 'ripple', name: '波纹' },
  { key: 'ring', name: '光圈' },
]

function toggle(key: ToggleKey): void {
  toggles[key] = !toggles[key]
}

watch(toggles, (val) => {
  Object.entries(val).forEach(([key, visible]) => {
    key === 'blocks' ? setColorMode(visible) : setLayerVisible(key, visible)
  })
})

let ready = false
const loadError = ref('')
onMounted(async () => {
  if (!use3D.value) return
  const container = canvasEl.value
  if (!container) return
  try {
    await init(container)
    ready = true
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : ''
    loadError.value = errMsg || '3D 场景初始化失败'
  }
})

onUnmounted(() => {
  if (ready && canvasEl.value) dispose(canvasEl.value)
})
</script>

<style scoped>
.screen-root {
  position: fixed;
  inset: 0;
  background: #030b1a;
  overflow: hidden;
  font-family: system-ui, 'Microsoft YaHei', sans-serif;
}

.stage {
  position: absolute;
  inset: 0;
}

.load-error {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  z-index: 20;
  max-width: 70%;
  padding: 18px 26px;
  border: 1px solid rgba(255, 110, 110, 0.6);
  border-radius: 8px;
  background: rgba(40, 8, 12, 0.9);
  color: #ffb3b3;
  font-size: 14px;
  line-height: 1.8;
}

/* —— 顶部标题 —— */
.hd {
  position: absolute;
  top: 18px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 16px;
  z-index: 10;
  white-space: nowrap;
}

.hd h1 {
  font-size: 26px;
  font-weight: 700;
  letter-spacing: 6px;
  color: #d8f6ff;
  /* 基线（inkTheme=false）：3D 青绿场景为浅色底，保留青色发光的同时加深色轮廓描边保证可读；
     inkTheme=true 时 text-shadow 被 ink.css 全域置 none、color 由 html.ink-theme .hd h1 接管，本行不生效 */
  text-shadow:
    0 0 2px rgba(7, 19, 31, 0.95),
    0 1px 3px rgba(7, 19, 31, 0.95),
    0 2px 8px rgba(7, 19, 31, 0.8),
    0 0 18px rgba(46, 230, 255, 0.8),
    0 0 42px rgba(46, 230, 255, 0.4);
}

.hd-line {
  width: 180px;
  height: 2px;
  background: linear-gradient(90deg, transparent, #2ee6ff);
}

.hd-line:last-child {
  transform: scaleX(-1);
}

/* —— 返回按钮 —— */
.back {
  position: absolute;
  top: 22px;
  left: 24px;
  z-index: 10;
  padding: 8px 18px;
  border: 1px solid rgba(46, 230, 255, 0.5);
  border-radius: 999px;
  background: rgba(5, 25, 48, 0.7);
  color: #9fe8ff;
  font-size: 13px;
  letter-spacing: 2px;
  cursor: pointer;
  transition: all 0.2s;
}

.back:hover {
  color: #fff;
  border-color: #2ee6ff;
  box-shadow: 0 0 16px rgba(46, 230, 255, 0.45);
}

/* —— 右侧控制面板 —— */
.panel {
  position: absolute;
  top: 90px;
  right: 24px;
  z-index: 10;
  width: 190px;
  padding: 16px 16px 10px;
  background: linear-gradient(160deg, rgba(6, 28, 54, 0.88), rgba(4, 16, 34, 0.88));
  border: 1px solid rgba(46, 230, 255, 0.35);
  border-radius: 10px;
  box-shadow: 0 0 26px rgba(20, 120, 200, 0.25), inset 0 0 24px rgba(20, 120, 200, 0.12);
}

.panel::before,
.panel::after {
  content: '';
  position: absolute;
  width: 12px;
  height: 12px;
  border: 2px solid #2ee6ff;
}

.panel::before {
  top: -1px;
  left: -1px;
  border-right: none;
  border-bottom: none;
}

.panel::after {
  bottom: -1px;
  right: -1px;
  border-left: none;
  border-top: none;
}

.panel h2 {
  margin-bottom: 12px;
  font-size: 14px;
  letter-spacing: 4px;
  color: #7fdcff;
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 0;
  cursor: pointer;
}

.row-name {
  font-size: 13px;
  color: #cfeefc;
  letter-spacing: 2px;
}

/* 赛博风开关 */
.switch {
  position: relative;
  width: 38px;
  height: 20px;
  border: 1px solid rgba(46, 230, 255, 0.5);
  border-radius: 999px;
  background: rgba(10, 30, 58, 0.9);
  cursor: pointer;
  transition: all 0.25s;
}

.switch .knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #3d5f80;
  transition: all 0.25s;
}

.switch.on {
  background: rgba(46, 230, 255, 0.22);
  box-shadow: 0 0 10px rgba(46, 230, 255, 0.5);
}

.switch.on .knob {
  left: 20px;
  background: #6ff3ff;
  box-shadow: 0 0 8px #2ee6ff;
}

.panel-tip {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed rgba(46, 230, 255, 0.25);
  font-size: 11px;
  color: rgba(159, 232, 255, 0.55);
}

/* —— 底部状态条 —— */
.ft {
  position: absolute;
  bottom: 16px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 10;
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 7px 22px;
  border: 1px solid rgba(46, 230, 255, 0.3);
  border-radius: 999px;
  background: rgba(5, 22, 44, 0.7);
  font-size: 12px;
  letter-spacing: 2px;
  color: #8fd8f2;
}

.ft i {
  width: 4px;
  height: 4px;
  border-radius: 50%;
  background: #2ee6ff;
  box-shadow: 0 0 6px #2ee6ff;
}
/* ---------- inkTheme 水墨风覆盖（原 ink.css §8.5，6g-5c 迁入 scoped） ---------- */
html.ink-theme .screen-root{background:var(--ink-bg)}
html.ink-theme .panel.ink-panel{background:var(--ink-panel);border:1px solid var(--ink-line);border-radius:3px 12px 4px 10px / 10px 4px 12px 3px;backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
html.ink-theme .panel.ink-panel::before{content:'';position:absolute;inset:6px;width:auto;height:auto;border:0;pointer-events:none;background-color:transparent;background-image:linear-gradient(var(--ink-line),var(--ink-line)),linear-gradient(var(--ink-line),var(--ink-line)),linear-gradient(var(--ink-line),var(--ink-line)),linear-gradient(var(--ink-line),var(--ink-line)),linear-gradient(var(--ink-line),var(--ink-line)),linear-gradient(var(--ink-line),var(--ink-line)),linear-gradient(var(--ink-line),var(--ink-line)),linear-gradient(var(--ink-line),var(--ink-line));background-size:10px 1px,1px 10px,10px 1px,1px 10px,10px 1px,1px 10px,10px 1px,1px 10px;background-position:left top,left top,right top,right top,left bottom,left bottom,right bottom,right bottom;background-repeat:no-repeat}
html.ink-theme .panel.ink-panel::after{display:none}
html.ink-theme .panel h2{color:var(--ink-text)}
html.ink-theme .panel .row-name{color:var(--ink-text-2)}
html.ink-theme .panel .switch{background:rgba(255,255,255,.55);border:1px solid var(--ink-line);border-radius:3px 6px 4px 7px}
html.ink-theme .panel .switch .knob{background:var(--ink-text-2);border-radius:2px}
html.ink-theme .panel .switch.on{border-color:var(--ink-bamboo);background:color-mix(in srgb,var(--ink-bamboo) 18%,transparent)}
html.ink-theme .panel .switch.on .knob{background:var(--ink-bamboo)}
html.ink-theme .panel .switch.on:hover{background:color-mix(in srgb,var(--ink-bamboo) 18%,transparent)}
html.ink-theme .panel .switch.on::after{content:'';position:absolute;top:-2px;right:-2px;width:5px;height:5px;border-radius:50%;background:var(--ink-seal)}
html.ink-theme .panel-tip{color:var(--ink-text-2);border-top-color:var(--ink-line)}
html.ink-theme .back{background:rgba(255,255,255,.55);color:var(--ink-text)}
html.ink-theme .hd h1{color:var(--ink-text)}
html.ink-theme .hd-line{height:1px;background:var(--ink-line)}
html.ink-theme .ft{border:1px solid var(--ink-line);border-radius:3px 8px 4px 7px;background:var(--ink-panel);color:var(--ink-text-2)}
html.ink-theme .ft i{background:var(--ink-bamboo)}
html.ink-theme .ink-screen-side{position:absolute;top:112px;left:30px;z-index:9;writing-mode:vertical-rl;font-size:22px;letter-spacing:.35em;color:var(--ink-text-2);opacity:.25;pointer-events:none}
</style>
