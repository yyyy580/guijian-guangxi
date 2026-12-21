<template>
  <div class="p-body">
    <div v-if="!messages.length" class="p-empty">
      <p>我是讲解员桂桂，关于广西四城九景，尽管问我~</p>
      <div class="p-tips">
        <button v-for="q in quickQuestions" :key="q" @click="$emit('ask', q)">{{ q }}</button>
      </div>
    </div>

    <div
      v-for="(m, i) in messages"
      :key="i"
      class="msg"
      :class="m.role"
      :data-testid="m.role === 'assistant' ? 'chat-message-assistant' : null"
    >
      <img v-if="m.image" :src="m.image" class="msg-img" alt="识景照片" />
      <div v-if="m.tools?.length" class="msg-tools">
        <span v-for="(t, ti) in m.tools" :key="ti" class="tool-chip">
          <span class="tool-emoji">🔧</span> {{ toolLabel(t.name) }}<span v-if="t.summary">（{{ t.summary }}）</span>
          <span class="ink-tool-dots" aria-hidden="true"><i></i><i></i><i></i></span>
        </span>
      </div>
      <div v-if="m.plan?.length" class="plan-card" data-testid="plan-card">
        <i class="ink-paper-texture" aria-hidden="true"></i>
        <div class="plan-head">🗺️ {{ m.plan.length }} 天主题行程</div>
        <div v-for="d in m.plan" :key="d.day" class="plan-day">
          <div class="pd-title">Day {{ d.day }} · {{ cityName(d.cityId) }}</div>
          <div class="pd-spots">
            <span v-for="a in d.items" :key="a.attractionId + a.period" class="pd-spot">{{ a.title }}（{{ a.period }}）</span>
          </div>
        </div>
      </div>
      <div v-if="m.vision === 'result'" data-testid="vision-result">{{ m.text }}</div>
      <div v-else-if="m.vision === 'degraded'" data-testid="vision-degraded">{{ m.text }}</div>
      <p v-else-if="m.text">{{ m.text }}</p>
      <ChatSourceList v-if="m.sources?.length" :items="m.sources" />
    </div>

    <div v-if="thinking" class="msg assistant">
      <p class="thinking">
        <span class="t-dots"><i></i><i></i><i></i></span>桂桂思考中…
      </p>
    </div>
  </div>
</template>

<script setup lang="ts">
import ChatSourceList from '@/components/ChatSourceList.vue'

interface ToolCall { name: string; status: string; summary: string }
interface PlanItem { attractionId: string; title: string; period: string }
interface ChatSource { attractionId: string; title: string }
interface PlanDay { day: number; cityId: string; items: PlanItem[] }
interface Message { role: 'user' | 'assistant'; text: string; image?: string; vision?: 'result' | 'degraded'; sources?: ChatSource[]; plan?: PlanDay[]; tools?: ToolCall[] }

defineProps<{ messages: Message[]; thinking: boolean; quickQuestions: string[] }>()
defineEmits<{ ask: [q: string] }>()

const TOOL_LABELS: Record<string, string> = {
  weather: '正在查询天气',
  attraction: '正在查阅景点资料',
  plan: '正在规划路线',
  food: '正在查询美食',
}
const CITY_NAMES: Record<string, string> = { baise: '百色', nanning: '南宁', guilin: '桂林', beihai: '北海' }

function toolLabel(name: string): string { return TOOL_LABELS[name] ?? `正在调用 ${name}` }
function cityName(cityId: string): string { return CITY_NAMES[cityId] ?? cityId }
</script>

