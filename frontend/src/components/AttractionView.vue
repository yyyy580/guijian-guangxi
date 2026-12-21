<template>
  <div v-if="attraction && city" class="attraction-view" :class="`ink-city-${city.id}`" data-testid="attraction-view">
    <AttractionHero
      :attraction="attraction"
      :awakened="awakened"
      :video-ready="videoReady"
      :video-error="videoError"
      :awaken-video="awakenVideo"
      @awaken="onAwaken"
      @video-ready="onVideoReady"
      @video-error="onVideoError"
      @back="store.closeAttraction()"
    />

    <!-- 装饰性竖排短句：按城市由 ink.css 注入，pointer-events 穿透不挡交互 -->
    <p class="ink-attr-poem ink-title" aria-hidden="true"></p>

    <div class="content" :class="{ immersed: awakened }">
      <header class="hero-meta">
        <span class="city-badge" :style="{ '--city-color': cityColor }">{{ city.name }} · {{ city.colorName }}</span>
        <h1 class="ink-title">{{ attraction.name }}</h1>
        <p class="tags">
          <span v-for="t in attraction.tags ?? []" :key="t" class="tag">{{ t }}</span>
        </p>
      </header>

      <section class="panel ink-panel">
        <!-- 城市简称印章：邕/桂/百/北，由 ink.css 按 city.id 映射，纯装饰 -->
        <span class="ink-seal ink-city-seal" :class="`ink-city-${city.id}`" aria-hidden="true"></span>
        <p class="summary">{{ attraction.summary }}</p>

        <AttractionNarrative :narrative="narrative" />

        <!-- AI 讲解员（流式字幕 + 语音朗读） -->
        <NarratorBox v-if="flags.ttsNarrator" />

        <!-- 唤醒风景：静照无缝切 AI 图生视频（点击懒加载，失败回退静照） -->
        <button
          class="awaken-btn"
          :class="{ active: awakened }"
          :disabled="!flags.awakenVideo"
          @click="onAwaken"
        >
          <span>唤醒风景 · 静照变 AI 视频</span>
          <em v-if="!flags.awakenVideo">素材生成中，敬请期待</em>
          <em v-else-if="!awakenVideo">该景点素材准备中</em>
          <em v-else-if="awakened && !videoReady">唤醒中…</em>
          <em v-else-if="awakened">回到静照</em>
          <em v-else>点击唤醒</em>
        </button>
      </section>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useAttractionState } from '@/composables/useAttractionState'
import NarratorBox from '@/components/NarratorBox.vue'
import AttractionNarrative from '@/components/AttractionNarrative.vue'
import AttractionHero from '@/components/AttractionHero.vue'

const {
  store, flags, attraction, city, cityColor,
  awakened, videoReady, videoError, awakenVideo, onAwaken, onVideoReady, onVideoError,
} = useAttractionState()

/** 叙事四段缺省值：景点数据未带 narrative 时仍传给子组件，避免子组件必填 prop 为空 */
const EMPTY_NARRATIVE = { geo: '', legend: '', history: '', extended: '' }
const narrative = computed(() => attraction.value?.narrative ?? EMPTY_NARRATIVE)
</script>

