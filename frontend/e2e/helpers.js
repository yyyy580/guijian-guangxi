import { test as base, expect } from '@playwright/test'

export { expect }

/** 用户文案 C-01 ~ C-12（逐字对齐 ARCHITECTURE_BOUNDARIES.md 附录 C.2） */
export const COPY = {
  C01: '当前浏览器不支持 3D，已切换为 2D 地图；AI 问答与语音讲解不受影响。',
  C02: '会话已过期，已自动重建，请继续提问。',
  C03: '会话重建失败，请刷新页面重试。',
  C04: 'AI 服务暂时不可用，已切换至离线讲解模式。',
  C05: '识景服务暂时不可用，请稍后重试；你仍可查看景点图文介绍或直接向 AI 提问。',
  C06: '本地语音',
  C07: '语音暂不可用，已切换为字幕模式。',
  C08: '视频暂不可用，已为你保留静景。',
  C09: '当前浏览器不支持语音输入，请使用键盘输入。',
  C10: '请求过于频繁，请稍后再试。',
  C11: '内容加载失败，请刷新重试。',
  C12: '网络连接中断，请检查网络后重试。',
}

/**
 * 会话夹具：stub 后端 RateLimitFilter 对单 IP 有「每 60s 最多 10 次 POST /api/session」与
 * 「每 60s 最多 120 次请求」限制。每个 spec 文件（独立 worker）只创建 1~2 个真实会话，
 * 测试通过 addInitScript 预置 sessionStorage 复用，避免并行用例把 429 限流当成功能失败。
 * 会话本身仍是后端 SessionService 签发的真实 token（30 分钟 TTL）。
 */
async function createSessionTokens(count) {
  const sessions = []
  for (let i = 0; i < count; i += 1) {
    const res = await fetch('http://localhost:8080/api/session', { method: 'POST' })
    if (!res.ok) {
      throw new Error(`创建 E2E 会话失败：HTTP ${res.status()} ${await res.text()}`)
    }
    sessions.push(await res.json())
  }
  return sessions
}

export function createSeededTest(sessionCount, contextOptions = {}) {
  let cursor = 0
  return base.extend({
    sessionPool: [async ({}, use) => {
      await use(await createSessionTokens(sessionCount))
    }, { scope: 'worker' }],

    appContext: async ({ browser, sessionPool }, use) => {
      const session = sessionPool[cursor % sessionPool.length]
      cursor += 1
      const context = await browser.newContext(contextOptions)
      await context.addInitScript((s) => {
        try {
          sessionStorage.setItem('gx_session_id', s.sessionId)
          sessionStorage.setItem('gx_session_token', s.sessionToken)
          sessionStorage.setItem('gx_session_expires_at', s.expiresAt)
        } catch {
          // about:blank 等无源页面忽略
        }
      }, session)
      await use(context)
      await context.close()
    },

    appPage: async ({ appContext }, use) => {
      const page = await appContext.newPage()
      await use(page)
    },
  })
}

/**
 * 非景点链路（问答/规划/识景/会话/限流/麦克风等）只需要首页完成 boot，
 * 用 route mock 掉 9 条景点详情请求，避免重复请求触碰后端限流；
 * 城市清单与广西 geojson 仍走真实 stub 后端。
 */
export async function mockAttractionDetails(page) {
  await page.route('**/api/attractions/*', (route) => {
    const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop() ?? 'attraction')
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        id,
        name: id,
        cityId: 'nanning',
        coord: [108.3, 22.8],
        summary: '',
        narrative: { geo: '', legend: '', history: '', extended: '' },
        assets: {},
      }),
    })
  })
}

/** 打开首页并等待省图（3D/2D）与首屏 boot 遮罩完成 */
export async function openHome(page, { mockAttractions = false } = {}) {
  if (mockAttractions) await mockAttractionDetails(page)
  await page.goto('/')
  await expect(page.locator('[data-testid="map-3d"], [data-testid="map-2d"]')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('content-error')).toHaveCount(0)
  await expect(page.locator('.boot-overlay')).toHaveCount(0, { timeout: 30_000 })
}

/** 展开首页问答浮窗 */
export async function openChat(page) {
  await expect(page.getByTestId('chat-panel')).toBeVisible()
  await page.locator('[data-testid="chat-panel"] .fab').click()
  await expect(page.getByTestId('chat-input')).toBeVisible()
  await expect(page.getByTestId('chat-send')).toBeVisible()
}

