<template>
  <!-- 远景：两层水墨群山（位于透明 Canvas 之后） -->
  <div class="scenery-back">
    <svg class="mountain mountain-far" viewBox="0 0 1440 320" preserveAspectRatio="none">
      <path d="M0,250 C120,225 200,150 330,165 C460,180 520,235 650,215 C780,195 840,110 980,125 C1120,140 1200,215 1320,200 C1380,193 1420,210 1440,205 L1440,320 L0,320 Z" />
    </svg>
    <svg class="mountain mountain-mid" viewBox="0 0 1440 320" preserveAspectRatio="none">
      <path d="M0,285 C130,260 230,205 370,220 C510,235 600,278 740,250 C880,222 950,160 1090,178 C1230,196 1330,265 1440,248 L1440,320 L0,320 Z" />
    </svg>
    <svg class="mountain mountain-near" viewBox="0 0 1440 320" preserveAspectRatio="none">
      <path d="M0,305 C110,285 200,245 330,255 C460,265 560,300 700,285 C840,270 920,225 1060,238 C1200,251 1320,300 1440,288 L1440,320 L0,320 Z" />
    </svg>
  </div>
</template>

<script setup lang="ts">
// 纯静态装饰层：远景水墨群山（无 JS 逻辑）
</script>

<style scoped>
/* ---------- 远山 ---------- */
.mountain {
  position: absolute;
  left: 0;
  width: 100%;
}

.mountain-far {
  top: 2%;
  height: 36%;
  fill: #b9cbc3;
  opacity: 0.3;
  filter: blur(14px);
  animation: ink-mountain 22s ease-in-out infinite alternate;
}

.mountain-mid {
  top: 9%;
  height: 34%;
  fill: #9fb8ad;
  opacity: 0.3;
  filter: blur(10px);
  animation: ink-mountain 18s ease-in-out infinite alternate-reverse;
}

.mountain-near {
  top: 18%;
  height: 30%;
  fill: #c3d6cc;
  opacity: 0.24;
  filter: blur(6px);
  animation: ink-mountain 15s ease-in-out infinite alternate;
}

@keyframes ink-mountain {
  from { transform: translateY(0); }
  to { transform: translateY(8px); }
}
</style>
