<template>
  <div class="chat-root">
    <button v-if="!open" class="fab ink-title" @click="open = true">
      <span class="fab-icon">💬</span>问一问<span class="ink-seal" aria-hidden="true">桂</span>
    </button>

    <transition name="pop">
      <!-- 注意：transition 包裹层会隔断 v-if/v-else 链，这里必须独立 v-if -->
      <section v-if="open" class="panel ink-panel">
        <!-- 竖排辅助装饰：暗宣纸水墨风，不参与交互 -->
        <span class="ink-chat-side" aria-hidden="true">桂见问答</span>
        <header class="p-head">
          <span class="p-avatar">桂桂</span>
          <div class="p-title">
            <strong class="ink-title">知识问答<span class="ink-seal" aria-hidden="true">桂</span></strong>
            <small>基于四城九景内容库实时检索</small>
          </div>
          <button class="p-close" @click="close">×</button>
        </header>

        <div ref="listEl" class="p-body">
          <div v-if="!messages.length" class="p-empty">
            <p>我是讲解员桂桂，关于广西四城九景，尽管问我~</p>
            <div class="p-tips">
              <button v-for="q in quickQuestions" :key="q" @click="ask(q)">{{ q }}</button>
            </div>
          </div>

          <template v-for="(m, i) in messages" :key="i">
            <div class="msg" :class="m.role">
              <img v-if="m.image" :src="m.image" class="msg-img" alt="识景照片" />
              <div v-if="m.tools?.length" class="msg-tools">
                <span v-for="(t, ti) in m.tools" :key="ti" class="tool-chip">
                  <span class="tool-emoji">🔧</span> {{ toolLabel(t.name) }}<span v-if="t.args">（{{ toolArgs(t) }}）</span>…
                  <span class="ink-tool-dots" aria-hidden="true"><i></i><i></i><i></i></span>
                </span>
              </div>
              <div v-if="m.plan" class="plan-card">
                <i class="ink-paper-texture" aria-hidden="true"></i>
                <div class="plan-head">🗺️ {{ m.plan.days }} 天主题行程</div>
                <div v-for="d in m.plan.itinerary" :key="d.day" class="plan-day">
                  <div class="pd-title">Day {{ d.day }} · {{ d.city }}</div>
                  <div class="pd-spots">
                    <span v-for="a in d.attractions" :key="a.id" class="pd-spot">{{ a.name }}</span>
                  </div>
                  <div class="pd-meta">🍜 {{ d.food }}</div>
                  <div class="pd-meta pd-reason">{{ d.reason }}</div>
                </div>
              </div>
              <p v-if="m.text">{{ m.text }}</p>
              <div v-if="m.sources?.length" class="msg-src">
                <span v-for="s in m.sources" :key="s.name + s.section">{{ s.name }}·{{ s.section }}</span>
              </div>
            </div>
          </template>

          <div v-if="thinking" class="msg assistant">
            <p class="thinking">
              <span class="t-dots"><i></i><i></i><i></i></span>桂桂思考中…
            </p>
          </div>
        </div>

        <footer class="p-foot">
          <button class="p-cam" title="拍照识景" @click="fileEl?.click()">📷</button>
          <input ref="fileEl" type="file" accept="image/*" hidden @change="onPickImage" />
          <button
            v-if="flags.sttInput"
            class="p-mic"
            :class="{ listening: micState === 'listening' }"
            :disabled="!sttOk"
            :title="sttOk ? (micState === 'listening' ? '停止录音' : '语音提问') : '当前浏览器不支持语音识别，请使用文字输入'"
            @click="toggleMic"
          >
            {{ micState === 'listening' ? '⏺' : '🎙️' }}
          </button>
          <input
            v-model="draft"
            class="p-input"
            :placeholder="placeholder"
            @keydown.enter="send"
          />
          <button class="p-send" :disabled="streaming || !draft.trim()" @click="send">
            {{ streaming ? '…' : '发送' }}
          </button>
        </footer>
      </section>
    </transition>
  </div>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import { useAppStore } from '@/stores/app'
import flags from '@/config/feature.flags'
import { chatStream, planStream, seeImage, ensureSession } from '@/api/ai'
import { startListening, sttSupported } from '@/composables/useVoice'

const store = useAppStore()

