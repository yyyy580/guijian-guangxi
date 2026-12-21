<template>
  <!-- 城市背景图：底层模糊 cover 补边 + 上层 contain 完整原图（无拉伸），再蒙宣纸雾 -->
  <div class="city-bg" aria-hidden="true">
    <div class="city-bg-blur" :style="bgStyle"></div>
    <div class="city-bg-photo" :style="bgStyle"></div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ cityId: string }>()

/** 四城背景图（严格按用户给定顺序：百色 / 南宁 / 桂林 / 北海） */
const CITY_BG: Record<string, string> = {
  baise: '/city-bg/baise.jpg',
  nanning: '/city-bg/nanning.jpg',
  guilin: '/city-bg/guilin.jpg',
  beihai: '/city-bg/beihai.jpg',
}
const bgUrl = computed(() => CITY_BG[props.cityId] || '')
const bgStyle = computed(() => (bgUrl.value ? { backgroundImage: `url("${bgUrl.value}")` } : {}))
</script>

<style scoped>
/* ---------- 城市背景图 ---------- */
.city-bg {
  position: absolute;
  inset: 0;
  z-index: -2;
  overflow: hidden;
  pointer-events: none;
}

/* 底层：同图 cover + 模糊，填充 contain 留下的留白，不产生空白条 */
.city-bg-blur {
  position: absolute;
  inset: -48px;
  background-size: cover;
  background-position: center;
  filter: blur(30px) saturate(0.85);
  opacity: 0.55;
  transform: scale(1.06);
}

/* 上层：contain 完整显示原图，保持比例、无拉伸变形 */
.city-bg-photo {
  position: absolute;
  inset: 0;
  background-size: contain;
  background-position: center;
  background-repeat: no-repeat;
}

/* 宣纸雾化遮罩：降低背景对比度，保证地图与文字可读 */
.city-bg::after {
  content: '';
  position: absolute;
  inset: 0;
  background: rgba(245, 240, 230, 0.42);
}
</style>
