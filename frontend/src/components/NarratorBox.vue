<template>
  <div class="narrator">
    <div class="n-head">
      <span class="n-avatar">桂桂</span>
      <span class="n-title">AI 讲解员</span>
      <button class="n-btn" :class="{ stop: playing || loading }" @click="toggle">
        {{ loading ? '准备中…' : playing ? '停止讲解' : '开始讲解' }}
      </button>
    </div>
    <p class="n-subtitle" :class="{ live: loading || playing }">
      {{ subtitle || '点一下，桂桂把这里的景·史·情讲给你听' }}
    </p>
    <!-- 水墨细墨线进度条：纯 CSS 驱动，随 live 状态显隐，不参与原有布局 -->
    <i class="ink-narrator-progress" aria-hidden="true"></i>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useAppStore } from '@/stores/app'
import { narrateStream } from '@/api/ai'
import { speakFull, stopSpeaking, enqueueTtsSentence, clearTtsQueue, ttsQueueActive } from '@/composables/useVoice'

const store = useAppStore()
const attractionId = computed(() => store.currentAttraction?.id)

const subtitle = ref('')
const playing = ref(false) // 有声播放中（真 TTS 队列或本地兜底）
const loading = ref(false) // 讲解词流式生成中
let controller = null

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
  narrateStream({ attractionId: attractionId.value }, (msg) => {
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
    } else if (msg.type === 'error') {
      subtitle.value += msg.message || '讲解服务暂时不可用'
    }
  }, ctrl.signal)
    .catch((err) => {
      if (err.name !== 'AbortError') subtitle.value = '讲解服务暂时不可用，请稍后再试'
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
</script>

<style scoped>
.narrator {
  margin-top: 18px;
  padding: 14px 16px;
  border-radius: 12px;
  border: 1px solid rgba(125, 211, 252, 0.3);
  background: linear-gradient(135deg, rgba(125, 211, 252, 0.08), rgba(125, 211, 252, 0.02));
}

.n-head {
  display: flex;
  align-items: center;
  gap: 10px;
}

.n-avatar {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: linear-gradient(135deg, var(--accent), #4f7dd9);
  color: #fff;
  font-size: 13px;
  flex: none;
}

.n-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text-main);
  flex: 1;
}

.n-btn {
  padding: 7px 18px;
  border-radius: 999px;
  border: 1px solid rgba(125, 211, 252, 0.5);
  background: rgba(125, 211, 252, 0.12);
  color: var(--accent);
  font-size: 13px;
  cursor: pointer;
  transition: all 0.2s;
}

.n-btn:hover:not(:disabled) {
  background: rgba(125, 211, 252, 0.22);
}

.n-btn.stop {
  border-color: rgba(230, 57, 70, 0.55);
  background: rgba(230, 57, 70, 0.14);
  color: #ff8a8f;
}

.n-btn:disabled {
  opacity: 0.55;
  cursor: wait;
}

.n-subtitle {
  margin-top: 10px;
  font-size: 14px;
  line-height: 2;
  color: rgba(232, 241, 248, 0.9);
  white-space: pre-line;
  min-height: 56px;
}

.n-subtitle.live {
  border-left: 2px solid var(--accent);
  padding-left: 10px;
}
</style>
