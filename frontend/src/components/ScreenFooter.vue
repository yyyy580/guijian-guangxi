<template>
  <!-- 底部状态条 -->
  <footer class="ft">
    <span>14 地级市</span><i></i><span>飞线中心：南宁</span><i></i><span>{{ use2d ? '2D 降级 · Vue3' : 'Three.js · Vue3 · BLOOM' }}</span>
  </footer>
</template>

<script setup lang="ts">
defineProps<{ use2d: boolean }>()
</script>

<style scoped>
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

/* ---------- inkTheme 水墨风覆盖（原 ScreenView scoped，6g-5c 迁入） ---------- */
html.ink-theme .ft{border:1px solid var(--ink-line);border-radius:3px 8px 4px 7px;background:var(--ink-panel);color:var(--ink-text-2)}
html.ink-theme .ft i{background:var(--ink-bamboo)}
</style>
