/**
 * AI 能力前端客户端：SSE 流式（fetch + ReadableStream 逐行解析）与识景。
 * 后端消息统一为 JSON：{type: sources|plan|delta|done|error, ...}
 */

/** 会话 id（localStorage 持久化，跨刷新续上下文） */
const SID_KEY = 'gx_session_id'
let cachedSid = localStorage.getItem(SID_KEY) || ''

/** 新建/复用会话：后端生成 sessionId，多轮问答与路线规划都靠它续上下文 */
export async function ensureSession() {
  if (cachedSid) return cachedSid
  try {
    const res = await fetch('/api/session', { method: 'POST' })
    if (res.ok) {
      const data = await res.json()
      cachedSid = data.sessionId || ''
      if (cachedSid) localStorage.setItem(SID_KEY, cachedSid)
    }
  } catch {
    // 会话服务不可用时降级为无历史单轮问答，不影响主流程
  }
  return cachedSid
}

/** 通用 SSE 流式 POST：EventSource 不支持 POST，故用 fetch 手动解析 data: 帧 */
export async function postStream(url, body, onMessage, signal) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  })
  if (!res.ok || !res.body) {
    throw new Error(`服务异常(${res.status})`)
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      const trimmed = line.trim()
      if (!trimmed.startsWith('data:')) continue
      const payload = trimmed.slice(5).trim()
      if (!payload) continue
      try {
        onMessage(JSON.parse(payload))
      } catch {
        // 坏帧丢弃，不中断流
      }
    }
  }
}

/** RAG 知识问答（多轮）：{question, attractionId?, sessionId?} */
export const chatStream = (payload, onMessage, signal) => postStream('/api/chat', payload, onMessage, signal)

/** 路线规划 Agent：{days, budget?, tags?} → plan 事件 + 流式推荐语 */
export const planStream = (payload, onMessage, signal) => postStream('/api/plan', payload, onMessage, signal)

/** AI 讲解词：{attractionId} */
export const narrateStream = (payload, onMessage, signal) => postStream('/api/narrate', payload, onMessage, signal)

/** 多模态识景：{image: dataURL, hint?} → {text} 或 {error} */
export async function seeImage(payload) {
  const res = await fetch('/api/vision', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  })
  if (!res.ok) return { error: `识景服务异常(${res.status})` }
  return res.json()
}
