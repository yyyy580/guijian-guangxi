<template>
  <div class="msg-src">
    <span
      v-for="item in items"
      :key="item.attractionId"
      class="source-item"
      data-testid="chat-source-item"
    >{{ item.title }}</span>
  </div>
</template>

<script setup lang="ts">
defineProps<{ items: Array<{ attractionId: string; title: string }> }>()
</script>

<style scoped>
.msg-src{margin-top:8px;display:flex;flex-wrap:wrap;gap:6px}
.source-item{font-size:11px;padding:2px 9px;border-radius:999px;border:1px solid rgba(125,211,252,.35);color:var(--accent)}
/* ---------- inkTheme 水墨风覆盖（原 ink.css §8.1，6g-5c 迁入 scoped） ---------- */
html.ink-theme .msg-src span{border:1px solid var(--ink-line);border-radius:3px 6px 4px 7px;color:var(--ink-text-2);background:transparent}
</style>
