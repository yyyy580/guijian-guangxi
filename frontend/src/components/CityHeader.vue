<template>
  <header class="city-hud">
    <button class="back-btn" @click="emit('back')">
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
</template>

<script setup lang="ts">
import type { CityInfo } from '@/stores/app'

defineProps<{ city: CityInfo }>()
const emit = defineEmits<{ (e: 'back'): void }>()
</script>

<style scoped>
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

/* ---------- inkTheme 水墨风覆盖（原 CityMap scoped，6g-5c 迁入） ---------- */
html.ink-theme .city-head h2{color:var(--ink-text) !important}
html.ink-theme .city-head p{color:var(--ink-text-2)}
html.ink-theme .hint.ink-panel{padding:6px 14px;border-radius:3px 8px 4px 7px;color:var(--ink-text-2)}
html.ink-theme .hint.ink-panel::before{display:none}
html.ink-theme .back-btn{background:rgba(255,255,255,.55);color:var(--ink-text)}
</style>
