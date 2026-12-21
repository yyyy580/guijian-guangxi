import {
  createSeededTest,
  expect,
  COPY,
  openHome,
  openChat,
  sendChat,
  enterAttraction,
  sseBody,
  loseWebGLContext,
} from './helpers.js'

const test = createSeededTest(2)

test.describe('组2 · 降级与异常链路（P1-5 扩面）', () => {
  test('E2E-2D-01 2D 降级：首页 contextlost（map-3d=0/map-2d=1/notice=1）与 /screen（screen-2d=1/.stage=0）', async ({ appContext, appPage }) => {
    // 首页 3D → 丢失上下文 → 2D
    await openHome(appPage, { mockAttractions: true })
    await expect(appPage.getByTestId('map-3d')).toHaveCount(1)
    await expect(appPage.getByTestId('map-3d').locator('canvas')).toBeVisible({ timeout: 20_000 })
    await expect(appPage.getByTestId('map-2d')).toHaveCount(0)
    await expect(appPage.getByTestId('fallback-2d-notice')).toHaveCount(0)

    await loseWebGLContext(appPage, '[data-testid="map-3d"]')
    await expect(appPage.getByTestId('map-2d')).toHaveCount(1)
    await expect(appPage.getByTestId('map-2d')).toBeVisible()
    const tag = await appPage.getByTestId('map-2d').evaluate((el) => el.tagName)
    expect(tag).toBe('svg')
    await expect(appPage.getByTestId('map-3d')).toHaveCount(0)
    await expect(appPage.getByTestId('fallback-2d-notice')).toHaveCount(1)
    await expect(appPage.getByTestId('fallback-2d-notice')).toContainText(COPY.C01)
    await expect(appPage.locator('[data-testid^="city-node-"]')).toHaveCount(4)

    // /screen 3D → 丢失上下文 → screen-2d（与 .stage 互斥）
    const screenPage = await appContext.newPage()
    await screenPage.goto('/screen')
    await expect(screenPage.getByTestId('screen-view')).toHaveCount(1)
    await expect(screenPage.locator('.stage')).toHaveCount(1)
    await expect(screenPage.locator('.stage canvas')).toBeVisible({ timeout: 20_000 })
    await expect(screenPage.getByTestId('screen-2d')).toHaveCount(0)

    await loseWebGLContext(screenPage, '.stage')
    await expect(screenPage.getByTestId('screen-2d')).toHaveCount(1)
    await expect(screenPage.getByTestId('screen-2d')).toBeVisible()
    await expect(screenPage.locator('.stage')).toHaveCount(0)
    await expect(screenPage.getByTestId('fallback-2d-notice')).toHaveCount(1)
    await expect(screenPage.getByTestId('screen-view')).toHaveCount(1)
  })

  test('E2E-SESSION-01 会话重建：401 自动重建 toast 出现并自动消失；重建失败 toast', async ({ appPage }) => {
    await openHome(appPage, { mockAttractions: true })
    await openChat(appPage)

    let chatMode = 'rebuilt'
    await appPage.route('**/api/chat', (route) => {
      if (chatMode === 'rebuilt' || chatMode === 'always401') {
        if (chatMode === 'rebuilt') chatMode = 'pass'
        return route.fulfill({
          status: 401,
          contentType: 'application/json',
          body: JSON.stringify({ code: 'SESSION_EXPIRED', message: '会话已过期。', requestId: 'e2e-session' }),
        })
      }
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: sseBody([
          ['delta', { type: 'delta', text: '会话重建后问答已恢复。' }],
          ['done', { type: 'done', degraded: false }],
        ]),
      })
    })

    await sendChat(appPage, '会话重建测试')
    const rebuilt = appPage.getByTestId('session-rebuilt-toast')
    await expect(rebuilt).toHaveCount(1)
    await expect(rebuilt).toBeVisible()
    await expect(rebuilt).toHaveText(COPY.C02)
    await expect(appPage.getByTestId('chat-message-assistant')).toContainText('会话重建后问答已恢复')
    await expect(rebuilt).toHaveCount(0, { timeout: 8_000 })

    // 二次 401 且 /api/session 重建失败 → session-rebuild-failed
    chatMode = 'always401'
    await appPage.route('**/api/session', (route) => route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'INTERNAL_ERROR', message: '服务内部错误，请稍后重试。', requestId: 'e2e-session' }),
    }))
    await sendChat(appPage, '会话重建失败测试')
    const failed = appPage.getByTestId('session-rebuild-failed')
    await expect(failed).toHaveCount(1)
    await expect(failed).toBeVisible()
    await expect(failed).toHaveText(COPY.C03)
    await expect(appPage.getByTestId('session-rebuilt-toast')).toHaveCount(0)
  })

  test('E2E-RATELIMIT-01 限流：/api/chat 返回 429 → rate-limit-toast=1 文案 C-10', async ({ appPage }) => {
    await openHome(appPage, { mockAttractions: true })
    await openChat(appPage)
    await appPage.route('**/api/chat', (route) => route.fulfill({
      status: 429,
      contentType: 'application/json',
      headers: { 'Retry-After': '60' },
      body: JSON.stringify({ code: 'RATE_LIMITED', message: COPY.C10, requestId: 'e2e-rate' }),
    }))

    await sendChat(appPage, '限流测试')
    const toast = appPage.getByTestId('rate-limit-toast')
    await expect(toast).toHaveCount(1)
    await expect(toast).toBeVisible()
    await expect(toast).toHaveText(COPY.C10)
    await expect(appPage.getByTestId('session-rebuilt-toast')).toHaveCount(0)
  })

  test('E2E-AWAKEN-01 唤醒降级：视频挂载 awaken-video=1 → 中断 mp4 → awaken-fallback=1 且 awaken-video=0', async ({ appPage }) => {
    await openHome(appPage)
    await enterAttraction(appPage)
    await expect(appPage.getByTestId('awaken-video')).toHaveCount(0)

    let releaseMp4
    const mp4Gate = new Promise((resolve) => { releaseMp4 = resolve })
    await appPage.route('**/*.mp4', async (route) => {
      await mp4Gate
      await route.abort('failed')
    })

    await appPage.locator('.attraction-view .awaken-btn').click()
    const video = appPage.getByTestId('awaken-video')
    await expect(video).toHaveCount(1)
    await expect(video).toHaveAttribute('src', /\.mp4/)
    await expect(appPage.getByTestId('awaken-fallback')).toHaveCount(0)

    releaseMp4()
    const fallback = appPage.getByTestId('awaken-fallback')
    await expect(fallback).toHaveCount(1)
    await expect(fallback).toBeVisible()
    await expect(fallback).toHaveText(COPY.C08)
    await expect(appPage.getByTestId('awaken-video')).toHaveCount(0)
  })

  test('E2E-MIC-01 麦克风降级：默认 mic-button=1/mic-disabled=0；移除 SpeechRecognition → mic-disabled=1/mic-button=0', async ({ appContext, appPage }) => {
    await openHome(appPage, { mockAttractions: true })
    await openChat(appPage)
    await expect(appPage.getByTestId('mic-button')).toHaveCount(1)
    await expect(appPage.getByTestId('mic-button')).toBeVisible()
    await expect(appPage.getByTestId('mic-button')).toHaveAttribute('title', '语音提问')
    await expect(appPage.getByTestId('mic-disabled')).toHaveCount(0)

    await appContext.addInitScript(() => {
      for (const key of ['SpeechRecognition', 'webkitSpeechRecognition']) {
        try { delete window[key] } catch { /* 忽略 */ }
        let proto = Object.getPrototypeOf(window)
        while (proto) {
          try { delete proto[key] } catch { /* 忽略 */ }
          proto = Object.getPrototypeOf(proto)
        }
      }
    })
    const noSttPage = await appContext.newPage()
    await openHome(noSttPage, { mockAttractions: true })
    await openChat(noSttPage)

    const supported = await noSttPage.evaluate(() => Boolean(window.SpeechRecognition || window.webkitSpeechRecognition))
    expect(supported).toBe(false)
    const disabled = noSttPage.getByTestId('mic-disabled')
    await expect(disabled).toHaveCount(1)
    await expect(disabled).toBeVisible()
    await expect(disabled).toBeDisabled()
    await expect(disabled).toHaveAttribute('title', COPY.C09)
    await expect(noSttPage.getByTestId('mic-button')).toHaveCount(0)
  })
})
