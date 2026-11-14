<template>
  <!-- 纯装饰国风画卷层：远山/云雾/飞鸟/水面/孤舟/卷轴包边
       全部 pointer-events:none，绝不阻挡地图拖拽与光柱点击 -->
  <div class="ink-scenery" aria-hidden="true">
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

    <!-- 中景/近景：云雾、飞鸟、水色、孤舟、卷轴 -->
    <div class="scenery-front">
      <span class="mist mist-left"></span>
      <span class="mist mist-right"></span>
      <span class="mist mist-bottom"></span>

      <svg class="birds" viewBox="0 0 260 60">
        <g class="bird b1"><path class="wing" d="M10 30 Q20 18 30 30 Q40 18 50 30" /></g>
        <g class="bird b2"><path class="wing" d="M80 20 Q88 10 96 20 Q104 10 112 20" /></g>
        <g class="bird b3"><path class="wing" d="M150 36 Q160 26 170 36 Q180 26 190 36" /></g>
      </svg>

      <div class="water-wash"></div>

      <svg class="boat" viewBox="0 0 140 60">
        <path class="hull" d="M12 38 Q70 52 128 38 L118 46 Q70 56 22 46 Z" />
        <path class="fisher" d="M68 36 L68 22" />
        <circle class="head" cx="68" cy="19" r="3.2" />
        <path class="hat" d="M58 18 L78 18 L68 8 Z" />
        <path class="pole" d="M68 26 L96 40" />
      </svg>

      <span class="scroll-rail rail-left"></span>
      <span class="scroll-rail rail-right"></span>
      <span class="scroll-edge edge-top"></span>
      <span class="scroll-edge edge-bottom"></span>
    </div>
  </div>
</template>

<script setup>
// 纯静态装饰组件，无 JS 逻辑
</script>

<style scoped>
.ink-scenery {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

.ink-scenery * {
  pointer-events: none;
}

.scenery-back,
.scenery-front {
  position: absolute;
  inset: 0;
}

.scenery-back { z-index: 0; }
.scenery-front { z-index: 3; }

/* ---------- 远山 ---------- */
.mountain {
  position: absolute;
  left: 0;
  width: 100%;
}

.mountain-far {
  top: 2%;
  height: 36%;
  fill: #dfe7e2;
  opacity: 0.8;
  filter: blur(1.6px);
  animation: ink-mountain 22s ease-in-out infinite alternate;
}

.mountain-mid {
  top: 9%;
  height: 34%;
  fill: #a9c0b5;
  opacity: 0.7;
  filter: blur(0.8px);
  animation: ink-mountain 18s ease-in-out infinite alternate-reverse;
}

.mountain-near {
  top: 18%;
  height: 30%;
  fill: #c8dad0;
  opacity: 0.55;
  filter: blur(0.4px);
  animation: ink-mountain 15s ease-in-out infinite alternate;
}

@keyframes ink-mountain {
  from { transform: translateY(0); }
  to { transform: translateY(8px); }
}

/* ---------- 云雾 ---------- */
.mist {
  position: absolute;
  display: block;
  background: radial-gradient(ellipse at center, rgba(255, 255, 255, 0.65), rgba(255, 255, 255, 0) 70%);
  opacity: 0.38;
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
  opacity: 0.28;
  animation-delay: -3s;
}

@keyframes ink-mist {
  from { transform: translateX(0); }
  to { transform: translateX(18px); }
}

/* ---------- 飞鸟 ---------- */
.birds {
  position: absolute;
  top: 13%;
  left: 8%;
  width: 220px;
  height: 60px;
  opacity: 0;
  animation: ink-birds 46s ease-in-out infinite;
}

.bird .wing {
  fill: none;
  stroke: #2b2b2b;
  stroke-width: 1.6;
  stroke-linecap: round;
  opacity: 0.55;
  transform-box: fill-box;
  transform-origin: center;
  animation: ink-wing 1.6s ease-in-out infinite alternate;
}

.b2 .wing { animation-delay: 0.2s; }
.b3 .wing { animation-delay: 0.4s; }

@keyframes ink-wing {
  from { transform: scaleY(0.75); }
  to { transform: scaleY(1.1); }
}

@keyframes ink-birds {
  0% { transform: translate(-6vw, 0); opacity: 0; }
  8% { opacity: 0.55; }
  88% { opacity: 0.55; }
  100% { transform: translate(44vw, -10px); opacity: 0; }
}

/* ---------- 水面与孤舟 ---------- */
.water-wash {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 22%;
  background: linear-gradient(180deg, transparent, rgba(74, 124, 142, 0.14));
}

.boat {
  position: absolute;
  left: 30%;
  bottom: 4.5%;
  width: 110px;
  height: 48px;
  opacity: 0.6;
  animation: ink-boat 6s ease-in-out infinite alternate;
}

.boat .hull,
.boat .fisher,
.boat .hat,
.boat .pole {
  fill: none;
  stroke: #2b2b2b;
  stroke-width: 2;
  stroke-linecap: round;
}

.boat .hull {
  fill: rgba(43, 43, 43, 0.18);
}

.boat .head {
  fill: #2b2b2b;
}

@keyframes ink-boat {
  from { transform: translateY(0); }
  to { transform: translateY(4px); }
}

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
