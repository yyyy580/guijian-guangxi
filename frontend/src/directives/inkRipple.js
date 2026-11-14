/**
 * inkRipple —— 水墨点击水波纹（轻量指令 / 事件委托实现）
 *
 * 不侵入任何业务组件：在 document 上统一监听 pointerdown，命中可点击元素后
 * 追加一枚径向渐变墨晕 span（样式见 ink.css 的 .ink-ripple-wave）。
 * 仅在 inkTheme 开启时安装；关闭开关完全不注册事件，行为与原版一致。
 */
import flags from '@/config/feature.flags'

const CLICKABLE = 'button, a, [role="button"], .el-tabs__item'

/** 在元素内以点击坐标为中心生成一枚淡墨涟漪（320ms 后自清理） */
function spawnRipple(el, event) {
  const rect = el.getBoundingClientRect()
  if (!rect.width || !rect.height) return

  if (getComputedStyle(el).position === 'static') el.style.position = 'relative'

  const size = Math.max(rect.width, rect.height) * 1.2
  const wave = document.createElement('span')
  wave.className = 'ink-ripple-wave'
  wave.style.width = `${size}px`
  wave.style.height = `${size}px`
  wave.style.left = `${event.clientX - rect.left - size / 2}px`
  wave.style.top = `${event.clientY - rect.top - size / 2}px`
  el.appendChild(wave)
  wave.addEventListener('animationend', () => wave.remove(), { once: true })
}

/** 安装全局水波纹监听（由 main.js 在 inkTheme 开启时调用一次） */
export function installInkRipple() {
  if (!flags.inkTheme) return
  document.addEventListener('pointerdown', (e) => {
    const el = e.target instanceof Element ? e.target.closest(CLICKABLE) : null
    if (!el || el.disabled || el.classList.contains('ink-ripple-wave')) return
    spawnRipple(el, e)
  }, { passive: true })
}