const open = ref(false)
const draft = ref('')
const messages = ref([]) // {role:'user'|'assistant', text, image?, sources?, plan?, tools?}
const streaming = ref(false)
const thinking = ref(false)
const listEl = ref(null)
const fileEl = ref(null)
let controller = null
let sessionId = ''

// 语音输入（sttInput 开关 + 浏览器能力检测，不支持时按钮置灰优雅降级）
const micState = ref('idle') // idle | listening
const sttOk = computed(() => flags.sttInput && sttSupported())
let sttCtl = null

const quickQuestions = [
  '百色起义是谁领导的？',
  '漓江为什么甲天下？',
  '银滩的沙为什么是银色的？',
  '帮我规划3天红色主题行程',
]

const placeholder = computed(() => {
  if (micState.value === 'listening') return '正在聆听，请说话…'
  return store.currentAttraction ? `关于${store.currentAttraction.name}，想问点什么？` : '想了解广西的什么？'
})

watch(messages, scrollToBottom, { deep: true })
watch(thinking, scrollToBottom)

function scrollToBottom() {
  nextTick(() => {
    if (listEl.value) listEl.value.scrollTop = listEl.value.scrollHeight
  })
}

async function ask(q) {
  if (streaming.value || !q.trim()) return
  draft.value = ''
  messages.value.push({ role: 'user', text: q.trim() })
  sessionId = await ensureSession()
  if (isPlanIntent(q)) {
    plan(q.trim())
  } else {
    reply()
  }
}

function send() {
  ask(draft.value)
}

/**
 * 语音提问：点击开始录音，识别文字实时填入输入框；断句得到最终文本后自动发送。
 * 识别失败/不支持/权限拒绝时给出提示消息，不影响文字输入主流程。
 * 启动识别会触发 useVoice 的 TTS 互斥（停止讲解音频，避免回声）。
 */
function toggleMic() {
  if (micState.value === 'listening') {
    sttCtl?.stop()
    return
  }
  if (streaming.value) return
  sttCtl = startListening({
    onText: (t) => {
      draft.value = t // 识别文字实时回显输入框
    },
    onDone: (finalText) => {
      micState.value = 'idle'
      sttCtl = null
      const q = (finalText || draft.value || '').trim()
      draft.value = ''
      if (q) ask(q) // 确认后自动发送，形成"语音问 → SSE 答"闭环
    },
    onError: (code) => {
      const tips = {
        'not-allowed': '麦克风权限被拒绝，请使用文字输入',
        'no-speech': '没有听清，请再试一次或使用文字输入',
        network: '语音识别服务不可用，请使用文字输入',
        unsupported: '当前浏览器不支持语音识别，请使用文字输入',
      }
      messages.value.push({
        role: 'assistant',
        text: tips[code] || '语音识别失败，请使用文字输入',
      })
    },
  })
  if (sttCtl) micState.value = 'listening'
}

/** 轻量行程意图识别：
 * 显式提及规划/行程/路线，或「N 天 + 主题标签」（如"3天红色主题"）→ 走路线规划 Agent。
 */
function isPlanIntent(text) {
  if (/规划|行程|路线|游线/.test(text)) return true
  const hasDays = /(\d+)\s*天/.test(text)
  const hasTheme = /(红色|山水|海滨|海岛|美食|主题)/.test(text)
  return hasDays && hasTheme
}

/** 从自然语言里抽取天数与主题标签（识别不到走默认） */
function parsePlanReq(text) {
  const days = Math.max(1, Math.min(7, parseInt(text.match(/(\d+)\s*天/)?.[1] || '2', 10)))
  const tags = []
  if (/红色|纪念馆|起义/.test(text)) tags.push('红色')
  if (/山水|漓江|喀斯特/.test(text)) tags.push('山水')
  if (/海滨|海边|沙滩|海岛/.test(text)) tags.push('海滨')
  if (/美食|小吃|吃/.test(text)) tags.push('美食')
  // 显式城市优先；未写城市时按主题推断主城，交给后端城市白名单锁定
  const explicit = text.match(/(百色|南宁|桂林|北海)(?:市)?/)
  let city = explicit ? explicit[1] : ''
  if (!city) {
    if (tags.includes('红色')) city = '百色'
    else if (tags.includes('海滨')) city = '北海'
    else if (tags.includes('山水')) city = '桂林'
  }
  return { city, days, tags }
}

