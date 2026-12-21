<template>
  <div class="boot-overlay">
    <i class="ink-paper-texture" aria-hidden="true"></i>
    <div class="boot-ring"></div>
    <p class="boot-text ink-title">{{ dataBoot ? '桂见广西 · 正在唤醒四城九景' : '桂见广西 · 正在构建 3D 地图' }}<i class="ink-boot-dot" aria-hidden="true"></i></p>
  </div>
</template>

<script setup lang="ts">
defineProps<{ dataBoot: boolean }>()
</script>

<style scoped>
/* ---------- 首屏启动遮罩 ---------- */
.boot-overlay {
  position: fixed;
  inset: 0;
  z-index: 300;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 22px;
  background:
    radial-gradient(ellipse at 50% 38%, rgba(20, 52, 84, 0.5) 0%, transparent 62%),
    var(--bg-deep, #07131f);
}

.boot-ring {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  border: 3px solid rgba(125, 211, 252, 0.18);
  border-top-color: var(--accent, #38bdf8);
  animation: boot-spin 0.9s linear infinite;
}

.boot-text {
  font-size: 14px;
  letter-spacing: 4px;
  color: rgba(232, 241, 248, 0.72);
  animation: boot-breathe 2s ease-in-out infinite;
}

@keyframes boot-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes boot-breathe {
  0%,
  100% {
    opacity: 0.55;
  }
  50% {
    opacity: 1;
  }
}

/* ---------- inkTheme 水墨风覆盖（原 HomeView scoped，6g-5c 迁入） ---------- */
html.ink-theme .boot-overlay{background:var(--ink-bg)}
html.ink-theme .boot-overlay .boot-ring{border-color:var(--ink-line);border-top-color:var(--ink-blue)}
html.ink-theme .boot-overlay .boot-text{color:var(--ink-text-2)}
html.ink-theme .boot-overlay .ink-boot-dot{width:6px;height:6px;margin-left:10px;border-radius:50%;background:var(--ink-seal);vertical-align:middle;animation:ink-boot-breathe 1.6s var(--ink-ease) infinite}
@keyframes ink-boot-breathe{0%,100%{opacity:.35;scale:.85}50%{opacity:1;scale:1.15}}
</style>
