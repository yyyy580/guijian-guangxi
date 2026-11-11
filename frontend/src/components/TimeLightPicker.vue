<template>
  <!-- 时间光照主题选择器：auto 按本地时间 + 四主题手动选择（dayNightLighting 开关控制显隐） -->
  <div v-if="flags.dayNightLighting" class="light-picker" role="radiogroup" aria-label="时间光照主题">
    <button
      v-for="(t, key) in themes"
      :key="key"
      class="lp-btn"
      :class="{ active: store.resolvedTheme === key }"
      :title="`${t.label}${store.lightingTheme === key ? '（手动）' : ''}`"
      role="radio"
      :aria-checked="store.resolvedTheme === key"
      @click="store.setLightingTheme(store.lightingTheme === key ? 'auto' : key)"
    >
      <span class="lp-icon">{{ t.icon }}</span>
      <span class="lp-label">{{ t.label }}</span>
    </button>
    <span class="lp-auto" :class="{ on: store.lightingTheme === 'auto' }">跟随时间</span>
  </div>
</template>

<script setup>
import { useAppStore } from '@/stores/app'
import flags from '@/config/feature.flags'
import { LIGHT_THEMES } from '@/composables/useLighting'

const store = useAppStore()
const themes = LIGHT_THEMES
</script>

<style scoped>
.light-picker {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 999px;
  border: 1px solid rgba(125, 211, 252, 0.3);
  background: rgba(7, 19, 31, 0.72);
  backdrop-filter: blur(8px);
}

.lp-btn {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 4px 9px;
  border-radius: 999px;
  border: 1px solid transparent;
  background: transparent;
  color: rgba(232, 241, 248, 0.72);
  font-size: 12px;
  cursor: pointer;
  transition: all 0.18s;
}

.lp-btn:hover {
  color: var(--accent);
  border-color: rgba(125, 211, 252, 0.4);
}

.lp-btn.active {
  color: var(--accent);
  border-color: var(--accent);
  background: rgba(125, 211, 252, 0.1);
  box-shadow: 0 0 10px rgba(125, 211, 252, 0.25);
}

.lp-icon {
  font-size: 13px;
}

.lp-label {
  font-size: 11.5px;
  letter-spacing: 1px;
}

.lp-auto {
  font-size: 10px;
  color: rgba(232, 241, 248, 0.35);
  padding-right: 4px;
}

.lp-auto.on {
  color: rgba(125, 211, 252, 0.65);
}
</style>
