import {
  createSeededTest,
  expect,
  applyThemeRoute,
  addRafTracker,
  waitRafElapsed,
  freezeRaf,
  unfreezeRaf,
  waitForFonts,
  waitImageLoaded,
} from './helpers.js'

// P1-8：双主题四场景截图基线（1440×900，与实际留档 8-4/8-5 截图尺寸一致）
// 每个 theme 一条用例内按 首页→城市→景点→大屏 顺序截 4 张，共用 1 个真实会话，
// 避免 8 次独立页面加载触发 stub 后端 IP 级限流（会话 10/60s、请求 120/60s）。
const test = createSeededTest(1, { viewport: { width: 1440, height: 900 } })

// 同文件 theme-on / theme-off 两次加载复用同一 worker 进程内缓存的内容响应（景点详情/geojson），
// 保持真实 stub 内容不变的同时减少约一半后端请求，避免叠加既有 14 条用例触发 IP 级限流（120/60s）。
const contentCache = new Map()
async function cacheContentRoutes(context) {
  const handler = async (route) => {
    const key = new URL(route.request().url()).pathname
    if (contentCache.has(key)) {
      return route.fulfill(contentCache.get(key))
    }
    const response = await route.fetch()
    const entry = {
      status: response.status(),
      contentType: response.headers()['content-type'] ?? 'application/json',
      body: await response.text(),
    }
    if (response.ok()) contentCache.set(key, entry)
    return route.fulfill(entry)
  }
  await context.route('**/api/attractions/*', handler)
  await context.route('**/api/geojson/*', handler)
}

// 截图选项：禁用 CSS 动画/过渡；2% 像素容忍
const SHOT = {
  animations: 'disabled',
  maxDiffPixelRatio: 0.02,
}

// dev-only 性能面板含实时变化的 FPS 数字（每次运行可能不同），截图像素基线中隐藏，
// 其可读性由 contrast.spec.js 的计算样式对比度断言单独覆盖
async function hideStatsPanel(page) {
  await page.addStyleTag({ content: '.gx-stats-panel{visibility:hidden !important}' })
}

async function openThemedPage(appContext, theme) {
  await applyThemeRoute(appContext, theme)
  await cacheContentRoutes(appContext)
  await addRafTracker(appContext)
  const page = await appContext.newPage()
  await page.goto('/')
  await expect(page.locator('[data-testid="map-3d"]')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('[data-testid="map-3d"] canvas')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('.boot-overlay')).toHaveCount(0, { timeout: 30_000 })
  const hasInk = await page.evaluate(() => document.documentElement.classList.contains('ink-theme'))
  expect(hasInk, `theme-${theme} 期望 html.ink-theme=${theme === 'on'}`).toBe(theme === 'on')
  await waitForFonts(page)
  await hideStatsPanel(page)
  return page
}

async function runFourScenes(appContext, theme) {
  const page = await openThemedPage(appContext, theme)

  // 1) 首页省图：等待 rAF 动画时钟推进覆盖 3D 入场（约 1.8s）后冻结，停在确定帧
  await waitRafElapsed(page, 2600)
  await freezeRaf(page)
  await expect(page).toHaveScreenshot(`home-theme-${theme}.png`, SHOT)
  await unfreezeRaf(page)

  // 2) 城市视图（南宁）：真实 UI 点击进入，等待城市 3D 画布 + 背景图加载 + 渲染稳定
  await page.getByTestId('city-node-nanning').first().click()
  await expect(page.getByTestId('attraction-node-nanning-qingxiushan').first()).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.city-map .map-canvas canvas')).toBeVisible({ timeout: 20_000 })
  await waitImageLoaded(page, '/city-bg/nanning.jpg')
  await waitForFonts(page)
  await waitRafElapsed(page, 1200)
  await freezeRaf(page)
  await expect(page).toHaveScreenshot(`city-theme-${theme}.png`, SHOT)
  await unfreezeRaf(page)

  // 3) 景点视图（青秀山）：截图态直接切换 store（与正常点击同一 AttractionView 结果；
  //    flyTransition 的 GSAP 镜头动画依赖连续 rAF，在已冻结/恢复过的截图会话里不可靠，
  //    正常点击链路已由 E2E-MAP-01 / E2E-NARRATOR-01 覆盖）
  await unfreezeRaf(page)
  await page.evaluate(() => {
    const store = window.__store
    store.openAttraction(store.attractions['nanning-qingxiushan'])
  })
  await expect(page.getByTestId('attraction-view')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.bg-img.loaded')).toHaveCount(1, { timeout: 15_000 })
  await waitForFonts(page)
  await freezeRaf(page)
  await expect(page).toHaveScreenshot(`attraction-theme-${theme}.png`, SHOT)

  // 4) 数据大屏：新导航页面，等待 3D 画布 + 入场动画（约 1.8s）完成后冻结
  await page.goto('/screen')
  await expect(page.getByTestId('screen-view')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.stage canvas')).toBeVisible({ timeout: 20_000 })
  await waitForFonts(page)
  await hideStatsPanel(page)
  await waitRafElapsed(page, 2600)
  await freezeRaf(page)
  await expect(page).toHaveScreenshot(`screen-theme-${theme}.png`, SHOT)
}

test.describe('视觉回归 · 双主题四场景截图基线（P1-8）', () => {
  test('theme-on：首页省图 / 城市视图 / 景点视图 / 数据大屏', async ({ appContext }) => {
    await runFourScenes(appContext, 'on')
  })

  test('theme-off：首页省图 / 城市视图 / 景点视图 / 数据大屏', async ({ appContext }) => {
    await runFourScenes(appContext, 'off')
  })
})
