<template>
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
</template>

<script setup lang="ts">
// 纯静态装饰层：飞鸟（无 JS 逻辑）
</script>

<style scoped>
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
</style>
