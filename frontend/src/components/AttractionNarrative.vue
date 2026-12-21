<template>
  <el-tabs v-model="tab" class="story-tabs">
    <el-tab-pane label="地理科普" name="geo">
      <p>{{ narrative.geo }}</p>
    </el-tab-pane>
    <el-tab-pane label="民间传说" name="legend">
      <p>{{ narrative.legend }}</p>
    </el-tab-pane>
    <el-tab-pane label="历史人事" name="history">
      <p>{{ narrative.history }}</p>
    </el-tab-pane>
    <el-tab-pane label="风物延伸" name="extended">
      <p>{{ narrative.extended }}</p>
    </el-tab-pane>
  </el-tabs>
</template>

<script setup lang="ts">
import { ref } from 'vue'

interface Narrative {
  geo: string
  legend: string
  history: string
  extended: string
}

defineProps<{ narrative: Narrative }>()

const tab = ref('geo')
</script>

<style scoped>
.story-tabs {
  margin-top: 6px;
}

.story-tabs p {
  font-size: 14px;
  line-height: 2;
  color: rgba(240, 247, 252, 0.94);
  white-space: pre-line;
  text-shadow: 0 1px 8px rgba(0, 0, 0, 0.7);
}

/* Element Plus tabs 深色适配 */
:deep(.el-tabs__item) {
  color: var(--text-dim);
}

:deep(.el-tabs__item.is-active),
:deep(.el-tabs__item:hover) {
  color: var(--accent);
}

:deep(.el-tabs__active-bar) {
  background-color: var(--accent);
}

:deep(.el-tabs__nav-wrap::after) {
  background-color: rgba(125, 211, 252, 0.15);
}
/* ---------- inkTheme 水墨风覆盖（原 ink.css §8.3，6g-5c 迁入 scoped） ---------- */
html.ink-theme .story-tabs p{color:var(--ink-text)}
html.ink-theme .story-tabs :deep(.el-tabs__item){position:relative;letter-spacing:.06em}
html.ink-theme .story-tabs :deep(.el-tabs__active-bar){height:2px;background-color:var(--ink-bamboo)}
html.ink-theme .story-tabs :deep(.el-tabs__item.is-active){color:var(--ink-bamboo)}
html.ink-theme .story-tabs :deep(.el-tabs__item.is-active::after){content:'';position:absolute;right:-2px;bottom:9px;width:5px;height:5px;border-radius:50%;background:var(--ink-seal)}
html.ink-theme .story-tabs :deep(.el-tabs__nav-wrap::after){background-color:var(--ink-line)}
</style>
