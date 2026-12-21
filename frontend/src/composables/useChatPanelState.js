import { computed, reactive, ref } from 'vue'
import { useAppStore } from '@/stores/app'
import { sendChat } from '@/services/chat.service'
import { sendPlan } from '@/services/plan.service'
import { analyzeImage } from '@/services/vision.service'

/**
 * @typedef {{ name: string, status: string, summary: string }} ToolCall
 * @typedef {{ attractionId: string, title: string, period: string }} PlanItem
 * @typedef {{ attractionId: string, title: string }} ChatSource
 * @typedef {{ day: number, cityId: string, items: PlanItem[] }} PlanDay
 * @typedef {{ role: 'user' | 'assistant', text: string, image?: string, vision?: 'result' | 'degraded', sources?: ChatSource[], plan?: PlanDay[], tools?: ToolCall[] }} ChatMessage
 */

export function useChatPanelState() {
  const store = useAppStore()
  const messages = ref(/** @type {ChatMessage[]} */ ([]))
  const streaming = ref(false)
  const thinking = ref(false)
  const draft = ref('')
  const degraded = ref(false)
  let controller = null
  const quickQuestions = ['百色起义是谁领导的？', '漓江为什么甲天下？', '银滩的沙为什么是银色的？', '帮我规划3天红色主题行程']
  const placeholder = computed(() => store.currentAttraction ? `关于${store.currentAttraction.name}，想问点什么？` : '想了解广西的什么？')

  function ask(q) {
    if (streaming.value || !q.trim()) return
    degraded.value = false
    messages.value.push({ role: 'user', text: q.trim() })
    if (isPlanIntent(q)) plan(q.trim())
    else reply()
  }

  function isPlanIntent(text) {
    if (/规划|行程|路线|游线/.test(text)) return true
    return /(\d+)\s*天/.test(text) && /(红色|山水|海滨|海岛|美食|主题)/.test(text)
  }

  function parsePlanReq(text) {
    const days = Math.max(1, Math.min(7, parseInt(text.match(/(\d+)\s*天/)?.[1] || '2', 10)))
    /** @type {string[]} */
    const tags = []
    if (/红色|纪念馆|起义/.test(text)) tags.push('红色')
    if (/山水|漓江|喀斯特/.test(text)) tags.push('山水')
    if (/海滨|海边|沙滩|海岛/.test(text)) tags.push('海滨')
    if (/美食|小吃|吃/.test(text)) tags.push('美食')
    return { days, tags }
  }

  function run(stream, bubble) {
    stream
      .catch((err) => {
        if (err.name !== 'AbortError') bubble.text += (bubble.text ? '\n' : '') + '连接中断，请稍后再试'
      })
      .finally(() => {
        streaming.value = false
        thinking.value = false; controller = null
      })
  }

  function plan(text) {
    /** @type {ChatMessage} */
    // 响应式：SSE 可能分片到达；若在首个 delta 触发渲染后仍直接改原始对象，
    // 后续 plan/text 更新不会触发重渲染（CI E2E-PLAN-01 plan-card=0 偶发根因）
    const bubble = reactive({ role: 'assistant', text: '', plan: [] })
    messages.value.push(bubble)
    controller = new AbortController()
    streaming.value = true
    thinking.value = true
    const { days, tags } = parsePlanReq(text)
    run(sendPlan({ days, tags: tags.length ? tags : undefined }, (evt) => {
      if (evt.type === 'plan') { thinking.value = false; bubble.plan = evt.days }
      else if (evt.type === 'delta') { if (!bubble.text) thinking.value = false; bubble.text += evt.text }
      else if (evt.type === 'degraded') { degraded.value = true; bubble.text += (bubble.text ? '\n' : '') + evt.message }
      else if (evt.type === 'done') thinking.value = false
      else if (evt.type === 'error') { thinking.value = false; bubble.text += (bubble.text ? '\n' : '') + evt.message }
    }, controller.signal), bubble)
  }

  function reply() {
    /** @type {ChatMessage} */
    // 同上：回包可能分片到达，sources/text/tools 后续更新必须走响应式代理
    const bubble = reactive({ role: 'assistant', text: '', sources: [], tools: [] })
    messages.value.push(bubble)
    controller = new AbortController()
    streaming.value = true
    thinking.value = true
    const question = messages.value[messages.value.length - 2]?.text ?? ''
    run(sendChat({ question, attractionId: store.currentAttraction?.id }, (evt) => {
      if (evt.type === 'sources') bubble.sources = evt.items
      else if (evt.type === 'tool_call') { thinking.value = false; bubble.tools?.push({ name: evt.name, status: evt.status, summary: evt.summary }) }
      else if (evt.type === 'delta') { if (!bubble.text) thinking.value = false; bubble.text += evt.text }
      else if (evt.type === 'degraded') { degraded.value = true; bubble.text += (bubble.text ? '\n' : '') + evt.message }
      else if (evt.type === 'done') thinking.value = false
      else if (evt.type === 'error') { thinking.value = false; bubble.text += (bubble.text ? '\n' : '') + evt.message }
    }, controller.signal), bubble)
  }

  async function onPickImage(file) {
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = reject
      reader.readAsDataURL(file)
    })
    messages.value.push({ role: 'user', text: '帮我看看这张照片', image: dataUrl })
    thinking.value = true
    try {
      const result = await analyzeImage({ image: dataUrl, hint: store.currentAttraction?.name })
      if ('degraded' in result && result.degraded === true) {
        messages.value.push({ role: 'assistant', text: result.message, vision: 'degraded' })
      } else {
        messages.value.push({ role: 'assistant', text: result.summary, vision: 'result' })
      }
    } catch {
      messages.value.push({ role: 'assistant', text: '识景服务暂时不可用，请稍后重试；你仍可查看景点图文介绍或直接向 AI 提问。', vision: 'degraded' })
    } finally {
      thinking.value = false
    }
  }

  function close() {
    controller?.abort()
    controller = null
  }

  return { messages, streaming, thinking, quickQuestions, placeholder, draft, degraded, ask, onPickImage, close }
}
