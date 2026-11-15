import flags from '@/config/feature.flags'

const played = new Set()

/**
 * 智能挑选最优中文音色：Edge/Chrome 的"在线自然音色"（接近真人）
 * > Windows 本地音色（机械）> 浏览器默认。真后端 TTS 不可用时的免费最优兜底。
 */
let bestVoice = null
function pickBestVoice() {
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

// 音色列表异步加载：就绪后重置缓存，下次朗读自动选中自然音色
if ('speechSynthesis' in window) {
  speechSynthesis.onvoiceschanged = () => {
    bestVoice = null
  }
}

/**
 * 浏览器本地语音（speechSynthesis）：零成本、断网可用的 P1 方案。
 * P2 接入后端 TTS 适配器后，此处作为降级兜底保留。
 */
export function speak(text) {
  if (!flags.voiceWelcome || !('speechSynthesis' in window)) return
  try {
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = 'zh-CN'
    utter.rate = 1.05
    const v = pickBestVoice()
    if (v) utter.voice = v
    speechSynthesis.cancel()
    speechSynthesis.speak(utter)
  } catch {
    // 语音被浏览器自动播放策略拦截时静默失败，不影响主流程
  }
}

/**
 * 整段朗读（讲解员真 TTS 失败时的兜底）：先 cancel 再播，支持结束回调。
 * 页面已有用户点击（粘性激活），通常可正常出声。
 */
export function speakFull(text, onend) {
  if (!text || !('speechSynthesis' in window)) {
    onend?.()
    return
  }
  try {
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = 'zh-CN'
    utter.rate = 1.05
    const v = pickBestVoice()
    if (v) utter.voice = v
    if (onend) {
      utter.onend = onend
      utter.onerror = onend
    }
    speechSynthesis.cancel()
    speechSynthesis.speak(utter)
  } catch {
    onend?.()
  }
}

/** 停止所有本地朗读（讲解员停止/卡片关闭时调用） */
export function stopSpeaking() {
  if (!('speechSynthesis' in window)) return
  try {
    speechSynthesis.cancel()
  } catch {
    // 忽略
  }
}

/** 城市欢迎语彩蛋：每次会话每城只播一次 */
export function welcomeOnce(city) {
  if (!city || played.has(city.id)) return
  played.add(city.id)
  speak(city.welcome)
}

// ---------- 讲解员语音队列（边说边播）----------

const ttsQueue = [] // {text, blobPromise, failed}
let ttsPumping = false
let ttsCurrent = null
let ttsGeneration = 0 // 代数：clearTtsQueue 后旧代泵任务与播放全部作废
let onFirstPlayCb = null
let onAllPlayedCb = null
let firstSoundFired = false

// 服务端 TTS 熔断：余额不足/未配置时自动切本地语音，只探测一次，后续句子不再请求
let ttsRemoteState = 'unknown' // unknown | ok | off
let ttsProbe = null
let ttsProbeOwner = null
const ttsFallbackEvents = []
const TTS_BALANCE_RE = /余额不足|无可用资源包|1113/i

/** 静默记录一次切换事件（仅控制台 info + 内存日志，不弹窗、不打断播放） */
function recordTtsFallback(status, detail) {
  if (ttsRemoteState === 'off') return
  ttsRemoteState = 'off'
  const text = String(detail || '')
  const event = {
    at: new Date().toISOString(),
    status,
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

/** 读取服务端 TTS 结果：成功返回 blob；失败返回状态/详情供熔断判断 */
function fetchTtsRaw(text) {
  return fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  })
    .then(async (res) => {
      if (!res.ok) {
        const detail = await res.text().catch(() => '')
        return { ok: false, blob: null, status: res.status, detail }
      }
      return { ok: true, blob: await res.blob(), status: res.status, detail: '' }
    })
    .catch((e) => ({ ok: false, blob: null, status: 0, detail: String(e?.message || e) }))
}

/**
 * 取一句的服务端音频：首次未知状态只发一个探测请求；
 * 探测成功 → 后续正常请求；探测命中余额不足/未配置 → 全局切本地，后续句子零请求。
 */
function remoteBlobFor(item) {
  if (ttsRemoteState === 'off') {
    item.failed = true
    return Promise.resolve(null)
  }
  if (ttsRemoteState === 'ok') {
    return fetchTtsRaw(item.text).then((r) => {
      if (!r.ok) {
        item.failed = true
        if (TTS_BALANCE_RE.test(r.detail) || r.status === 402 || r.status === 503) {
          recordTtsFallback(r.status, r.detail)
        }
        return null
      }
      return r.blob
    })
  }
  // unknown：同一时刻只允许一个探测请求，避免整段讲解同时打爆 /api/tts
  if (!ttsProbe) {
    ttsProbeOwner = item
    ttsProbe = fetchTtsRaw(item.text).then((r) => {
      if (r.ok) {
        ttsRemoteState = 'ok'
      } else if (TTS_BALANCE_RE.test(r.detail) || r.status === 402 || r.status === 503) {
        recordTtsFallback(r.status, r.detail)
      } else {
        ttsProbe = null // 瞬时网络错误：允许后续句子重新探测
      }
      return r
    })
  }
  return ttsProbe.then((r) => {
    if (!r.ok) {
      item.failed = true
      return null
    }
    if (item === ttsProbeOwner) return r.blob
    return fetchTtsRaw(item.text).then((r2) => {
      if (!r2.ok) {
        item.failed = true
        if (TTS_BALANCE_RE.test(r2.detail) || r2.status === 402 || r2.status === 503) {
          recordTtsFallback(r2.status, r2.detail)
        }
        return null
      }
      return r2.blob
    })
  })
}

/** 语音队列是否繁忙（正在播放或有待播句子） */
export function isTtsBusy() {
  return ttsPumping || ttsQueue.length > 0
}

/** 是否已有句子进入语音队列（后端 sentence 事件可达性判断用） */
export function ttsQueueActive() {
  return ttsQueue.length > 0
}

/** 调试/自检用：读取本次会话的 TTS 静默切换记录 */
export function getTtsFallbackEvents() {
  return ttsFallbackEvents.slice()
}

/**
 * 入队一句并立即预取音频（入队即合成，轮到播放时通常已就绪，句间几乎零等待）。
 * 顺序播放由泵保证，绝不重叠；每句合成失败自动回退浏览器本地合成，永不哑火。
 * @param {Object} opts.onPlay     全局首次真正出声时回调一次（首声延迟指标用）
 * @param {Object} opts.onAllPlayed 队列全部播完时回调（讲解按钮状态复位用）
 */
export function enqueueTtsSentence(text, opts = {}) {
  if (!text || !text.trim()) return
  if (opts.onPlay) onFirstPlayCb = opts.onPlay
  if (opts.onAllPlayed) onAllPlayedCb = opts.onAllPlayed
  const item = { text: text.trim(), blobPromise: null, failed: false }
  // 统一走熔断器：余额不足时只探测一次，后续句子直接本地合成，零额外请求
  item.blobPromise = remoteBlobFor(item)
  ttsQueue.push(item)
  pumpTts(ttsGeneration)
}

/** 泵：串行取队头播放；播放完成/失败后再取下一句，保证不重叠 */
function pumpTts(gen) {
  if (ttsPumping) return
  const item = ttsQueue[0]
  if (!item) {
    ttsPumping = false
    return
  }
  ttsPumping = true
  playTtsItem(item, gen, () => {
    if (gen !== ttsGeneration) return // 已被清空打断，泵终止
    ttsQueue.shift()
    ttsPumping = false
    if (!ttsQueue.length) onAllPlayedCb?.() // 全部播完：通知调用方复位播放状态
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

/** 单句本地合成兜底：不 cancel（保队列顺序），读完继续泵 */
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

/**
 * 清空语音队列并打断当前播放（用户点停止 / 切换景点 / 开始新讲解时调用）。
 * 代数自增使旧泵任务全部作废，任何在途音频立即暂停——旧语音不会拖到新场景。
 */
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

// ---------- 语音输入（SpeechRecognition，Chrome/Edge）----------

/** 浏览器是否支持语音识别（Chrome/Edge 提供 webkit 前缀实现，Firefox/Safari 不支持） */
export function sttSupported() {
  return !!(window.SpeechRecognition || window.webkitSpeechRecognition)
}

/**
 * 开启一段语音识别：点击开始 → 实时回调中间结果（onText）→ 断句得到最终文本（onFinal）
 * → 会话结束（onDone，携带累计最终文本）。与 TTS 播放互斥：
 * 启动前停掉本地朗读，并广播 gx:stt-start 让讲解员暂停音频，避免麦克风拾到扬声器声音形成回声。
 *
 * @returns {{stop: Function}|null} 控制器（手动结束用）；不支持时走 onError('unsupported')
 */
export function startListening({ onText, onFinal, onError, onDone } = {}) {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition
  if (!SR) {
    onError?.('unsupported')
    onDone?.('')
    return null
  }
  // TTS 互斥：本地朗读立即停 + 广播事件（讲解员监听后停止音频播放）
  stopSpeaking()
  try {
    window.dispatchEvent(new CustomEvent('gx:stt-start'))
  } catch {
    // 事件广播失败不影响识别主流程
  }

  const rec = new SR()
  rec.lang = 'zh-CN'
  rec.interimResults = true // 实时中间结果，识别文字边说边显
  rec.continuous = false // 一次断句即结束，简化"说完自动发送"交互
  let finalText = ''
  let manuallyStopped = false

  rec.onresult = (e) => {
    let interim = ''
    for (let i = 0; i < e.results.length; i++) {
      const r = e.results[i]
      if (r.isFinal) finalText += r[0].transcript
      else interim += r[0].transcript
    }
    onText?.(finalText + interim)
  }
  rec.onerror = (e) => {
    // not-allowed=权限拒绝 / no-speech=没听清 / network=服务不可达 / audio-capture=无麦克风
    onError?.(e?.error || 'unknown')
  }
  rec.onend = () => {
    onDone?.(manuallyStopped ? '' : finalText)
  }

  try {
    rec.start()
  } catch {
    onError?.('start-failed')
    onDone?.('')
    return null
  }
  return {
    stop() {
      manuallyStopped = true
      try {
        rec.stop()
      } catch {
        // 忽略重复停止
      }
    },
  }
}