/** 路线规划：plan 事件渲染行程卡片，推荐语继续流式追加 */
function plan(text) {
  const bubble = { role: 'assistant', text: '', plan: null }
  messages.value.push(bubble)
  streaming.value = true
  thinking.value = true
  controller = new AbortController()
  const { city, days, tags } = parsePlanReq(text)
  planStream(
    { city, days, tags, sessionId },
    (msg) => {
      if (msg.type === 'plan') {
        thinking.value = false
        bubble.plan = msg.plan
      } else if (msg.type === 'delta') {
        if (!bubble.text) thinking.value = false
        bubble.text += msg.text
      } else if (msg.type === 'error') {
        thinking.value = false
        bubble.text += (bubble.text ? '\n' : '') + (msg.message || '服务异常')
      }
    },
    controller.signal,
  )
    .catch((err) => {
      if (err.name !== 'AbortError') bubble.text += (bubble.text ? '\n' : '') + '连接中断，请稍后再试'
    })
    .finally(() => {
      streaming.value = false
      thinking.value = false
      controller = null
    })
}

/** 流式生成回答：sources 事件挂参考来源，tool_call 挂工具状态，delta 逐字追加；首字到达前显示思考呼吸 */
function reply() {
  const bubble = { role: 'assistant', text: '', sources: [], tools: [] }
  messages.value.push(bubble)
  streaming.value = true
  thinking.value = true
  controller = new AbortController()
  chatStream(
    { question: messages.value[messages.value.length - 2].text, attractionId: store.currentAttraction?.id, sessionId },
    (msg) => {
      if (msg.type === 'sources') bubble.sources = msg.items
      else if (msg.type === 'tool_call') {
        thinking.value = false
        bubble.tools.push({ name: msg.name, args: msg.args })
      } else if (msg.type === 'delta') {
        if (!bubble.text) thinking.value = false
        bubble.text += msg.text
      } else if (msg.type === 'error') {
        thinking.value = false
        bubble.text += (bubble.text ? '\n' : '') + (msg.message || '服务异常')
      }
    },
    controller.signal,
  )
    .catch((err) => {
      if (err.name !== 'AbortError') bubble.text += (bubble.text ? '\n' : '') + '连接中断，请稍后再试'
    })
    .finally(() => {
      streaming.value = false
      thinking.value = false
      controller = null
    })
}

/** 工具名 → 用户可读的中文状态文案 */
function toolLabel(name) {
  return ({
    getWeather: '正在查询天气',
    getAttractionDetail: '正在查阅景点资料',
    planRoute: '正在规划路线',
    getFoods: '正在查询美食',
  })[name] || `正在调用 ${name}`
}

/** 工具参数摘要（天气：城市+日期；其余截断 JSON） */
function toolArgs(t) {
  try {
    const a = typeof t.args === 'string' ? JSON.parse(t.args) : t.args
    if (t.name === 'getWeather') return `${a.city || ''} ${a.date || ''}`.trim()
    if (t.name === 'getFoods') return a.city || ''
    if (t.name === 'planRoute') return `${a.city || ''} ${a.days ? a.days + '天' : ''}`.trim()
    return a.attractionId || ''
  } catch {
    return ''
  }
}

/** 多模态识景：照片 → 一次性描述（非流式） */
async function onPickImage(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result)
    reader.onerror = reject
    reader.readAsDataURL(file)
  })
  messages.value.push({ role: 'user', text: '帮我看看这张照片', image: dataUrl })
  thinking.value = true
  try {
    const r = await seeImage({ image: dataUrl, hint: store.currentAttraction?.name })
    messages.value.push({ role: 'assistant', text: r.text || r.error || '识景服务没有返回内容' })
  } catch {
    messages.value.push({ role: 'assistant', text: '识景服务暂时不可用，请稍后再试' })
  } finally {
    thinking.value = false
  }
}

function close() {
  controller?.abort()
  controller = null
  streaming.value = false
  sttCtl?.stop() // 关面板同时停止录音，避免后台持续拾音
  sttCtl = null
  micState.value = 'idle'
  open.value = false
}
</script>

<style scoped>
.chat-root {
  position: fixed;
  right: 22px;
  bottom: 22px;
  z-index: 130;
  display: flex;
  flex-direction: column;
  align-items: flex-end;
}

