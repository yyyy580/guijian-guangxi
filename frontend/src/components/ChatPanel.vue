<template>
  <div class="chat-root" data-testid="chat-panel">
    <button v-if="!open" class="fab ink-title" @click="open = true">
      <span class="fab-icon">💬</span>问一问<span class="ink-seal" aria-hidden="true">桂</span>
    </button>
    <transition name="pop">
      <section v-if="open" class="panel ink-panel">
        <span class="ink-chat-side" aria-hidden="true">桂见问答</span>
        <header class="p-head">
          <span class="p-avatar">桂桂</span>
          <div class="p-title">
            <strong class="ink-title">知识问答<span class="ink-seal" aria-hidden="true">桂</span></strong>
            <small>基于四城九景内容库实时检索</small>
          </div>
          <button class="p-close" @click="onClose">×</button>
        </header>
        <div v-if="degraded" class="degraded-banner" data-testid="degraded-banner">
          AI 服务暂时不可用，已切换至离线讲解模式。
        </div>
        <ChatMessageList :messages="messages" :thinking="thinking" :quick-questions="quickQuestions" @ask="ask" />
        <ChatInputBox v-model:draft="draft" :placeholder="placeholder" :streaming="streaming" @ask="ask" @notice="messages.push({ role: 'assistant', text: $event })" @image="onPickImage" />
      </section>
    </transition>
  </div>
</template>

<script setup lang="ts">
import { ref } from 'vue'
import { useChatPanelState } from '@/composables/useChatPanelState'
import ChatMessageList from '@/components/ChatMessageList.vue'
import ChatInputBox from '@/components/ChatInputBox.vue'

const open = ref(false)
const { messages, thinking, streaming, quickQuestions, placeholder, draft, degraded, ask, onPickImage, close } = useChatPanelState()

function onClose(): void {
  open.value = false
  close()
}
</script>

<style scoped>
.chat-root{position:fixed;right:22px;bottom:22px;z-index:130;display:flex;flex-direction:column;align-items:flex-end}
.fab{display:flex;align-items:center;gap:8px;padding:12px 22px;border:1px solid rgba(125,211,252,.45);border-radius:999px;background:linear-gradient(135deg,rgba(13,34,56,.92),rgba(20,48,78,.92));color:var(--accent);font-size:15px;letter-spacing:2px;cursor:pointer;box-shadow:0 8px 30px rgba(0,0,0,.45);backdrop-filter:blur(8px);transition:all .2s}
.fab:hover{transform:translateY(-2px);border-color:var(--accent)}
.fab-icon{font-size:17px}
.panel{width:min(380px,calc(100vw - 44px));height:min(600px,calc(100vh - 44px));display:flex;flex-direction:column;border-radius:16px;border:1px solid rgba(125,211,252,.3);background:linear-gradient(160deg,rgba(9,22,38,.97),rgba(13,32,54,.97));box-shadow:0 24px 80px rgba(0,0,0,.6);backdrop-filter:blur(10px);overflow:hidden}
.p-head{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid rgba(125,211,252,.15)}
.degraded-banner{padding:8px 14px;border-bottom:1px solid rgba(180,120,40,.35);background:rgba(215,150,50,.14);color:#b9802a;font-size:12.5px;letter-spacing:.5px}
.p-avatar{display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:50%;background:linear-gradient(135deg,var(--accent),#4f7dd9);color:#fff;font-size:14px;flex:none}
.p-title{flex:1;display:flex;flex-direction:column}
.p-title strong{font-size:15px;color:var(--text-main)}
.p-title small{font-size:11px;color:var(--text-dim)}
.p-close{width:30px;height:30px;border-radius:50%;border:1px solid rgba(255,255,255,.25);background:transparent;color:#fff;font-size:16px;cursor:pointer}
.p-close:hover{background:rgba(230,57,70,.8);border-color:transparent}
.pop-enter-active,.pop-leave-active{transition:all .28s cubic-bezier(.22,.61,.36,1)}
.pop-enter-from,.pop-leave-to{opacity:0;transform:translateY(16px) scale(.97)}
/* ---------- inkTheme 水墨风覆盖（原 ink.css §8.1，6g-5c 迁入 scoped） ---------- */
html.ink-theme .chat-root .panel{background:var(--ink-panel);border:1px solid var(--ink-line);border-radius:3px 12px 4px 10px / 10px 4px 12px 3px;backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
html.ink-theme .chat-root .p-head{border-bottom:1px solid var(--ink-line)}
html.ink-theme .chat-root .p-avatar{background:var(--ink-seal);color:#fffaf0;border-radius:2px}
html.ink-theme .chat-root .p-title strong{display:inline-flex;align-items:center;gap:8px}
html.ink-theme .chat-root .p-title small{color:var(--ink-text-2)}
html.ink-theme .chat-root .p-close{color:var(--ink-text)}
html.ink-theme .chat-root .fab{color:var(--ink-text);letter-spacing:.08em;border-radius:4px}
html.ink-theme .chat-root .ink-chat-side{position:absolute;top:72px;right:3px;z-index:0;writing-mode:vertical-rl;font-size:11px;letter-spacing:.3em;color:var(--ink-text-2);opacity:.28;pointer-events:none;user-select:none}
</style>
