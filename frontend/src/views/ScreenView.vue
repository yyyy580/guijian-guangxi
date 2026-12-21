<template>
  <div class="screen-root" data-testid="screen-view">
    <!-- 2D SVG 降级大屏（无 WebGL / map3D 关闭 / map2DFallback 开启） -->
    <Screen2D v-if="use2D" />
    <!-- 3D 画布（CSS2D 标签层由 MapRenderer 在画布容器内自建） -->
    <div v-else-if="use3D" ref="canvasEl" class="stage"></div>

    <!-- 数据加载失败提示 -->
    <div v-if="loadError" class="load-error">{{ loadError }}</div>

    <!-- 顶部标题 / 装饰字 / 返回按钮 -->
    <ScreenHeader :use2d="use2D" />

    <!-- 右侧悬浮控制面板：开关与 Three.js 对象 visible 双向同步（2D 模式隐藏） -->
    <ScreenControls v-if="!use2D" :items="switchItems" :toggles="toggles" @toggle="toggle" />

    <!-- 底部状态条 -->
    <ScreenFooter :use2d="use2D" />
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted, watch } from 'vue'
import { useGuangxiScreen } from '@/composables/useGuangxiScreen'
import { isWebGLAvailable, useWebGLLost } from '@/utils/webgl'
import Screen2D from '@/components/Screen2D.vue'
import ScreenHeader from '@/components/ScreenHeader.vue'
import ScreenControls from '@/components/ScreenControls.vue'
import ScreenFooter from '@/components/ScreenFooter.vue'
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

/* ---------- inkTheme 水墨风覆盖（原 ink.css §8.5，6g-5c 迁入 scoped） ---------- */
html.ink-theme .screen-root{background:var(--ink-bg)}
</style>