<style scoped>
.p-body{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:12px}
.p-empty{margin-top:26px;text-align:center;color:var(--text-dim);font-size:13px;line-height:1.8}
.p-tips{margin-top:14px;display:flex;flex-direction:column;gap:8px}
.p-tips button{padding:9px 12px;border-radius:10px;border:1px dashed rgba(125,211,252,.35);background:rgba(125,211,252,.05);color:rgba(232,241,248,.85);font-size:13px;cursor:pointer;transition:all .2s}
.p-tips button:hover{border-style:solid;border-color:var(--accent);color:var(--accent)}
.msg{max-width:88%;padding:10px 13px;border-radius:12px;font-size:13.5px;line-height:1.9;white-space:pre-line}
.msg.user{align-self:flex-end;background:linear-gradient(135deg,rgba(79,125,217,.35),rgba(79,125,217,.22));border:1px solid rgba(79,125,217,.4);color:var(--text-main)}
.msg.assistant{align-self:flex-start;background:rgba(125,211,252,.07);border:1px solid rgba(125,211,252,.22);color:rgba(232,241,248,.92)}
.thinking{display:flex;align-items:center;gap:8px;color:var(--text-dim)}
.t-dots{display:inline-flex;gap:4px}
.t-dots i{width:6px;height:6px;border-radius:50%;background:var(--accent);animation:breathe 1.4s ease-in-out infinite}
.t-dots i:nth-child(2){animation-delay:.2s}
.t-dots i:nth-child(3){animation-delay:.4s}
@keyframes breathe{0%,100%{opacity:.25;transform:scale(.8)}50%{opacity:1;transform:scale(1.15)}}
.msg-img{width:100%;max-width:220px;border-radius:8px;margin-bottom:6px;display:block}
.msg-tools{display:flex;flex-direction:column;gap:5px;margin-bottom:7px}
.tool-chip{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;padding:3px 11px;border-radius:999px;border:1px dashed rgba(125,211,252,.45);background:rgba(125,211,252,.06);color:var(--accent);animation:toolPulse 1.2s ease-in-out infinite}
@keyframes toolPulse{0%,100%{opacity:.65}50%{opacity:1}}
.plan-card{margin-bottom:8px;border-radius:12px;border:1px solid rgba(125,211,252,.3);background:rgba(7,19,31,.55);overflow:hidden}
.plan-head{padding:8px 12px;font-size:13px;font-weight:600;color:var(--accent);background:rgba(125,211,252,.08);border-bottom:1px solid rgba(125,211,252,.18)}
.plan-day{padding:9px 12px;border-bottom:1px dashed rgba(125,211,252,.14)}
.plan-day:last-child{border-bottom:none}
.pd-title{font-size:12.5px;font-weight:600;color:rgba(232,241,248,.95);margin-bottom:6px}
.pd-spots{display:flex;flex-wrap:wrap;gap:6px}
.pd-spot{font-size:11.5px;padding:2px 10px;border-radius:999px;background:rgba(79,125,217,.22);border:1px solid rgba(79,125,217,.45);color:rgba(232,241,248,.92)}
/* ---------- inkTheme 水墨风覆盖（原 ink.css §8.1，6g-5c 迁入 scoped） ---------- */
html.ink-theme .msg.user,html.ink-theme .msg.assistant{border:1px solid var(--ink-line);border-radius:4px 12px 5px 10px / 10px 5px 12px 4px;background-color:var(--ink-paper);background-image:var(--ink-noise);background-size:120px 120px;background-blend-mode:soft-light;color:var(--ink-text)}
html.ink-theme .msg.user{border-color:var(--ink-bamboo)}
html.ink-theme .msg.assistant{border-color:var(--ink-line)}
html.ink-theme .t-dots i{background:var(--ink-text-2)}
html.ink-theme .tool-chip{border:1px solid var(--ink-line);border-radius:3px 7px 4px 6px;background:transparent;color:var(--ink-text-2);animation:none}
html.ink-theme .tool-chip .tool-emoji{display:none}
html.ink-theme .tool-chip::before{content:'';flex:none;width:12px;height:2px;background:linear-gradient(90deg,var(--ink-text-2),transparent);transform:rotate(-18deg)}
html.ink-theme .ink-tool-dots{align-items:flex-end;gap:3px;margin-left:2px}
html.ink-theme .ink-tool-dots i{width:4px;height:4px;border-radius:50%;background:var(--ink-text-2);animation:ink-dot-bounce .9s var(--ink-ease) infinite}
html.ink-theme .ink-tool-dots i:nth-child(2){animation-delay:.15s}
html.ink-theme .ink-tool-dots i:nth-child(3){animation-delay:.3s}
@keyframes ink-dot-bounce{0%,100%{transform:translateY(0);opacity:.35}50%{transform:translateY(-3px);opacity:1}}
html.ink-theme .plan-card{position:relative;border:0;border-top:2px solid var(--ink-line);border-bottom:2px solid var(--ink-line);border-radius:0;background-color:var(--ink-paper);background-image:var(--ink-noise);background-size:120px 120px;background-blend-mode:soft-light}
html.ink-theme .plan-head{background:transparent;border-bottom:1px solid var(--ink-line);color:var(--ink-text);letter-spacing:.08em}
html.ink-theme .plan-day{position:relative;padding:10px 12px 10px 40px;border-bottom:1px solid var(--ink-line)}
html.ink-theme .plan-day:last-child{border-bottom:none}
html.ink-theme .pd-title{position:absolute;left:10px;top:10px;margin:0;writing-mode:vertical-rl;font-size:12px;letter-spacing:.08em;color:var(--ink-bamboo)}
html.ink-theme .pd-spot{background:rgba(255,255,255,.4);border:1px solid var(--ink-line);border-radius:3px 6px 4px 7px;color:var(--ink-text)}
</style>
