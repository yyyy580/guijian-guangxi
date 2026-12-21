<template>
  <footer class="p-foot">
    <button class="p-cam" title="拍照识景" @click="fileEl?.click()">📷</button>
    <input ref="fileEl" type="file" accept="image/*" hidden @change="onFile" />
    <button
      v-if="flags.sttInput"
      class="p-mic"
      :data-testid="sttOk ? 'mic-button' : 'mic-disabled'"
      :class="{ listening: micState === 'listening' }"
      :disabled="!sttOk"
      :title="micTitle"
      @click="toggleMic"
    >
      {{ micState === 'listening' ? '⏺' : '🎙️' }}
    </button>
    <input
      v-model="draft"
      class="p-input"
      data-testid="chat-input"
      :placeholder="currentPlaceholder"
      @keydown.enter="submit"
    />
    <button class="p-send" data-testid="chat-send" :disabled="streaming || !draft.trim()" @click="submit">
      {{ streaming ? '…' : '发送' }}
    </button>
  </footer>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import flags from '@/config/feature.flags'
import { startListening, sttSupported } from '@/composables/useVoice'

const props = defineProps<{ placeholder: string; streaming: boolean }>()
const emit = defineEmits<{
  ask: [text: string]
  notice: [text: string]
  image: [file: File]
}>()

const draft = defineModel<string>('draft', { default: '' })
const micState = ref<'idle' | 'listening'>('idle')
const fileEl = ref<HTMLInputElement | null>(null)
const sttOk = computed(() => flags.sttInput && sttSupported())
const currentPlaceholder = computed(() => micState.value === 'listening' ? '正在聆听，请说话…' : props.placeholder)
const micTitle = computed(() => sttOk.value
  ? (micState.value === 'listening' ? '停止录音' : '语音提问')
  : '当前浏览器不支持语音输入，请使用键盘输入。')
let sttCtl: { stop: () => void } | null = null

function submit(): void {
  const q = draft.value.trim()
  if (!q || props.streaming) return
  draft.value = ''
  emit('ask', q)
}

function toggleMic(): void {
  if (micState.value === 'listening') { sttCtl?.stop(); return }
  if (props.streaming) return
  sttCtl = startListening({
    onText: (t: string) => { draft.value = t },
    onDone: (finalText: string) => {
      micState.value = 'idle'
      sttCtl = null
      const q = (finalText || draft.value).trim()
      draft.value = ''
      if (q) emit('ask', q)
    },
    onError: (code: string) => {
      const tips: Record<string, string> = {
        'not-allowed': '麦克风权限被拒绝，请使用文字输入',
        'no-speech': '没有听清，请再试一次或使用文字输入',
        network: '语音识别服务不可用，请使用文字输入',
        unsupported: '当前浏览器不支持语音输入，请使用键盘输入。',
      }
      emit('notice', tips[code] ?? '语音识别失败，请使用文字输入')
    },
  })
  if (sttCtl) micState.value = 'listening'
}

function onFile(e: Event): void {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (file) emit('image', file)
}

onBeforeUnmount(() => sttCtl?.stop())
</script>

<style scoped>
.p-foot{display:flex;gap:8px;padding:12px;border-top:1px solid rgba(125,211,252,.15)}
.p-cam{flex:none;width:40px;border-radius:10px;border:1px solid rgba(125,211,252,.3);background:rgba(125,211,252,.06);cursor:pointer;font-size:16px}
.p-cam:hover{border-color:var(--accent)}
.p-mic{flex:none;width:40px;border-radius:10px;border:1px solid rgba(125,211,252,.3);background:rgba(125,211,252,.06);cursor:pointer;font-size:16px}
.p-mic:hover:not(:disabled){border-color:var(--accent)}
.p-mic:disabled{opacity:.35;cursor:not-allowed}
.p-mic.listening{border-color:rgba(230,57,70,.8);background:rgba(230,57,70,.12);animation:micPulse 1.2s ease-in-out infinite}
@keyframes micPulse{0%,100%{box-shadow:0 0 0 0 rgba(230,57,70,.35)}50%{box-shadow:0 0 0 6px rgba(230,57,70,.12)}}
.p-input{flex:1;padding:10px 12px;border-radius:10px;border:1px solid rgba(125,211,252,.25);background:rgba(7,19,31,.6);color:var(--text-main);font-size:13.5px;outline:none}
.p-input:focus{border-color:var(--accent)}
.p-send{flex:none;padding:0 18px;border-radius:10px;border:none;background:linear-gradient(135deg,var(--accent),#4f7dd9);color:#fff;font-size:13.5px;cursor:pointer}
.p-send:disabled{opacity:.45;cursor:not-allowed}
/* ---------- inkTheme 水墨风覆盖（原 ink.css §8.1，6g-5c 迁入 scoped） ---------- */
html.ink-theme .p-foot{border-top:1px solid var(--ink-line)}
html.ink-theme .p-cam,html.ink-theme .p-mic{background:rgba(255,255,255,.55)}
html.ink-theme .p-input{border:1px solid var(--ink-line);border-radius:4px 8px 5px 7px;background:rgba(255,255,255,.65);color:var(--ink-text)}
html.ink-theme .p-input:focus{border-color:var(--ink-blue)}
html.ink-theme .p-send{background:rgba(255,255,255,.55);color:var(--ink-text)}
html.ink-theme .p-send:hover:not(:disabled){border-color:var(--ink-blue);color:var(--ink-text);background-color:rgba(255,255,255,.7);background-image:radial-gradient(120% 120% at 20% 20%,color-mix(in srgb,var(--ink-bamboo) 22%,transparent),transparent 65%),radial-gradient(120% 120% at 80% 80%,color-mix(in srgb,var(--ink-blue) 18%,transparent),transparent 68%)}
html.ink-theme .p-foot .p-mic.listening{background:var(--ink-accent);border-color:var(--ink-accent);color:#fffaf0;animation:none}
</style>
