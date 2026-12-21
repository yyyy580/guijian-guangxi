<template>
  <!-- 右侧悬浮控制面板：开关与 Three.js 对象 visible 双向同步（2D 模式隐藏） -->
  <aside class="panel ink-panel">
    <h2>图层控制</h2>
    <label v-for="item in items" :key="item.key" class="row">
      <span class="row-name">{{ item.name }}</span>
      <button
        class="switch"
        :class="{ on: toggles[item.key] }"
        role="switch"
        :aria-checked="toggles[item.key]"
        @click="emit('toggle', item.key)"
      >
        <i class="knob"></i>
      </button>
    </label>
    <p class="panel-tip">数据：2020 第七次全国人口普查</p>
  </aside>
</template>

<script setup lang="ts">
type ScreenToggleKey = 'blocks' | 'beams' | 'flights' | 'labels' | 'particles' | 'reflection' | 'ripple' | 'ring'

defineProps<{
  items: Array<{ key: ScreenToggleKey; name: string }>
  toggles: Record<ScreenToggleKey, boolean>
}>()

const emit = defineEmits<{ (e: 'toggle', key: ScreenToggleKey): void }>()
</script>

<style scoped>
/* —— 右侧控制面板 —— */
.panel {
  position: absolute;
  top: 90px;
  right: 24px;
  z-index: 10;
  width: 190px;
  padding: 16px 16px 10px;
  background: linear-gradient(160deg, rgba(6, 28, 54, 0.88), rgba(4, 16, 34, 0.88));
  border: 1px solid rgba(46, 230, 255, 0.35);
  border-radius: 10px;
  box-shadow: 0 0 26px rgba(20, 120, 200, 0.25), inset 0 0 24px rgba(20, 120, 200, 0.12);
}

.panel::before,
.panel::after {
  content: '';
  position: absolute;
  width: 12px;
  height: 12px;
  border: 2px solid #2ee6ff;
}

.panel::before {
  top: -1px;
  left: -1px;
  border-right: none;
  border-bottom: none;
}

.panel::after {
  bottom: -1px;
  right: -1px;
  border-left: none;
  border-top: none;
}

.panel h2 {
  margin-bottom: 12px;
  font-size: 14px;
  letter-spacing: 4px;
  color: #7fdcff;
}

.row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 6px 0;
  cursor: pointer;
}

.row-name {
  font-size: 13px;
  color: #cfeefc;
  letter-spacing: 2px;
}

/* 赛博风开关 */
.switch {
  position: relative;
  width: 38px;
  height: 20px;
  border: 1px solid rgba(46, 230, 255, 0.5);
  border-radius: 999px;
  background: rgba(10, 30, 58, 0.9);
  cursor: pointer;
  transition: all 0.25s;
}

.switch .knob {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  background: #3d5f80;
  transition: all 0.25s;
}

.switch.on {
  background: rgba(46, 230, 255, 0.22);
  box-shadow: 0 0 10px rgba(46, 230, 255, 0.5);
}

.switch.on .knob {
  left: 20px;
  background: #6ff3ff;
  box-shadow: 0 0 8px #2ee6ff;
}

.panel-tip {
  margin-top: 10px;
  padding-top: 8px;
  border-top: 1px dashed rgba(46, 230, 255, 0.25);
  font-size: 11px;
  color: rgba(159, 232, 255, 0.55);
}

/* ---------- inkTheme 水墨风覆盖（原 ScreenView scoped，6g-5c 迁入） ---------- */
html.ink-theme .panel.ink-panel{background:var(--ink-panel);border:1px solid var(--ink-line);border-radius:3px 12px 4px 10px / 10px 4px 12px 3px;backdrop-filter:blur(3px);-webkit-backdrop-filter:blur(3px)}
html.ink-theme .panel.ink-panel::before{content:'';position:absolute;inset:6px;width:auto;height:auto;border:0;pointer-events:none;background-color:transparent;background-image:linear-gradient(var(--ink-line),var(--ink-line)),linear-gradient(var(--ink-line),var(--ink-line)),linear-gradient(var(--ink-line),var(--ink-line)),linear-gradient(var(--ink-line),var(--ink-line)),linear-gradient(var(--ink-line),var(--ink-line)),linear-gradient(var(--ink-line),var(--ink-line)),linear-gradient(var(--ink-line),var(--ink-line)),linear-gradient(var(--ink-line),var(--ink-line));background-size:10px 1px,1px 10px,10px 1px,1px 10px,10px 1px,1px 10px,10px 1px,1px 10px;background-position:left top,left top,right top,right top,left bottom,left bottom,right bottom,right bottom;background-repeat:no-repeat}
html.ink-theme .panel.ink-panel::after{display:none}
html.ink-theme .panel h2{color:var(--ink-text)}
html.ink-theme .panel .row-name{color:var(--ink-text-2)}
html.ink-theme .panel .switch{background:rgba(255,255,255,.55);border:1px solid var(--ink-line);border-radius:3px 6px 4px 7px}
html.ink-theme .panel .switch .knob{background:var(--ink-text-2);border-radius:2px}
html.ink-theme .panel .switch.on{border-color:var(--ink-bamboo);background:color-mix(in srgb,var(--ink-bamboo) 18%,transparent)}
html.ink-theme .panel .switch.on .knob{background:var(--ink-bamboo)}
html.ink-theme .panel .switch.on:hover{background:color-mix(in srgb,var(--ink-bamboo) 18%,transparent)}
html.ink-theme .panel .switch.on::after{content:'';position:absolute;top:-2px;right:-2px;width:5px;height:5px;border-radius:50%;background:var(--ink-seal)}
html.ink-theme .panel-tip{color:var(--ink-text-2);border-top-color:var(--ink-line)}
</style>
