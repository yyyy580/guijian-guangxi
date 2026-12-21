import { reactive } from 'vue'
import { synthesizeSpeech } from '@/services/tts.service'
/** 智能挑选最优中文音色：在线自然音色 > 本地音色 > 浏览器默认。 */
let bestVoice = null
export function pickBestVoice() {
  if (bestVoice) return bestVoice
  if (!('speechSynthesis' in window)) return null
  const voices = speechSynthesis.getVoices() || []
  const zh = voices.filter((v) => /^(zh|cmn)/i.test(v.lang))
  if (!zh.length) return null
  const score = (v) =>
    (/natural/i.test(v.name) ? 100 : 0) +
    (/online/i.test(v.name) ? 40 : 0) +
    (/(xiaoxiao|xiaoyi|yunxi|yunyang|yunjian)/i.test(v.name) ? 30 : 0) +
    (/(huihui|yaoyao|kangkang)/i.test(v.name) ? 10 : 0)
  bestVoice = zh.sort((a, b) => score(b) - score(a))[0]
  return bestVoice
}
// 音色列表异步加载：就绪后重置缓存
if ('speechSynthesis' in window) {
  speechSynthesis.onvoiceschanged = () => { bestVoice = null }
}
/** 停止所有本地朗读 */
export function stopSpeaking() {
  if (!('speechSynthesis' in window)) return
  try { speechSynthesis.cancel() } catch { /* 忽略 */ }
}
// ---------- 讲解员语音队列（边说边播）----------
const ttsQueue = []
let ttsPumping = false
let ttsCurrent = null
let ttsGeneration = 0
let onFirstPlayCb = null
let onAllPlayedCb = null
let firstSoundFired = false
// 服务端 TTS 熔断：降级/异常后后续句子直接本地合成
let ttsRemoteState = 'unknown' // unknown | on | off
// 响应式：useNarratorState 的 ttsMode 依赖该日志长度，首轮回退发生时即时触发重渲染
const ttsFallbackEvents = reactive([])
const TTS_BALANCE_RE = /余额不足|无可用资源包|1113/i
let ttsProbePromise = null

/**
 * 静默记录一次切换事件（控制台 + 内存日志，不弹窗、不打断播放）。
 * status 始终为数字；code 为契约错误码（如 TTS_UNAVAILABLE）。
 * @param {number} status
 * @param {string} detail
 * @param {string} [code]
 */
function recordTtsFallback(status, detail, code) {
  if (ttsRemoteState === 'off') return
  ttsRemoteState = 'off'
  const text = String(detail || '')
  const event = {
    at: new Date().toISOString(),
    status,
    code: code ?? null,
    reason: TTS_BALANCE_RE.test(text) ? 'balance' : status === 503 ? 'not-configured' : 'unavailable',
    detail: text.slice(0, 200),
    mode: 'local',
  }
  ttsFallbackEvents.push(event)
  try {
    console.info('[桂见广西][TTS] 服务端语音不可用，已自动切换本地语音', event)
    window.__gxVoiceFallbackLog = ttsFallbackEvents.slice()
  } catch {
    // 日志写入失败不影响语音主流程
  }
}

/**
 * 取一句服务端音频：成功返回 blob；降级/异常返回 null 并切本地。
 * unknown 时只允许一个探测请求；探测发起者拿自己的音频，其余句等探测结果后再各自请求。
 */
async function remoteBlobFor(item) {
  if (ttsRemoteState === 'off') return null
  if (ttsRemoteState === 'unknown') {
    if (ttsProbePromise === null) {
      ttsProbePromise = tryRemote(item)
      return ttsProbePromise
    }
    await ttsProbePromise
    if (ttsRemoteState === 'off') return null
  }
  return tryRemote(item)
}

async function tryRemote(item) {
  try {
    const result = await synthesizeSpeech({ text: item.text })
    if (result.kind === 'audio') {
      ttsRemoteState = 'on'
      return result.blob
    }
    recordTtsFallback(0, result.envelope.message, result.envelope.code)
    ttsRemoteState = 'off'
    return null
  } catch (e) {
    recordTtsFallback(e?.status ?? 0, e?.message ?? String(e), e?.code)
    ttsRemoteState = 'off'
    return null
  }
}
/** 语音队列是否繁忙 */
export function isTtsBusy() { return ttsPumping || ttsQueue.length > 0 }
/** 是否已有句子进入语音队列 */
export function ttsQueueActive() { return ttsQueue.length > 0 }
/** 调试/自检用：读取本次会话的 TTS 静默切换记录 */
export function getTtsFallbackEvents() { return ttsFallbackEvents.slice() }
/** 入队一句并立即预取音频 */
export function enqueueTtsSentence(text, opts = {}) {
  if (!text || !text.trim()) return
  if (opts.onPlay) onFirstPlayCb = opts.onPlay
  if (opts.onAllPlayed) onAllPlayedCb = opts.onAllPlayed
  const item = { text: text.trim(), blobPromise: null, failed: false }
  item.blobPromise = remoteBlobFor(item)
  ttsQueue.push(item)
  pumpTts(ttsGeneration)
}

/** 泵：串行取队头播放，保证不重叠 */
function pumpTts(gen) {
  if (ttsPumping) return
  const item = ttsQueue[0]
  if (!item) {
    ttsPumping = false
    return
  }
  ttsPumping = true
  playTtsItem(item, gen, () => {
    if (gen !== ttsGeneration) return
    ttsQueue.shift()
    ttsPumping = false
    if (!ttsQueue.length) onAllPlayedCb?.()
    pumpTts(gen)
  })
}

async function playTtsItem(item, gen, done) {
  let blob = null
  try {
    blob = await item.blobPromise
  } catch {
    blob = null
  }
  if (gen !== ttsGeneration) return done()
  if (item.failed || !blob) {
    fallbackLocal(item.text, done)
    return
  }
  let audio = null
  try {
    audio = new Audio(URL.createObjectURL(blob))
    ttsCurrent = audio
    audio.onended = () => {
      cleanupTtsAudio(audio)
      done()
    }
    audio.onerror = () => {
      cleanupTtsAudio(audio)
      fallbackLocal(item.text, done)
    }
    await audio.play()
    if (!firstSoundFired) {
      firstSoundFired = true
      onFirstPlayCb?.()
    }
  } catch {
    cleanupTtsAudio(audio)
    fallbackLocal(item.text, done)
  }
}

/** 单句本地合成兜底：不 cancel，读完继续泵 */
function fallbackLocal(text, done) {
  if (!('speechSynthesis' in window)) {
    done()
    return
  }
  try {
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = 'zh-CN'
    utter.rate = 1.05
    const v = pickBestVoice()
    if (v) utter.voice = v
    utter.onend = () => {
      if (!firstSoundFired) {
        firstSoundFired = true
        onFirstPlayCb?.()
      }
      done()
    }
    utter.onerror = () => done()
    speechSynthesis.speak(utter)
  } catch {
    done()
  }
}

function cleanupTtsAudio(audio) {
  if (!audio) return
  audio.onended = null
  audio.onerror = null
  audio.pause()
  if (audio.src) URL.revokeObjectURL(audio.src)
  if (ttsCurrent === audio) ttsCurrent = null
}

/** 清空队列并打断当前播放；代数自增使旧泵任务作废 */
export function clearTtsQueue() {
  ttsGeneration++
  ttsQueue.length = 0
  if (ttsCurrent) {
    cleanupTtsAudio(ttsCurrent)
    ttsCurrent = null
  }
  ttsPumping = false
  stopSpeaking()
  firstSoundFired = false
  onFirstPlayCb = null
  onAllPlayedCb = null
}
