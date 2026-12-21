<template>
  <!-- 顶部标题 -->
  <header class="hd">
    <div class="hd-line"></div>
    <h1>{{ use2d ? '广西数据可视化大屏（2D 降级）' : '广西壮族自治区 · 3D 数据可视化大屏' }}</h1>
    <div class="hd-line"></div>
  </header>

  <!-- 竖排淡墨装饰字：绝对定位，不占用文档流 -->
  <div class="ink-screen-side" aria-hidden="true">山水广西</div>

  <!-- 返回文旅首页 -->
  <button class="back" @click="goHome">‹ 返回首页</button>
</template>

<script setup lang="ts">
import { useRouter } from 'vue-router'

defineProps<{ use2d: boolean }>()
const router = useRouter()

function goHome(): void {
  router.push('/')
}
</script>

<style scoped>
/* —— 顶部标题 —— */
.hd {
  position: absolute;
  top: 18px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 16px;
  z-index: 10;
  white-space: nowrap;
}

.hd h1 {
  font-size: 26px;
  font-weight: 700;
  letter-spacing: 6px;
  color: #d8f6ff;
  /* 基线（inkTheme=false）：3D 青绿场景为浅色底，保留青色发光的同时加深色轮廓描边保证可读；
     inkTheme=true 时 text-shadow 被 ink.css 全域置 none、color 由 html.ink-theme .hd h1 接管，本行不生效 */
  text-shadow:
    0 0 2px rgba(7, 19, 31, 0.95),
    0 1px 3px rgba(7, 19, 31, 0.95),
    0 2px 8px rgba(7, 19, 31, 0.8),
    0 0 18px rgba(46, 230, 255, 0.8),
    0 0 42px rgba(46, 230, 255, 0.4);
}

.hd-line {
  width: 180px;
  height: 2px;
  background: linear-gradient(90deg, transparent, #2ee6ff);
}

.hd-line:last-child {
  transform: scaleX(-1);
}

/* —— 返回按钮 —— */
.back {
  position: absolute;
  top: 22px;
  left: 24px;
  z-index: 10;
  padding: 8px 18px;
  border: 1px solid rgba(46, 230, 255, 0.5);
  border-radius: 999px;
  background: rgba(5, 25, 48, 0.7);
  color: #9fe8ff;
  font-size: 13px;
  letter-spacing: 2px;
  cursor: pointer;
  transition: all 0.2s;
}

.back:hover {
  color: #fff;
  border-color: #2ee6ff;
  box-shadow: 0 0 16px rgba(46, 230, 255, 0.45);
}

/* ---------- inkTheme 水墨风覆盖（原 ScreenView scoped，6g-5c 迁入） ---------- */
html.ink-theme .back{background:rgba(255,255,255,.55);color:var(--ink-text)}
html.ink-theme .hd h1{color:var(--ink-text)}
html.ink-theme .hd-line{height:1px;background:var(--ink-line)}
html.ink-theme .ink-screen-side{position:absolute;top:112px;left:30px;z-index:9;writing-mode:vertical-rl;font-size:22px;letter-spacing:.35em;color:var(--ink-text-2);opacity:.25;pointer-events:none}
</style>
