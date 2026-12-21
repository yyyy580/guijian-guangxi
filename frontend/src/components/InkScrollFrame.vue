<template>
  <span class="scroll-rail rail-left"></span>
  <span class="scroll-rail rail-right"></span>
  <span class="scroll-edge edge-top"></span>
  <span class="scroll-edge edge-bottom"></span>
</template>

<script setup lang="ts">
// 纯静态装饰层：古画卷轴包边（多根节点，直接作为 .scenery-front 的子元素）
</script>

<style scoped>
/* ---------- 古画卷轴包边 ---------- */
.scroll-rail {
  position: absolute;
  top: 0;
  bottom: 0;
  width: 14px;
  background: linear-gradient(90deg, #5a4b38, #8a7357 45%, #5a4b38);
  opacity: 0.85;
}

.rail-left {
  left: 0;
  border-right: 1px solid rgba(43, 43, 43, 0.4);
}

.rail-right {
  right: 0;
  border-left: 1px solid rgba(43, 43, 43, 0.4);
}

.scroll-edge {
  position: absolute;
  left: 14px;
  right: 14px;
  height: 8px;
  background: linear-gradient(180deg, #5a4b38, #8a7357);
  opacity: 0.8;
}

.edge-top { top: 0; }
.edge-bottom { bottom: 0; }
</style>
