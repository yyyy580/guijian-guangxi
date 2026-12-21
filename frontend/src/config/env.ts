/**
 * 阶段 9：前端环境变量唯一读取点（VITE_* 集中在此，组件 / service 禁止直接读 import.meta.env）。
 *
 * - VITE_API_BASE_URL：后端 API 基址，默认 http://localhost:8080
 * - VITE_DEMO_TOKEN：演示用 X-Demo-Token。非机密：构建时会进入前端 bundle，仅用于防止误调用；
 *   生产部署需替换为后端会话鉴权。根目录 .env 的 DEMO_TOKEN 会由 scripts/dev.* 自动注入到此变量。
 */
interface RawEnv {
  readonly VITE_API_BASE_URL?: string
  readonly VITE_DEMO_TOKEN?: string
}

const DEFAULT_API_BASE_URL = 'http://localhost:8080'

const raw = import.meta.env as unknown as RawEnv

function resolveBaseUrl(value: string | undefined): string {
  const trimmed = (value ?? '').trim()
  if (trimmed === '') return DEFAULT_API_BASE_URL
  return trimmed.replace(/\/+$/, '')
}

export const apiBaseUrl: string = resolveBaseUrl(raw.VITE_API_BASE_URL)

export const demoToken: string = (raw.VITE_DEMO_TOKEN ?? '').trim()

/** 开发态判断（供 dev-only 调试入口使用；生产构建由 Vite 静态替换为 false） */
export const isDev: boolean = import.meta.env.DEV

/** 把 API 路径（如 /api/chat）拼成完整 URL */
export function apiUrl(path: string): string {
  return `${apiBaseUrl}${path.startsWith('/') ? path : `/${path}`}`
}
