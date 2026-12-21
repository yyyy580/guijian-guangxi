<template>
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
</template>

<script setup lang="ts">
defineProps<{
  tooltip: { show: boolean; name: string; summary: string; x: number; y: number }
}>()
</script>

<style scoped>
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

/* ---------- inkTheme 水墨风覆盖（原 CityMap scoped，6g-5c 迁入） ---------- */
html.ink-theme .spot-tip.ink-panel{background:var(--ink-panel);border:1px solid var(--ink-line);border-radius:3px 8px 4px 7px}
html.ink-theme .spot-tip.ink-panel::before{display:none}
html.ink-theme .spot-tip b{color:var(--ink-text)}
html.ink-theme .spot-tip span,html.ink-theme .spot-tip i{color:var(--ink-text-2)}
</style>
