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

      <svg class="birds" viewBox="0 0 200 60">
        <defs>
          <!-- 飞白：湍流位移把笔锋边缘磨出干笔颗粒，避免线条像印刷图标 -->
          <filter id="gx-bird-rough" x="-45%" y="-45%" width="190%" height="190%">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="11" result="grain" />
            <feDisplacementMap in="SourceGraphic" in2="grain" scale="1.25" xChannelSelector="R" yChannelSelector="G" />
          </filter>
        </defs>
        <g class="bird b1" filter="url(#gx-bird-rough)">
          <g class="wing">
            <path d="M18 16.6 C12 13 6.5 10.6 1 9.4 L0 9.2 C6 10.8 12 13.6 18 17.6 Z" />
            <path d="M20 16.6 C26 13 31.5 10.6 37 9.4 L38 9.2 C32 10.8 26 13.6 20 17.6 Z" />
            <ellipse cx="19" cy="17.1" rx="1.8" ry="1" />
          </g>
        </g>
        <g class="bird b2" transform="translate(70 28) scale(.62) rotate(-5)" filter="url(#gx-bird-rough)">
          <g class="wing">
            <path d="M18 16.6 C12 13 6.5 10.6 1 9.4 L0 9.2 C6 10.8 12 13.6 18 17.6 Z" />
            <path d="M20 16.6 C26 13 31.5 10.6 37 9.4 L38 9.2 C32 10.8 26 13.6 20 17.6 Z" />
            <ellipse cx="19" cy="17.1" rx="1.8" ry="1" />
          </g>
        </g>
        <g class="bird b3" transform="translate(126 8) scale(.78) rotate(4)" filter="url(#gx-bird-rough)">
          <g class="wing">
            <path d="M18 16.6 C12 13 6.5 10.6 1 9.4 L0 9.2 C6 10.8 12 13.6 18 17.6 Z" />
            <path d="M20 16.6 C26 13 31.5 10.6 37 9.4 L38 9.2 C32 10.8 26 13.6 20 17.6 Z" />
            <ellipse cx="19" cy="17.1" rx="1.8" ry="1" />
          </g>
        </g>
      </svg>

      <div class="water-wash"></div>

      <!-- 孤舟：纯色填充剪影（船身两头翘起 + 戴斗笠的渔翁），无线条无箭头 -->
      <svg class="boat" viewBox="0 0 120 64">
        <g class="boat-ink">
          <path d="M6 27 C26 36 42 39 60 39 C78 39 94 36 114 26 C112 46 90 58 60 58 C30 58 8 46 6 27 Z" />
          <path d="M47 39 C47 33 50 29 54 29 C58 29 61 33 61 39 Z" />
          <path d="M54 18 C48 20 43 24 38 28 C46 31 62 31 70 28 C65 24 60 20 54 18 Z" />
        </g>
      </svg>

      <span class="scroll-rail rail-left"></span>
      <span class="scroll-rail rail-right"></span>
      <span class="scroll-edge edge-top"></span>
      <span class="scroll-edge edge-bottom"></span>
    </div>
  </div>
</template>

<script setup lang="ts">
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

/* ---------- 飞鸟 ---------- */
.birds {
  position: absolute;
  top: 8%;
  left: 24%;
  width: 190px;
  height: 57px;
  opacity: 0;
  animation: ink-birds 52s ease-in-out infinite;
}

/* 淡墨灰填充 + 飞白滤波：远看是几笔"人"字，不是倒写的 m */
.bird {
  fill: #55544d;
  opacity: 0.55;
}

.bird .wing {
  transform-box: fill-box;
  transform-origin: center;
  animation: ink-wing 2.2s ease-in-out infinite alternate;
}

.b2 .wing { animation-delay: 0.3s; }
.b3 .wing { animation-delay: 0.6s; }

@keyframes ink-wing {
  from { transform: scaleY(0.86); }
  to { transform: scaleY(1.06); }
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
