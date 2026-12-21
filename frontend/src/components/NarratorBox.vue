<template>
  <div class="narrator" data-testid="narrator-box">
    <div class="n-head">
      <span class="n-avatar">桂桂</span>
      <span class="n-title">AI 讲解员</span>
      <button class="n-btn" data-testid="narrator-play" :class="{ stop: playing || loading }" @click="toggle">
        {{ loading ? '准备中…' : playing ? '停止讲解' : '开始讲解' }}
      </button>
    </div>
    <p class="n-subtitle" :class="{ live: loading || playing }">
      {{ subtitle || '点一下，桂桂把这里的景·史·情讲给你听' }}
    </p>
    <p v-if="ttsMode === 'local'" class="tts-mode" data-testid="tts-mode-local">本地语音</p>
    <p v-else-if="ttsMode === 'subtitle'" class="tts-mode" data-testid="tts-mode-subtitle">语音暂不可用，已切换为字幕模式。</p>
    <!-- 水墨细墨线进度条：纯 CSS 驱动，随 live 状态显隐，不参与原有布局 -->
    <i class="ink-narrator-progress" aria-hidden="true"></i>
  </div>
</template>

<script setup lang="ts">
import { useNarratorState } from '@/composables/useNarratorState'

const { subtitle, playing, loading, ttsMode, toggle } = useNarratorState()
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

.tts-mode {
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-dim);
  letter-spacing: 1px;
}
/* ---------- inkTheme 水墨风覆盖（原 ink.css §8.2，6g-5c 迁入 scoped） ---------- */
html.ink-theme .narrator{position:relative;border:1px solid var(--ink-line);border-radius:3px 9px 4px 8px;background:var(--ink-panel);backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
html.ink-theme .n-avatar{background:var(--ink-seal);color:#fffaf0;border-radius:2px}
html.ink-theme .n-btn{background:rgba(255,255,255,.55);color:var(--ink-text)}
html.ink-theme .n-btn.stop{background:transparent;border-color:var(--ink-accent);color:var(--ink-accent)}
html.ink-theme .n-subtitle{letter-spacing:.06em;color:var(--ink-text)}
html.ink-theme .n-subtitle.live{border-left:2px solid var(--ink-bamboo);animation:ink-subtitle-in 320ms var(--ink-ease) both}
@keyframes ink-subtitle-in{from{opacity:0}to{opacity:1}}
html.ink-theme .ink-narrator-progress{position:absolute;left:16px;right:16px;bottom:0;height:2px;background:var(--ink-line);overflow:hidden;opacity:0;transition:opacity 160ms var(--ink-ease)}
html.ink-theme .n-subtitle.live + .ink-narrator-progress{opacity:1}
html.ink-theme .ink-narrator-progress::after{content:'';display:block;width:40%;height:100%;background:var(--ink-bamboo);animation:ink-progress-slide 2.4s var(--ink-ease) infinite}
@keyframes ink-progress-slide{from{transform:translateX(-100%)}to{transform:translateX(260%)}}
</style>
