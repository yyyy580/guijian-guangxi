<template>
  <span class="mist mist-left"></span>
  <span class="mist mist-right"></span>
  <span class="mist mist-bottom"></span>
</template>

<script setup lang="ts">
// 纯静态装饰层：云雾（多根节点，直接作为 .scenery-front 的子元素，DOM 结构不变）
</script>

<style scoped>
/* ---------- 云雾 ---------- */
.mist {
  position: absolute;
  display: block;
  background: radial-gradient(ellipse at center, rgba(250, 247, 238, 0.55), rgba(250, 247, 238, 0) 70%);
  opacity: 0.3;
  animation: ink-mist 12s ease-in-out infinite alternate;
}

.mist-left {
  left: -4%;
  top: 30%;
  width: 34%;
  height: 22%;
}

.mist-right {
  right: -6%;
  top: 44%;
  width: 38%;
  height: 24%;
  animation-delay: -5s;
}

.mist-bottom {
  left: 20%;
  bottom: 2%;
  width: 60%;
  height: 16%;
  opacity: 0.16;
  animation-delay: -3s;
}

@keyframes ink-mist {
  from { transform: translateX(0); }
  to { transform: translateX(18px); }
}
</style>
