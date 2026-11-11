/**
 * dev-only 性能面板：FPS / draw calls / 三角形数，右上角常驻。
 * 仅 import.meta.env.DEV 注入（生产构建零体积），供 README 记录优化前后对比与答辩演示。
 *
 * 注意：EffectComposer 多 pass 渲染下 renderer.info.autoReset 会在每个 pass 后清零，
 * 直接读只会看到最后一个 OutputPass 的 1 次 call——须在场景侧设置
 * `renderer.info.autoReset = false`，由本面板每帧读完手动 reset，统计才是整帧真实值。
 */
export function createStatsPanel() {
  if (!import.meta.env.DEV) {
    return { update: () => {}, dispose: () => {} }
  }
  const el = document.createElement('div')
  el.className = 'gx-stats-panel'
  el.setAttribute('aria-hidden', 'true')
  document.body.appendChild(el)

  let frames = 0
  let last = performance.now()
  let disposed = false

  return {
    /** 每帧调用（放在 composer.render 之后）：读完即 reset，下一帧从零累计 */
    update(renderer) {
      if (disposed) return
      frames++
      const now = performance.now()
      if (now - last >= 500) {
        const fps = Math.round((frames * 1000) / (now - last))
        const { calls, triangles } = renderer.info.render
        el.textContent = `FPS ${fps} · Calls ${calls} · Tris ${(triangles / 1000).toFixed(1)}k`
        frames = 0
        last = now
      }
      renderer.info.reset()
    },
    dispose() {
      disposed = true
      el.remove()
    },
  }
}
