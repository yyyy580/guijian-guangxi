<template>
  <div class="water-wash"></div>

  <!-- 孤舟：纯色填充剪影（船身两头翘起 + 戴斗笠的渔翁），无线条无箭头 -->
  <svg class="boat" viewBox="0 0 120 64">
    <g class="boat-ink">
      <path d="M6 27 C26 36 42 39 60 39 C78 39 94 36 114 26 C112 46 90 58 60 58 C30 58 8 46 6 27 Z" />
      <path d="M47 39 C47 33 50 29 54 29 C58 29 61 33 61 39 Z" />
      <path d="M54 18 C48 20 43 24 38 28 C46 31 62 31 70 28 C65 24 60 20 54 18 Z" />
    </g>
  </svg>
</template>

<script setup lang="ts">
// 纯静态装饰层：水面与孤舟（无 JS 逻辑）
</script>

<style scoped>
/* ---------- 水面与孤舟 ---------- */
.water-wash {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 22%;
  background: linear-gradient(180deg, transparent, rgba(74, 124, 142, 0.08));
}

.boat {
  position: absolute;
  left: 4.5%;
  bottom: 13%;
  width: 104px;
  height: 56px;
  animation: ink-boat 6s ease-in-out infinite alternate;
}

.boat-ink {
  fill: #2b2b2b;
  opacity: 0.4;
}

@keyframes ink-boat {
  from { transform: translateY(0); }
  to { transform: translateY(4px); }
}
</style>
