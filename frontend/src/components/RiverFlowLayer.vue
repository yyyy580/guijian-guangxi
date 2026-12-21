<template>
  <div v-if="riverFlow.enabled" class="river-flow" :class="{ reverse: riverFlow.reversed }" :style="riverFlowStyle" aria-hidden="true">
    <span class="flow-track flow-a"></span>
    <span class="flow-track flow-b"></span>
  </div>
</template>

<script setup lang="ts">
import flags from '@/config/feature.flags'

interface RiverTextureOptions { width?: number; height?: number; strokes?: number; seed?: number }

/** 河流流光纹理：程序化正弦水纹，横向整周期 → repeat-x 无缝；双层柔笔 + 飞白短光。 */
function makeRiverTexture({ width = 1024, height = 256, strokes = 12, seed = 7 }: RiverTextureOptions = {}): string {
  let s = seed >>> 0
  const rand = (): number => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  const g = c.getContext('2d')
  if (!g) throw new Error('Canvas 2D context unavailable')
  g.lineCap = 'round'
  for (let i = 0; i < strokes; i++) {
    const baseY = (i + 0.5) * (height / strokes) + (rand() - 0.5) * 6
    const amp = 2 + rand() * 5
    const waves = 2 + Math.floor(rand() * 2)
    const alpha = 0.24 + rand() * 0.26
    const lw = 1.6 + rand() * 2.2
    const phase = rand() * Math.PI * 2
    const cool = rand() > 0.3
    const waveY = (x: number): number => baseY + Math.sin((x / width) * Math.PI * 2 * waves + phase) * amp
    const trace = (from: number, to: number, dy = 0): void => {
      g.beginPath()
      for (let x = from; x <= to; x += 6) {
        const y = waveY(x) + dy
        x === from ? g.moveTo(x, y) : g.lineTo(x, y)
      }
      g.stroke()
    }
    g.strokeStyle = `rgba(56,84,88,${alpha * 0.32})`
    g.lineWidth = lw * 3.4
    trace(0, width, 1.6)
    g.strokeStyle = cool ? `rgba(255,255,255,${alpha * 0.5})` : `rgba(86,132,142,${alpha * 0.5})`
    g.lineWidth = lw * 2.6
    trace(0, width)
    g.strokeStyle = cool ? `rgba(255,255,255,${alpha})` : `rgba(86,132,142,${alpha * 0.9})`
    g.lineWidth = lw
    trace(0, width)
    if (cool) {
      for (let k = 0; k < 3; k++) {
        const from = 24 + rand() * (width - 160)
        const to = from + 28 + rand() * 70
        g.strokeStyle = `rgba(255,255,255,${Math.min(0.55, alpha + 0.16)})`
        g.lineWidth = lw * 0.8
        trace(from, to)
      }
    }
  }
  return c.toDataURL('image/png')
}

const flowCfg = (flags.riverFlow || {}) as { enabled?: boolean; speed?: number; direction?: number; opacity?: number }
const riverFlow = {
  enabled: flowCfg.enabled !== false,
  reversed: flowCfg.direction === -1,
  speed: Math.min(3, Math.max(0.1, Number(flowCfg.speed) || 1)),
  opacity: Math.min(1, Math.max(0, flowCfg.opacity ?? 1)),
}
const riverFlowStyle = !riverFlow.enabled ? {} : {
  '--flow-img-a': `url("${makeRiverTexture({ width: 1024, height: 256, strokes: 12, seed: 7 })}")`,
  '--flow-img-b': `url("${makeRiverTexture({ width: 1360, height: 320, strokes: 14, seed: 23 })}")`,
  '--flow-dur-a': `${(64 / riverFlow.speed).toFixed(1)}s`,
  '--flow-dur-b': `${(96 / riverFlow.speed).toFixed(1)}s`,
  '--flow-opacity': `${riverFlow.opacity}`,
}
</script>

<style scoped>
.river-flow{position:absolute;left:0;right:0;top:56%;height:22%;z-index:-2;overflow:hidden;pointer-events:none;opacity:var(--flow-opacity,1);-webkit-mask-image:radial-gradient(ellipse 40% 58% at 50% 60%,#000 0%,#000 55%,transparent 85%);mask-image:radial-gradient(ellipse 40% 58% at 50% 60%,#000 0%,#000 55%,transparent 85%)}
.flow-track{position:absolute;top:0;bottom:0;left:0;background-repeat:repeat-x;will-change:transform;animation-timing-function:linear;animation-iteration-count:infinite}
.flow-a{width:calc(100% + 1024px);background-image:var(--flow-img-a);background-size:1024px 100%;animation-name:river-scroll-a;animation-duration:var(--flow-dur-a,64s)}
.flow-b{width:calc(100% + 1360px);background-image:var(--flow-img-b);background-size:1360px 100%;opacity:.55;animation-name:river-scroll-b;animation-duration:var(--flow-dur-b,96s)}
.river-flow.reverse .flow-track{animation-direction:reverse}
@keyframes river-scroll-a{from{transform:translate3d(-1024px,0,0)}to{transform:translate3d(0,0,0)}}
@keyframes river-scroll-b{from{transform:translate3d(-1360px,0,0)}to{transform:translate3d(0,0,0)}}
</style>
