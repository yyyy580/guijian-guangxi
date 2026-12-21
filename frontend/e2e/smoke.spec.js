import { test, expect } from '@playwright/test'

// 7b-1 唯一 smoke：只验证应用骨架能启动并渲染首屏，不做业务链路断言
test.describe('smoke · 应用启动骨架', () => {
  test('首页可打开：标题、根节点、问答浮窗与省图承载层正常渲染', async ({ page }) => {
    const pageErrors = []
    page.on('pageerror', (err) => pageErrors.push(err.message))

    await page.goto('/')

    await expect(page).toHaveTitle('桂见广西')
    await expect(page.getByTestId('app-root')).toBeVisible()
    await expect(page.getByTestId('chat-panel')).toBeVisible()

    // 等待内容加载完成：省图承载层出现，或内容加载失败提示出现（失败时给出明确断言）
    const mapStage = page.locator('[data-testid="map-3d"], [data-testid="map-2d"]')
    await expect(page.locator('[data-testid="map-3d"], [data-testid="map-2d"], [data-testid="content-error"]')).toBeVisible({
      timeout: 30_000,
    })
    await expect(page.getByTestId('content-error')).toHaveCount(0)
    // 支持 WebGL 时渲染 map-3d，否则降级渲染 map-2d，二者必居其一
    await expect(mapStage).toBeVisible()

    expect(pageErrors).toEqual([])
  })
})
