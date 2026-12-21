/**
 * 探测浏览器是否支持 WebGL；异常时返回 false（不抛错）。
 */
export function isWebGLAvailable() {
  try {
    const canvas = document.createElement('canvas')
    return !!(canvas.getContext('webgl2') || canvas.getContext('webgl'))
  } catch {
    return false
  }
}

import { ref } from 'vue'

const webglLost = ref(false)

/** 标记 WebGL 上下文已丢失（触发响应式 2D 降级） */
export function markWebGLLost() {
  webglLost.value = true
}

/** 重置丢失标志（仅测试用） */
export function resetWebGLLost() {
  webglLost.value = false
}

/** 供组件 computed 响应式读取 */
export function useWebGLLost() {
  return webglLost
}