/* 悬浮按钮 */
.fab {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 22px;
  border: 1px solid rgba(125, 211, 252, 0.45);
  border-radius: 999px;
  background: linear-gradient(135deg, rgba(13, 34, 56, 0.92), rgba(20, 48, 78, 0.92));
  color: var(--accent);
  font-size: 15px;
  letter-spacing: 2px;
  cursor: pointer;
  box-shadow: 0 8px 30px rgba(0, 0, 0, 0.45);
  backdrop-filter: blur(8px);
  transition: all 0.2s;
}

.fab:hover {
  transform: translateY(-2px);
  border-color: var(--accent);
}

.fab-icon {
  font-size: 17px;
}

/* 面板 */
.panel {
  width: min(380px, calc(100vw - 44px));
  height: min(600px, calc(100vh - 44px));
  display: flex;
  flex-direction: column;
  border-radius: 16px;
  border: 1px solid rgba(125, 211, 252, 0.3);
  background: linear-gradient(160deg, rgba(9, 22, 38, 0.97), rgba(13, 32, 54, 0.97));
  box-shadow: 0 24px 80px rgba(0, 0, 0, 0.6);
  backdrop-filter: blur(10px);
  overflow: hidden;
}

.p-head {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 14px 16px;
  border-bottom: 1px solid rgba(125, 211, 252, 0.15);
}

.p-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--accent), #4f7dd9);
  color: #fff;
  font-size: 14px;
  flex: none;
}

.p-title {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.p-title strong {
  font-size: 15px;
  color: var(--text-main);
}

.p-title small {
  font-size: 11px;
  color: var(--text-dim);
}

.p-close {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.25);
  background: transparent;
  color: #fff;
  font-size: 16px;
  cursor: pointer;
}

.p-close:hover {
  background: rgba(230, 57, 70, 0.8);
  border-color: transparent;
}

