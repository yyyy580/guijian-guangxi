import { test, expect } from '@playwright/test'

test.describe('webglcontextlost 2D 降级', () => {
  test('3D 运行时上下文丢失 → 自动切 2D + 2D 交互可用', async ({ page }) => {
    const errors = []
    page.on('pageerror', (err) => errors.push(err.message))

    await page.goto('/', { waitUntil: 'domcontentloaded' })
    // 1) 等 3D 模式出现（容器先挂载、Three.js 渲染器随后把 canvas 追加进来）
    await expect(page.locator('[data-testid="map-3d"]')).toBeVisible({ timeout: 20_000 })
    await expect(page.locator('[data-testid="map-3d"] canvas')).toBeVisible({ timeout: 20_000 })

    // 2) 触发 WebGL 上下文丢失
    const lost = await page.evaluate(() => {
      const canvas = document.querySelector('[data-testid="map-3d"] canvas')
        || document.querySelector('[data-testid="map-3d"]')
        || document.querySelector('canvas')
      if (!canvas) return { ok: false, reason: 'no canvas' }
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
      if (!gl) return { ok: false, reason: 'no gl context' }
      const ext = gl.getExtension('WEBGL_lose_context')
      if (!ext) return { ok: false, reason: 'no WEBGL_lose_context extension' }
      ext.loseContext()
      return { ok: true }
    })
    expect(lost.ok, JSON.stringify(lost)).toBe(true)

    // 3) 等 2D 降级出现
    await expect(page.locator('[data-testid="map-2d"]')).toBeVisible({ timeout: 10_000 })
    const tag = await page.locator('[data-testid="map-2d"]').evaluate((el) => el.tagName)
    expect(tag).toBe('svg')
    await expect(page.locator('[data-testid="fallback-2d-notice"]')).toBeVisible()

    // 4) map-3d 消失（与 map-2d 互斥）
    await expect(page.locator('[data-testid="map-3d"]')).toHaveCount(0)

    // 5) 2D 模式下点击城市仍可用
    await page.locator('[data-testid="city-node-nanning"]').click()
    await expect(page.locator('[data-testid="attraction-node-nanning-qingxiushan"]')).toBeVisible({ timeout: 10_000 })

    // 6) 无未捕获异常
    expect(errors).toEqual([])
  })
})
