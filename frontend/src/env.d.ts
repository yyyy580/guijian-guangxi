/// <reference types="vite/client" />

export {}

declare global {
  interface Window {
    /** 开发/测试辅助：HomeView 在 import.meta.env.DEV 时挂载的 Pinia store，供无头 E2E 操纵视图状态 */
    __store?: unknown
  }
}
