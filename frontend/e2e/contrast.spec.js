import {
  createSeededTest,
  expect,
  applyThemeRoute,
  mockAttractionDetails,
  waitForFonts,
} from './helpers.js'
import { readContrastSnapshot, evaluateContrast } from './contrast.js'

/**
 * P1-8：关键元素双主题 WCAG AA 对比度断言（计算样式级，与截图 diff 独立）。
 * 覆盖 8-5 修复过的 /screen 主标题、CityMap slogan/hint/.spot-list h3、.gx-stats-panel，
 * 以及 7c-5 HUD 标题（.stage-title + .stage-sub）回归保护。
 */
const test = createSeededTest(1, { viewport: { width: 1440, height: 900 } })

const TARGETS = {
  hudTitle: { name: '7c-5 HUD 标题', selector: '.stage-title', bgSelectors: ['.stage-hud'] },
  statsPanel: { name: '.gx-stats-panel', selector: '.gx-stats-panel', bgSelectors: ['.gx-stats-panel'] },
  slogan: { name: 'CityMap slogan', selector: '.city-head p', bgSelectors: [] },
  hint: { name: 'CityMap hint', selector: '.hint', bgSelectors: ['.hint'] },
  spotTitle: { name: 'CityMap 景点列表标题', selector: '.spot-list h3', bgSelectors: [] },
  screenTitle: { name: '/screen 主标题', selector: '.hd h1', bgSelectors: [] },
}

async function assertContrast(page, theme, target) {
  const snapshot = await readContrastSnapshot(page, target.selector, target.bgSelectors)
  expect(snapshot, `[theme-${theme}] 未找到对比度检查元素 ${target.selector}`).not.toBeNull()
  const result = evaluateContrast(snapshot)
  const message = [
    `[theme-${theme}] ${target.name} (${target.selector}) 对比度不足：`,
    `color=${result.color}`,
    `background=${result.background}`,
    `effectiveForeground=${result.effectiveForeground}`,
    `layer=${result.layer}`,
    `textShadow=${result.textShadow}`,
    `font=${result.fontSize}px/${result.fontWeight}`,
    `contrast=${result.contrast.toFixed(2)}:1`,
    `threshold=${result.threshold}:1`,
  ].join(' ')
  expect(result.contrast, message).toBeGreaterThanOrEqual(result.threshold)
  return result
}

async function assertTheme(appContext, theme) {
  await applyThemeRoute(appContext, theme)
  const page = await appContext.newPage()
  await mockAttractionDetails(page)
  await page.goto('/')
  await expect(page.locator('[data-testid="map-3d"] canvas')).toBeVisible({ timeout: 30_000 })
  await expect(page.locator('.boot-overlay')).toHaveCount(0, { timeout: 30_000 })
  await expect(page.locator('.gx-stats-panel')).toContainText('FPS', { timeout: 15_000 })
  const hasInk = await page.evaluate(() => document.documentElement.classList.contains('ink-theme'))
  expect(hasInk, `[theme-${theme}] html.ink-theme 状态不符`).toBe(theme === 'on')
  await waitForFonts(page)

  // 首页：7c-5 HUD 标题 + dev-only 性能面板
  await assertContrast(page, theme, TARGETS.hudTitle)
  await assertContrast(page, theme, TARGETS.statsPanel)

  // 城市视图：slogan / hint / 景点列表标题
  await page.getByTestId('city-node-nanning').first().click()
  await expect(page.locator('.spot-list h3')).toBeVisible({ timeout: 15_000 })
  await waitForFonts(page)
  await assertContrast(page, theme, TARGETS.slogan)
  await assertContrast(page, theme, TARGETS.hint)
  await assertContrast(page, theme, TARGETS.spotTitle)

  // 数据大屏：主标题（26px/700 → 大字号阈值 3.0）
  await page.goto('/screen')
  await expect(page.getByTestId('screen-view')).toBeVisible({ timeout: 15_000 })
  await expect(page.locator('.hd h1')).toBeVisible({ timeout: 15_000 })
  await waitForFonts(page)
  await assertContrast(page, theme, TARGETS.screenTitle)
}

test.describe('对比度断言 · WCAG AA（P1-8）', () => {
  test('theme-on：/screen 主标题 / CityMap slogan·hint·景点标题 / .gx-stats-panel / HUD 标题', async ({ appContext }) => {
    await assertTheme(appContext, 'on')
  })

  test('theme-off：/screen 主标题 / CityMap slogan·hint·景点标题 / .gx-stats-panel / HUD 标题', async ({ appContext }) => {
    await assertTheme(appContext, 'off')
  })
})
