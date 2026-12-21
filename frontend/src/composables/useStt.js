import { stopSpeaking } from './useTts'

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
