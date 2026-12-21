<template>
  <div class="toast-stack" aria-live="polite">
    <div v-for="item in toasts" :key="item.id" :data-testid="item.eventName" class="toast">{{ item.message }}</div>
  </div>
</template>

<script setup lang="ts">
import { onUnmounted, ref } from 'vue'

type ToastEventName = 'session-rebuilt-toast' | 'session-rebuild-failed' | 'rate-limit-toast' | 'network-error'
interface ToastItem { id: number; eventName: ToastEventName; message: string }

const DEFAULTS: Record<ToastEventName, string> = {
  'session-rebuilt-toast': '会话已过期，已自动重建，请继续提问。',
  'session-rebuild-failed': '会话重建失败，请刷新页面重试。',
  'rate-limit-toast': '请求过于频繁，请稍后再试。',
  'network-error': '网络连接中断，请检查网络后重试。',
}
const EVENT_NAMES: ToastEventName[] = ['session-rebuilt-toast', 'session-rebuild-failed', 'rate-limit-toast', 'network-error']
const TIMEOUT_MS = 4000

const toasts = ref<ToastItem[]>([])
const timers = new Set<ReturnType<typeof setTimeout>>()
const listeners: Array<{ name: ToastEventName; handler: (event: Event) => void }> = []
let seq = 0

function removeToast(id: number): void {
  toasts.value = toasts.value.filter((item) => item.id !== id)
}

EVENT_NAMES.forEach((name) => {
  const handler = (event: Event): void => {
    const detail = (event as CustomEvent<{ message?: string }>).detail
    const message = typeof detail?.message === 'string' && detail.message.trim() ? detail.message : DEFAULTS[name]
    const id = ++seq
    toasts.value = [...toasts.value.filter((item) => item.eventName !== name), { id, eventName: name, message }]
    const timer = setTimeout(() => {
      timers.delete(timer)
      removeToast(id)
    }, TIMEOUT_MS)
    timers.add(timer)
  }
  window.addEventListener(name, handler)
  listeners.push({ name, handler })
})

onUnmounted(() => {
  listeners.forEach(({ name, handler }) => window.removeEventListener(name, handler))
  listeners.length = 0
  timers.forEach((timer) => clearTimeout(timer))
  timers.clear()
  toasts.value = []
})
</script>

<style scoped>
.toast-stack{position:fixed;top:20px;right:20px;z-index:9999;display:flex;flex-direction:column;gap:8px;align-items:flex-end;pointer-events:none}
.toast{max-width:min(420px,calc(100vw - 40px));padding:10px 16px;border-radius:8px;border:1px solid rgba(47,68,56,.25);background:rgba(245,240,230,.96);color:#2f4438;font-size:13px;line-height:1.6;letter-spacing:.5px;pointer-events:none}
</style>
