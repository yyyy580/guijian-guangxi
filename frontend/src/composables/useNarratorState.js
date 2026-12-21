import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useAppStore } from '@/stores/app'
import { sendNarrate } from '@/services/narrate.service'
import { speakFull, stopSpeaking, enqueueTtsSentence, clearTtsQueue, ttsQueueActive, getTtsFallbackEvents } from '@/composables/useVoice'

export function useNarratorState() {
  const store = useAppStore()
  const attractionId = computed(() => store.currentAttraction?.id)

  const subtitle = ref('')
  const playing = ref(false) // 有声播放中（真 TTS 队列或本地兜底）
  const loading = ref(false) // 讲解词流式生成中
  let controller = null

  const speechSupported = 'speechSynthesis' in window
  const ttsMode = computed(() => {
    subtitle.value
    if (!speechSupported) return 'subtitle'
    return getTtsFallbackEvents().length > 0 ? 'local' : ''
  })

  function toggle() {
    playing.value || loading.value ? stop() : start()
  }

  // 与语音输入互斥：用户开始语音提问时（gx:stt-start），停止讲解音频播放，避免回声
  onMounted(() => window.addEventListener('gx:stt-start', stop))
  onUnmounted(() => window.removeEventListener('gx:stt-start', stop))

  function start() {
    if (!attractionId.value) return
    stop()
    subtitle.value = ''
    const ctrl = new AbortController()
    controller = ctrl
    loading.value = true
    // 首字延迟指标：请求发起 → 首句到达 → 首声播放（console 输出，答辩展示优化效果）
    const t0 = performance.now()
    let firstSentenceAt = 0
    let firstSoundDone = false
    const markFirstSound = () => {
      if (firstSoundDone) return
      firstSoundDone = true
      console.log(`[讲解员] 首声延迟 ${Math.round(performance.now() - t0)}ms（请求→实际出声）`)
    }
    // 讲解词流式上字幕（delta）；sentence 事件按句投喂 TTS 队列，边说边播、首句不等全文
    sendNarrate({ attractionId: attractionId.value }, (msg) => {
      if (ctrl.signal.aborted) return
      if (msg.type === 'delta') {
        subtitle.value += msg.text
      } else if (msg.type === 'sentence') {
        if (!firstSentenceAt) {
          firstSentenceAt = performance.now()
          console.log(`[讲解员] 首句延迟 ${Math.round(firstSentenceAt - t0)}ms（请求→首句生成完）`)
        }
        enqueueTtsSentence(msg.text, {
          onPlay: markFirstSound,
          onAllPlayed: () => { playing.value = false }, // 队列自然播完：按钮复位为"开始讲解"
        })
        playing.value = true // 队列开始出声
      } else if (msg.type === 'degraded') {
        console.info('[讲解员] 降级：', msg.code)
      } else if (msg.type === 'done') {
        loading.value = false
      } else if (msg.type === 'error') {
        subtitle.value += msg.message || '讲解服务暂时不可用'
      }
    }, ctrl.signal)
      .catch((err) => {
        if (!ctrl.signal.aborted && err.name !== 'AbortError') subtitle.value = '讲解服务暂时不可用，请稍后再试'
      })
      .finally(() => {
        if (ctrl.signal.aborted) return
        loading.value = false
        // 兜底：后端无 sentence 事件（旧响应/异常）时队列从未启动，整段本地合成，永不哑火
        if (!subtitle.value.trim()) return
        if (!ttsQueueActive()) speakFull(subtitle.value.trim(), () => { playing.value = false })
      })
  }

  /** 停止讲解：中止生成流 + 清空语音队列（在途音频立即暂停）+ 停本地兜底朗读 */
  function stop() {
    controller?.abort()
    controller = null
    clearTtsQueue()
    stopSpeaking()
    loading.value = false
    playing.value = false
  }

  onUnmounted(stop)

  /** 切换景点：旧讲解立即停止、语音队列立即清空，新景点从零开始 */
  watch(attractionId, () => stop())

  return { subtitle, playing, loading, ttsMode, toggle, stop }
}
