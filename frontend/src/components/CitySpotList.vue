<template>
  <!-- 景点清单：信息展示 + 100% 可靠的卡片入口（不依赖 3D 拾取） -->
  <aside class="spot-list">
    <h3>{{ city.name }}景点</h3>
    <button
      v-for="a in attractions"
      :key="a.id"
      class="spot-item"
      :data-testid="use3d ? `attraction-node-${a.id}` : null"
      :style="{ '--city-color': city.color }"
      @click="emit('pick', a)"
    >
      <i class="dot" :style="{ background: city.color, boxShadow: `0 0 8px ${city.color}` }"></i>
      <span class="name">{{ a.name }}</span>
      <span class="tags">{{ (a.tags ?? []).join(' / ') }}</span>
    </button>
  </aside>
</template>

<script setup lang="ts">
import type { CityInfo } from '@/stores/app'

type CitySpotItem = { id: string; name: string; tags?: string[] }

defineProps<{
  city: CityInfo
  attractions: CitySpotItem[]
  use3d: boolean
}>()

const emit = defineEmits<{ (e: 'pick', attraction: CitySpotItem): void }>()
</script>

<style scoped>
.spot-list {
  position: absolute;
  left: 36px;
  bottom: 36px;
  z-index: 4;
  display: flex;
  flex-direction: column;
  gap: 10px;
  min-width: 240px;
}

.spot-list h3 {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-dim);
  /* 基线（inkTheme=false）：浅色场景上为 --text-dim 叠加深色轮廓描边；inkTheme=true 时 ink.css 将全域 text-shadow 置 none，保持原视觉不变 */
  text-shadow:
    0 0 2px rgba(7, 19, 31, 0.9),
    0 1px 3px rgba(7, 19, 31, 0.9),
    0 0 8px rgba(7, 19, 31, 0.75);
  letter-spacing: 3px;
  margin-bottom: 2px;
}

.spot-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 16px;
  background: var(--bg-panel);
  border: 1px solid rgba(125, 211, 252, 0.18);
  border-radius: 12px;
  color: var(--text-main);
  font-size: 14px;
  cursor: pointer;
  transition: all 0.25s ease;
  text-align: left;
}

.spot-item:hover {
  border-color: var(--city-color, var(--accent));
  transform: translateX(4px);
  background: rgba(56, 189, 248, 0.08);
}

.spot-item .dot {
  flex: none;
  width: 9px;
  height: 9px;
  border-radius: 50%;
}

.spot-item .name {
  font-weight: 600;
  letter-spacing: 1px;
}

.spot-item .tags {
  font-size: 11px;
  color: var(--text-dim);
  margin-left: auto;
}

/* ---------- inkTheme 水墨风覆盖（原 CityMap scoped，6g-5c 迁入） ---------- */
html.ink-theme .spot-item{position:relative;background:#f7f0dd;border:1px solid var(--ink-line);border-left:3px solid #8a7a5e;border-radius:1px;color:var(--ink-text)}
html.ink-theme .spot-item::before{content:'';position:absolute;left:0;top:0;bottom:0;width:3px;background:var(--ink-bamboo);opacity:0;transition:opacity 160ms var(--ink-ease)}
html.ink-theme .spot-item:hover,html.ink-theme .spot-item:focus-visible{border-color:var(--ink-blue);background-color:rgba(255,255,255,.72);background-image:radial-gradient(120% 120% at 20% 20%,color-mix(in srgb,var(--ink-bamboo) 20%,transparent),transparent 65%),radial-gradient(120% 120% at 80% 80%,color-mix(in srgb,var(--ink-blue) 16%,transparent),transparent 68%)}
html.ink-theme .spot-item:hover::before,html.ink-theme .spot-item:focus-visible::before{opacity:1}
html.ink-theme .spot-item .dot{display:none}
html.ink-theme .spot-item .tags{color:var(--ink-text-2)}
</style>
