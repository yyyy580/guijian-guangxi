/**
 * 对比度检查工具（P1-8）：计算样式级 WCAG AA 检查，与像素截图 diff 相互独立。
 *
 * 口径：
 * 1. 前景色取 getComputedStyle(el).color；若元素 opacity < 1，按元素不透明度与背景合成。
 * 2. 背景色从元素自身/指定容器背景层（backgroundColor，含 alpha 合成）叠加到已知 3D 场景底色
 *    #f4f0e6（3D 青绿山水渲染层基准色，作为叠在 3D 场景上的文字的最坏情况底色）。
 * 3. 带 text-shadow 轮廓描边的标题（如 /screen 主标题、.spot-list h3 的深色描边）：
 *    同时计算填充色与每个描边影子色对背景的对比度，取两者较高值作为「有效字形边界对比度」，
 *    并在结果中标记实际生效层（fill / outline），避免把保留发光意图的浅色填充误判为不可读。
 * 4. 阈值按任务口径：正文 4.5:1；大字号（≥18px 或 ≥14px bold）3.0:1。
 */

export const THRESHOLDS = { body: 4.5, large: 3.0 }

/** 3D 青绿山水场景基准底色（useGuangxiScreen stage.scene.background） */
export const SCENE_BASE_BG = 'rgb(244, 240, 230)'

export function parseCssColor(value) {
  if (!value) throw new Error(`无法解析颜色：${value}`)
  const text = String(value).trim()
  if (text === 'transparent') return { r: 0, g: 0, b: 0, a: 0 }
  const rgb = text.match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.%]+))?\s*\)$/)
  if (rgb) {
    let a = rgb[4] === undefined ? 1 : parseFloat(rgb[4])
    if (rgb[4] !== undefined && rgb[4].endsWith('%')) a /= 100
    return { r: parseFloat(rgb[1]), g: parseFloat(rgb[2]), b: parseFloat(rgb[3]), a }
  }
  const srgb = text.match(/^color\(srgb\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+))?\s*\)$/)
  if (srgb) {
    return {
      r: parseFloat(srgb[1]) * 255,
      g: parseFloat(srgb[2]) * 255,
      b: parseFloat(srgb[3]) * 255,
      a: srgb[4] === undefined ? 1 : parseFloat(srgb[4]),
    }
  }
  throw new Error(`不支持的颜色格式：${value}`)
}

export function formatColor({ r, g, b, a = 1 }) {
  const c = (v) => Math.round(Math.max(0, Math.min(255, v)))
  return a < 1 ? `rgba(${c(r)}, ${c(g)}, ${c(b)}, ${Number(a.toFixed(3))})` : `rgb(${c(r)}, ${c(g)}, ${c(b)})`
}

/** 将 fg（可带 alpha）合成到不透明 bg 上 */
export function composite(fg, bg) {
  const a = fg.a ?? 1
  return {
    r: fg.r * a + bg.r * (1 - a),
    g: fg.g * a + bg.g * (1 - a),
    b: fg.b * a + bg.b * (1 - a),
    a: 1,
  }
}

export function relativeLuminance({ r, g, b }) {
  const lin = (v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}

export function contrastRatio(fg, bg) {
  const l1 = relativeLuminance(fg)
  const l2 = relativeLuminance(bg)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}

/** 从 computed textShadow 中提取所有影子颜色（忽略偏移/模糊） */
export function parseTextShadowColors(textShadow) {
  if (!textShadow || textShadow === 'none') return []
  const matches = textShadow.match(/rgba?\([^)]+\)/g) ?? []
  return matches.map((m) => parseCssColor(m))
}

export function isLargeText({ fontSize, fontWeight }) {
  return fontSize >= 18 || (fontSize >= 14 && fontWeight >= 700)
}

/** 读取元素及其背景层计算样式（在浏览器上下文执行） */
export async function readContrastSnapshot(page, selector, bgSelectors = []) {
  return await page.evaluate(({ selector, bgSelectors }) => {
    const el = document.querySelector(selector)
    if (!el) return null
    const cs = getComputedStyle(el)
    const bgLayers = bgSelectors.map((sel) => {
      const node = document.querySelector(sel)
      return node ? getComputedStyle(node).backgroundColor : 'rgba(0, 0, 0, 0)'
    })
    return {
      selector,
      color: cs.color,
      backgroundColor: cs.backgroundColor,
      textShadow: cs.textShadow,
      fontSize: parseFloat(cs.fontSize),
      fontWeight: parseInt(cs.fontWeight, 10) || 400,
      opacity: parseFloat(cs.opacity),
      bgLayers,
    }
  }, { selector, bgSelectors })
}

/** 基于读取到的计算样式计算 WCAG 对比度与阈值判定 */
export function evaluateContrast(snapshot, { baseBg = SCENE_BASE_BG, large } = {}) {
  let bg = parseCssColor(baseBg)
  for (const layer of snapshot.bgLayers) {
    const c = parseCssColor(layer)
    if (c.a > 0) bg = composite(c, bg)
  }
  const baseFg = parseCssColor(snapshot.color)
  const opacity = typeof snapshot.opacity === 'number' ? snapshot.opacity : 1
  const fg = opacity < 1
    ? composite({ ...baseFg, a: baseFg.a * opacity }, bg)
    : composite(baseFg, bg)
  const fillContrast = contrastRatio(fg, bg)

  const outlines = parseTextShadowColors(snapshot.textShadow).map((c) => {
    const composed = composite(c, bg)
    return { raw: formatColor(c), composed: formatColor(composed), contrast: contrastRatio(composed, bg) }
  })
  const bestOutline = outlines.reduce((best, item) => (item.contrast > (best?.contrast ?? 0) ? item : best), null)
  const useOutline = Boolean(bestOutline && bestOutline.contrast > fillContrast)
  const contrast = useOutline ? bestOutline.contrast : fillContrast
  const threshold = (large ?? isLargeText(snapshot)) ? THRESHOLDS.large : THRESHOLDS.body

  return {
    selector: snapshot.selector,
    color: snapshot.color,
    background: formatColor(bg),
    opacity,
    fontSize: snapshot.fontSize,
    fontWeight: snapshot.fontWeight,
    textShadow: snapshot.textShadow,
    layer: useOutline ? 'outline' : 'fill',
    effectiveForeground: useOutline ? bestOutline.composed : formatColor(fg),
    fillContrast,
    outlineContrasts: outlines,
    contrast,
    threshold,
    pass: contrast >= threshold,
  }
}