<style scoped>
.attraction-view{position:relative;width:100%;height:100%;overflow-y:auto;background:var(--bg-deep)}
/* ---------- 沉浸模式：唤醒后正文整体淡出，只剩纯视频 ---------- */
.content{position:relative;z-index:1;padding:clamp(110px,20vh,220px) 24px 64px}
.hero-meta{max-width:920px;margin:0 auto 28px;transition:opacity .55s ease}
.content.immersed .hero-meta{opacity:.3}
.panel{max-width:920px;margin:0 auto;transition:opacity .55s ease,transform .55s ease}
.content.immersed .panel{opacity:0;transform:translateY(16px);pointer-events:none}
.city-badge{display:inline-block;padding:4px 12px;border-radius:999px;font-size:12px;color:#fff;letter-spacing:1px}
.hero-meta h1{margin-top:14px;font-size:clamp(34px,5vw,52px);font-weight:700;letter-spacing:6px;text-shadow:0 2px 18px rgba(0,0,0,.65)}
.tags{margin-top:10px;display:flex;gap:8px}
.tag{font-size:12px;padding:2px 10px;border-radius:999px;border:1px solid rgba(255,255,255,.45);color:rgba(255,255,255,.88);background:rgba(7,19,31,.35)}
/* 无面板：文字直接映在背景墙上，仅保留栏宽与留白（栏宽/过渡定义见上方 .panel 主规则） */
.summary{font-size:15px;line-height:1.9;color:var(--text-main);text-shadow:0 1px 10px rgba(0,0,0,.65);padding-bottom:14px;border-bottom:1px solid rgba(125,211,252,.2)}
/* 唤醒风景按钮：待机/唤醒中/已唤醒三态 */
.awaken-btn{margin-top:18px;width:100%;display:flex;justify-content:space-between;align-items:center;padding:12px 16px;border-radius:10px;border:1px dashed rgba(125,211,252,.35);background:rgba(7,19,31,.35);color:var(--text-dim);font-size:13px;cursor:pointer;transition:all .25s ease}
.awaken-btn em{font-style:normal;color:var(--accent)}
.awaken-btn:hover:not(:disabled){border-color:var(--accent);background:rgba(56,189,248,.1);color:var(--text-main)}
.awaken-btn.active{border-style:solid;border-color:var(--accent);background:rgba(56,189,248,.14);color:var(--text-main)}
.awaken-btn:disabled{cursor:default;opacity:.7}
/* ---------- inkTheme 水墨风覆盖（原 ink.css §8.3/§8.8，6g-5c 迁入 scoped） ---------- */
html.ink-theme .panel.ink-panel{padding:24px;background:var(--ink-panel);border:1px solid var(--ink-line);border-radius:3px 12px 4px 10px / 10px 4px 12px 3px;backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
html.ink-theme .hero-meta h1{color:var(--ink-text);text-shadow:0 2px 16px rgba(244,240,230,.9)}
html.ink-theme .city-badge{display:inline-flex;align-items:center;gap:7px;background:rgba(255,255,255,.08);border:1px solid rgba(43,43,43,.38);border-radius:2px 6px 3px 5px;color:var(--ink-text);text-shadow:0 1px 8px rgba(244,240,230,.95),0 0 14px rgba(244,240,230,.7)}
html.ink-theme .city-badge::before{content:'';flex:none;width:6px;height:6px;border-radius:50%;background:var(--city-color,var(--ink-seal))}
html.ink-theme .tag{border:1px solid var(--ink-line);border-radius:3px 7px 4px 6px;color:var(--ink-text-2);background:var(--ink-panel)}
html.ink-theme .summary{border-bottom:1px solid var(--ink-line);color:var(--ink-text)}
html.ink-theme .awaken-btn{border:1px solid var(--ink-line);background:rgba(255,255,255,.45);color:var(--ink-text-2)}
html.ink-theme .awaken-btn.active{border-color:var(--ink-bamboo);background:color-mix(in srgb,var(--ink-bamboo) 14%,rgba(255,255,255,.7));color:var(--ink-text)}
html.ink-theme .awaken-btn em{color:var(--ink-text-2)}
html.ink-theme .ink-city-seal{position:absolute;top:10px;right:10px;z-index:1}
html.ink-theme .ink-city-seal::after{font-family:var(--ink-font-title)}
html.ink-theme .ink-city-nanning.ink-city-seal::after{content:'邕'}
html.ink-theme .ink-city-guilin.ink-city-seal::after{content:'桂'}
html.ink-theme .ink-city-baise.ink-city-seal::after{content:'百'}
html.ink-theme .ink-city-beihai.ink-city-seal::after{content:'北'}
html.ink-theme .ink-attr-poem{position:absolute;top:20vh;right:2.4vw;writing-mode:vertical-rl;font-size:16px;letter-spacing:.28em;color:var(--ink-text);padding:12px 7px;background:var(--ink-bg);border:1px solid var(--ink-line);opacity:1;pointer-events:none;user-select:none;z-index:5}
html.ink-theme .ink-attr-poem::after{opacity:.3}
html.ink-theme .ink-city-guilin .ink-attr-poem::after{content:'江作青罗带，山如碧玉篸'}
html.ink-theme .ink-city-nanning .ink-attr-poem::after{content:'绿城半入云，邕水绕青山'}
html.ink-theme .ink-city-baise .ink-attr-poem::after{content:'千峰赤壁立，一水绕边城'}
html.ink-theme .ink-city-beihai .ink-attr-poem::after{content:'潮平两岸阔，银滩接天光'}
@media (max-width:1100px){html.ink-theme .ink-attr-poem{display:none}}
</style>
