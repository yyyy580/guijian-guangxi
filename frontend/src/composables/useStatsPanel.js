/**
 * dev-only 性能面板：FPS / draw calls / 三角形数，右上角常驻。
 * 仅 import.meta.env.DEV 注入（生产构建零体积），供 README 记录优化前后对比与答辩演示。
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
    /** 每帧调用：renderer.info 直读 draw calls / triangles */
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
    },
    dispose() {
      disposed = true
      el.remove()
    },
  }
}