/** 填词并发送（send 按钮需从 disabled 变为 enabled，间接等待上一轮流结束） */
export async function sendChat(page, text) {
  await page.getByTestId('chat-input').fill(text)
  const send = page.getByTestId('chat-send')
  await expect(send).toBeEnabled()
  await send.click()
}

/** 省图点击城市 → 城市视图点击景点 → 进入景点详情 */
export async function enterAttraction(page, cityId = 'nanning', attractionId = 'nanning-qingxiushan') {
  const cityNode = page.getByTestId(`city-node-${cityId}`).first()
  await expect(cityNode).toBeVisible({ timeout: 30_000 })
  await cityNode.click()
  const attrNode = page.getByTestId(`attraction-node-${attractionId}`).first()
  await expect(attrNode).toBeVisible({ timeout: 15_000 })
  await attrNode.click()
  await expect(page.getByTestId('attraction-view')).toBeVisible({ timeout: 15_000 })
}

/** 组装 text/event-stream 响应体 */
export function sseBody(events) {
  return events.map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join('')
}

/** 触发 WebGL 上下文丢失（与 webgl-context-lost 既有用例同法） */
export async function loseWebGLContext(page, selector) {
  const result = await page.evaluate((sel) => {
    const container = document.querySelector(sel)
    const canvas = container?.querySelector('canvas') || container
    if (!canvas) return { ok: false, reason: 'no canvas' }
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl')
    if (!gl) return { ok: false, reason: 'no gl context' }
    const ext = gl.getExtension('WEBGL_lose_context')
    if (!ext) return { ok: false, reason: 'no WEBGL_lose_context extension' }
    ext.loseContext()
    return { ok: true }
  }, selector)
  expect(result.ok, JSON.stringify(result)).toBe(true)
}

/**
 * theme-off 截图/断言：网络层把 feature.flags.js 的 inkTheme:true 替换为 false，
 * 不改磁盘源码（复用 7c-5 / 8-5 口径）；inkTheme=true 无需任何处理。
 */
export async function applyThemeRoute(context, theme) {
  if (theme !== 'off') return
  await context.route('**/src/config/feature.flags.js*', async (route) => {
    const response = await route.fetch()
    const text = await response.text()
    await route.fulfill({ response, body: text.replace(/inkTheme:\s*true/, 'inkTheme: false') })
  })
}

/**
 * 视觉回归防抖：统计 requestAnimationFrame 的真实推进时间，并提供「冻结」能力。
 * 3D 渲染循环 / GSAP 入场动画都跑在 rAF 上，无法靠 CSS animations:'disabled' 停止；
 * 截图前用条件等待（rAF 推进满指定毫秒，覆盖入场动画时长）后冻结 rAF，使画布停在确定帧。
 */
export async function addRafTracker(context) {
  await context.addInitScript(() => {
    const state = { frames: 0, elapsed: 0, last: 0, frozen: false }
    window.__gxRafState = state
    const origRaf = window.requestAnimationFrame.bind(window)
    window.requestAnimationFrame = (cb) => {
      if (state.frozen) return 0
      return origRaf((ts) => {
        if (state.last > 0) state.elapsed += Math.max(0, ts - state.last)
        state.last = ts
        state.frames += 1
        cb(ts)
      })
    }
    window.__gxFreezeRaf = () => new Promise((resolve) => {
      origRaf(() => {
        state.frozen = true
        origRaf(() => resolve(true))
      })
    })
    window.__gxUnfreezeRaf = () => { state.frozen = false }
  })
}

/** 条件等待：等待页面的 rAF 动画时钟真实推进至少 ms 毫秒（非固定 sleep） */
export async function waitRafElapsed(page, ms) {
  const base = await page.evaluate(() => (window.__gxRafState ? window.__gxRafState.elapsed : 0))
  await page.waitForFunction(
    (target) => Boolean(window.__gxRafState) && window.__gxRafState.elapsed >= target,
    base + ms,
    { timeout: 30_000 },
  )
}

export async function freezeRaf(page) {
  await page.evaluate(() => window.__gxFreezeRaf())
}

export async function unfreezeRaf(page) {
  await page.evaluate(() => window.__gxUnfreezeRaf())
}

export async function waitForFonts(page) {
  await page.evaluate(() => document.fonts.ready.then(() => true))
}

/** 条件等待指定图片资源加载完成（城市背景等 CSS 背景图不阻塞 load 事件） */
export async function waitImageLoaded(page, url) {
  await page.evaluate((src) => new Promise((resolve) => {
    const img = new Image()
    img.onload = () => resolve(true)
    img.onerror = () => resolve(true)
    img.src = src
    if (img.complete) resolve(true)
  }), url)
}
