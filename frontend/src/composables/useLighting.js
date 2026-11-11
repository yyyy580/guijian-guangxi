/**
 * 时间光照系统 —— 清晨 / 正午 / 黄昏 / 夜晚四主题（创新性：沉浸感）
 *
 * 场景接入方式：createLightingRig({ scene, ambient, sun, fill, grid?, bloomPass?, beamMats? })
 * 返回 rig.applyTheme(key, { duration })——GSAP 缓动过渡灯光颜色/强度/背景/雾/Bloom
 * 强度/光柱发光倍率/网格亮度，1.5s 平滑切换，任何视图（城市图/大屏）共用一套主题定义。
 */
import * as THREE from 'three'
import gsap from 'gsap'

/** 四主题定标：颜色/强度/位置/Bloom/光柱倍率/网格亮度一次定准 */
export const LIGHT_THEMES = {
  morning: {
    label: '清晨',
    icon: '🌅',
    bg: '#0b1d30', fog: '#0b1d30',
    ambient: '#a9c9e8', ambientI: 1.0,
    sun: '#ffd9a8', sunI: 1.15, sunPos: [90, 38, 25],
    fill: '#7a9bc8', fillI: 0.7,
    bloom: 0.38, beamBoost: 0.9, gridOpacity: 0.22, gridColor: '#1a5f7a',
  },
  noon: {
    label: '正午',
    icon: '☀️',
    bg: '#03101e', fog: '#03101e',
    ambient: '#cfeaff', ambientI: 1.15,
    sun: '#ffffff', sunI: 1.55, sunPos: [60, 90, 40],
    fill: '#1e6f9f', fillI: 0.8,
    bloom: 0.32, beamBoost: 0.95, gridOpacity: 0.32, gridColor: '#1a5f7a',
  },
  dusk: {
    label: '黄昏',
    icon: '🌇',
    bg: '#190f22', fog: '#190f22',
    ambient: '#c98a6a', ambientI: 0.9,
    sun: '#ff9a5a', sunI: 1.25, sunPos: [-85, 26, 45],
    fill: '#8a4a6a', fillI: 0.75,
    bloom: 0.45, beamBoost: 1.1, gridOpacity: 0.3, gridColor: '#7a4a3a',
  },
  night: {
    label: '夜晚',
    icon: '🌙',
    bg: '#020814', fog: '#020814',
    ambient: '#3a5a8a', ambientI: 0.55,
    sun: '#4a7ab8', sunI: 0.5, sunPos: [-60, 80, -40],
    fill: '#1e4f9f', fillI: 0.55,
    bloom: 0.6, beamBoost: 1.35, gridOpacity: 0.55, gridColor: '#2fd6ff',
  },
}

/** 本地时间 → 默认主题（auto 档）：清晨 5-10 / 正午 10-16 / 黄昏 16-19 / 夜晚 19-5 */
export function themeByHour(h = new Date().getHours()) {
  if (h >= 5 && h < 10) return 'morning'
  if (h >= 10 && h < 16) return 'noon'
  if (h >= 16 && h < 19) return 'dusk'
  return 'night'
}

/** 创建场景光照装置；所有可空部件缺失时跳过对应通道 */
export function createLightingRig({ scene, ambient, sun, fill, grid = null, bloomPass = null, beamMats = null }) {
  let current = null
  let tweens = []

  /** 目标颜色/数值写入（GSAP 可直接 tween THREE.Color 的 r/g/b 与对象数值） */
  function tweenColor(target, hex, duration) {
    const c = new THREE.Color(hex)
    tweens.push(gsap.to(target, { r: c.r, g: c.g, b: c.b, duration, ease: 'power2.inOut' }))
  }

  function applyTheme(key, { duration = 1.5 } = {}) {
    const theme = LIGHT_THEMES[key]
    if (!theme || !scene) return
    current = key
    tweens.forEach((t) => t.kill())
    tweens = []

    // 背景 / 雾
    if (scene.background instanceof THREE.Color) tweenColor(scene.background, theme.bg, duration)
    if (scene.fog) tweenColor(scene.fog.color, theme.fog, duration)

    // 灯光：环境光 + 主平行光（颜色/强度/方位）+ 补光
    if (ambient) {
      tweenColor(ambient.color, theme.ambient, duration)
      tweens.push(gsap.to(ambient, { intensity: theme.ambientI, duration, ease: 'power2.inOut' }))
    }
    if (sun) {
      tweenColor(sun.color, theme.sun, duration)
      tweens.push(gsap.to(sun, { intensity: theme.sunI, duration, ease: 'power2.inOut' }))
      if (theme.sunPos) {
        tweens.push(gsap.to(sun.position, {
          x: theme.sunPos[0], y: theme.sunPos[1], z: theme.sunPos[2],
          duration, ease: 'power2.inOut',
        }))
      }
    }
    if (fill) {
      tweenColor(fill.color, theme.fill, duration)
      tweens.push(gsap.to(fill, { intensity: theme.fillI, duration, ease: 'power2.inOut' }))
    }

    // Bloom 辉光：夜晚提亮氛围
    if (bloomPass) tweens.push(gsap.to(bloomPass, { strength: theme.bloom, duration, ease: 'power2.inOut' }))

    // 网格地面：夜晚像素风发光（更亮 + 青色），黄昏暖色
    if (grid?.material) {
      tweens.push(gsap.to(grid.material, { opacity: theme.gridOpacity, duration, ease: 'power2.inOut' }))
      tweenColor(grid.material.color, theme.gridColor, duration)
    }

    // 景点光柱发光倍率：夜晚 1.35（更亮），清晨 0.9（柔和）
    if (beamMats?.length) {
      beamMats.forEach((m) => {
        if (m.uniforms?.uBoost) {
          tweens.push(gsap.to(m.uniforms.uBoost, { value: theme.beamBoost, duration, ease: 'power2.inOut' }))
        }
      })
    }
  }

  return {
    applyTheme,
    get current() {
      return current
    },
    dispose() {
      tweens.forEach((t) => t.kill())
      tweens = []
    },
  }
}
