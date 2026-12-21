<template>
  <div class="ink-frame">
    <slot />
    <span v-if="seal" class="ink-seal">{{ seal }}</span>
  </div>
</template>

<script setup lang="ts">
/**
 * 水墨包装组件：默认 slot 内容分发 + 可选印章角标。
 * 用法：<InkFrame seal="桂">…业务内容…</InkFrame>
 * 仅提供定位上下文，不改变内部既有布局；印章样式复用 ink.css 的 .ink-seal。
 */
defineProps({
  seal: { type: String, default: '' },
})
</script>

<style scoped>
.ink-frame {
  position: relative;
}

.ink-frame > .ink-seal {
  position: absolute;
  top: 6px;
  right: 6px;
  z-index: 1;
}
</style>