/* 消息区 */
.p-body {
  flex: 1;
  overflow-y: auto;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.p-empty {
  margin-top: 26px;
  text-align: center;
  color: var(--text-dim);
  font-size: 13px;
  line-height: 1.8;
}

.p-tips {
  margin-top: 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.p-tips button {
  padding: 9px 12px;
  border-radius: 10px;
  border: 1px dashed rgba(125, 211, 252, 0.35);
  background: rgba(125, 211, 252, 0.05);
  color: rgba(232, 241, 248, 0.85);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s;
}

.p-tips button:hover {
  border-style: solid;
  border-color: var(--accent);
  color: var(--accent);
}

.msg {
  max-width: 88%;
  padding: 10px 13px;
  border-radius: 12px;
  font-size: 13.5px;
  line-height: 1.9;
  white-space: pre-line;
}

.msg.user {
  align-self: flex-end;
  background: linear-gradient(135deg, rgba(79, 125, 217, 0.35), rgba(79, 125, 217, 0.22));
  border: 1px solid rgba(79, 125, 217, 0.4);
  color: var(--text-main);
}

.msg.assistant {
  align-self: flex-start;
  background: rgba(125, 211, 252, 0.07);
  border: 1px solid rgba(125, 211, 252, 0.22);
  color: rgba(232, 241, 248, 0.92);
}

.thinking {
  display: flex;
  align-items: center;
  gap: 8px;
  color: var(--text-dim);
}

/* 三点呼吸：错峰起伏，比生硬闪烁更柔和 */
.t-dots {
  display: inline-flex;
  gap: 4px;
}

.t-dots i {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--accent);
  animation: breathe 1.4s ease-in-out infinite;
}

.t-dots i:nth-child(2) {
  animation-delay: 0.2s;
}

.t-dots i:nth-child(3) {
  animation-delay: 0.4s;
}

@keyframes breathe {
  0%,
  100% {
    opacity: 0.25;
    transform: scale(0.8);
  }
  50% {
    opacity: 1;
    transform: scale(1.15);
  }
}

.msg-img {
  width: 100%;
  max-width: 220px;
  border-radius: 8px;
  margin-bottom: 6px;
  display: block;
}

.msg-src {
  margin-top: 8px;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.msg-src span {
  font-size: 11px;
  padding: 2px 9px;
  border-radius: 999px;
  border: 1px solid rgba(125, 211, 252, 0.35);
  color: var(--accent);
}

/* 工具调用状态 */
.msg-tools {
  display: flex;
  flex-direction: column;
  gap: 5px;
  margin-bottom: 7px;
}

.tool-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11.5px;
  padding: 3px 11px;
  border-radius: 999px;
  border: 1px dashed rgba(125, 211, 252, 0.45);
  background: rgba(125, 211, 252, 0.06);
  color: var(--accent);
  animation: toolPulse 1.2s ease-in-out infinite;
}

@keyframes toolPulse {

  0%,
  100% {
    opacity: 0.65;
  }

  50% {
    opacity: 1;
  }
}

/* 行程卡片 */
.plan-card {
  margin-bottom: 8px;
  border-radius: 12px;
  border: 1px solid rgba(125, 211, 252, 0.3);
  background: rgba(7, 19, 31, 0.55);
  overflow: hidden;
}

.plan-head {
  padding: 8px 12px;
  font-size: 13px;
  font-weight: 600;
  color: var(--accent);
  background: rgba(125, 211, 252, 0.08);
  border-bottom: 1px solid rgba(125, 211, 252, 0.18);
}

.plan-day {
  padding: 9px 12px;
  border-bottom: 1px dashed rgba(125, 211, 252, 0.14);
}

.plan-day:last-child {
  border-bottom: none;
}

.pd-title {
  font-size: 12.5px;
  font-weight: 600;
  color: rgba(232, 241, 248, 0.95);
  margin-bottom: 6px;
}

.pd-spots {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 6px;
}

.pd-spot {
  font-size: 11.5px;
  padding: 2px 10px;
  border-radius: 999px;
  background: rgba(79, 125, 217, 0.22);
  border: 1px solid rgba(79, 125, 217, 0.45);
  color: rgba(232, 241, 248, 0.92);
}

.pd-meta {
  font-size: 11.5px;
  color: var(--text-dim);
  line-height: 1.7;
}

.pd-reason {
  color: rgba(232, 241, 248, 0.55);
}

/* 输入区 */
.p-foot {
  display: flex;
  gap: 8px;
  padding: 12px;
  border-top: 1px solid rgba(125, 211, 252, 0.15);
}

.p-cam {
  flex: none;
  width: 40px;
  border-radius: 10px;
  border: 1px solid rgba(125, 211, 252, 0.3);
  background: rgba(125, 211, 252, 0.06);
  cursor: pointer;
  font-size: 16px;
}

.p-cam:hover {
  border-color: var(--accent);
}

/* 语音提问按钮：录音中红点脉动 */
.p-mic {
  flex: none;
  width: 40px;
  border-radius: 10px;
  border: 1px solid rgba(125, 211, 252, 0.3);
  background: rgba(125, 211, 252, 0.06);
  cursor: pointer;
  font-size: 16px;
}

.p-mic:hover:not(:disabled) {
  border-color: var(--accent);
}

.p-mic:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.p-mic.listening {
  border-color: rgba(230, 57, 70, 0.8);
  background: rgba(230, 57, 70, 0.12);
  animation: micPulse 1.2s ease-in-out infinite;
}

@keyframes micPulse {

  0%,
  100% {
    box-shadow: 0 0 0 0 rgba(230, 57, 70, 0.35);
  }

  50% {
    box-shadow: 0 0 0 6px rgba(230, 57, 70, 0.12);
  }
}

.p-input {
  flex: 1;
  padding: 10px 12px;
  border-radius: 10px;
  border: 1px solid rgba(125, 211, 252, 0.25);
  background: rgba(7, 19, 31, 0.6);
  color: var(--text-main);
  font-size: 13.5px;
  outline: none;
}

.p-input:focus {
  border-color: var(--accent);
}

.p-send {
  flex: none;
  padding: 0 18px;
  border-radius: 10px;
  border: none;
  background: linear-gradient(135deg, var(--accent), #4f7dd9);
  color: #fff;
  font-size: 13.5px;
  cursor: pointer;
}

.p-send:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

/* 弹出动效 */
.pop-enter-active,
.pop-leave-active {
  transition: all 0.28s cubic-bezier(0.22, 0.61, 0.36, 1);
}

.pop-enter-from,
.pop-leave-to {
  opacity: 0;
  transform: translateY(16px) scale(0.97);
}
</style>
