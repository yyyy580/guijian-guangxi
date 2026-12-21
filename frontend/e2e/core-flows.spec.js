import {
  createSeededTest,
  expect,
  COPY,
  openHome,
  openChat,
  sendChat,
  enterAttraction,
  sseBody,
} from './helpers.js'

const test = createSeededTest(2)

test.describe('组1 · 核心链路（P1-5 扩面）', () => {
  test('E2E-CHAT-01 问答链路：发送问题 → assistant 消息 + sources 非空；degraded 横幅出现与重置', async ({ appPage }) => {
    await openHome(appPage, { mockAttractions: true })
    await openChat(appPage)
    await expect(appPage.getByTestId('chat-panel')).toHaveCount(1)
    await expect(appPage.getByTestId('chat-input')).toHaveCount(1)

    const sendBtn = appPage.getByTestId('chat-send')
    await expect(sendBtn).toHaveCount(1)
    await expect(sendBtn).toBeDisabled()

    await sendChat(appPage, '广西有哪些必去的景点？')
    const assistant = appPage.getByTestId('chat-message-assistant')
    await expect(assistant).toHaveCount(1)
    await expect(assistant.first()).toContainText('骨架就绪')
    await expect(appPage.getByTestId('chat-source-item').first()).toBeVisible()
    const sourceCount = await appPage.getByTestId('chat-source-item').count()
    expect(sourceCount).toBeGreaterThan(0)

    // SSE degraded 事件 → degraded-banner 出现；再次 ask() 重置隐藏
    let mockedCalls = 0
    await appPage.route('**/api/chat', (route) => {
      mockedCalls += 1
      if (mockedCalls === 1) {
        return route.fulfill({
          status: 200,
          contentType: 'text/event-stream',
          body: sseBody([
            ['degraded', { type: 'degraded', code: 'LLM_UNAVAILABLE', message: COPY.C04 }],
            ['done', { type: 'done', degraded: true }],
          ]),
        })
      }
      return route.fulfill({
        status: 200,
        contentType: 'text/event-stream',
        body: sseBody([
          ['delta', { type: 'delta', text: '已恢复常规问答。' }],
          ['done', { type: 'done', degraded: false }],
        ]),
      })
    })

    await sendChat(appPage, '离线模式测试')
    const banner = appPage.getByTestId('degraded-banner')
    await expect(banner).toHaveCount(1)
    await expect(banner).toBeVisible()
    await expect(banner).toHaveText(COPY.C04)
    await expect(assistant).toHaveCount(2)

    await sendChat(appPage, '继续提问')
    await expect(banner).toHaveCount(0)
    await expect(assistant).toHaveCount(3)
    await expect(assistant.last()).toContainText('已恢复常规问答。')
  })

  test('E2E-NARRATOR-01 讲解与语音链路：首轮 fallback 即时渲染 tts-mode-local（保护 P1-1）+ 无 speechSynthesis 切字幕', async ({ appPage }) => {
    await openHome(appPage)
    await enterAttraction(appPage)
    await expect(appPage.getByTestId('narrator-box')).toHaveCount(1)
    const playBtn = appPage.getByTestId('narrator-play')
    await expect(playBtn).toHaveCount(1)
    await expect(playBtn).toBeVisible()
    await expect(appPage.getByTestId('tts-mode-local')).toHaveCount(0)
    await expect(appPage.getByTestId('tts-mode-subtitle')).toHaveCount(0)

    await playBtn.click()
    // 首轮 fallback 发生后不停止、不重播，DOM 应立即出现 tts-mode-local（P1-1 回归保护）
    await expect
      .poll(() => appPage.evaluate(() => (window.__gxVoiceFallbackLog || []).length), { timeout: 20_000 })
      .toBeGreaterThan(0)
    const local = appPage.getByTestId('tts-mode-local')
    await expect(local).toHaveCount(1)
    await expect(local).toBeVisible()
    await expect(local).toHaveText(COPY.C06)
    await expect(appPage.getByTestId('tts-mode-subtitle')).toHaveCount(0)

    // 移除 speechSynthesis 后返回城市再重进景点：NarratorBox 重新挂载应切字幕模式
    const removed = await appPage.evaluate(() => {
      try { delete window.speechSynthesis } catch { /* 忽略 */ }
      if ('speechSynthesis' in window) {
        try { delete Object.getPrototypeOf(window).speechSynthesis } catch { /* 忽略 */ }
      }
      return !('speechSynthesis' in window)
    })
    expect(removed).toBe(true)

    await appPage.locator('.attraction-view .back-btn').click()
    const attrNode = appPage.getByTestId('attraction-node-nanning-qingxiushan').first()
    await expect(attrNode).toBeVisible({ timeout: 15_000 })
    await attrNode.click()
    await expect(appPage.getByTestId('attraction-view')).toBeVisible({ timeout: 15_000 })
    const subtitleMode = appPage.getByTestId('tts-mode-subtitle')
    await expect(subtitleMode).toHaveCount(1)
    await expect(subtitleMode).toBeVisible()
    await expect(subtitleMode).toHaveText(COPY.C07)
    await expect(appPage.getByTestId('tts-mode-local')).toHaveCount(0)
  })

  test('E2E-PLAN-01 规划链路：3 天红色主题行程 → plan-card=1 且含 3 个 Day', async ({ appPage }) => {
    await openHome(appPage, { mockAttractions: true })
    await openChat(appPage)
    await sendChat(appPage, '帮我规划3天红色主题行程')

    const planCard = appPage.getByTestId('plan-card')
    await expect(planCard).toHaveCount(1)
    await expect(planCard).toBeVisible()
    await expect(planCard).toContainText('3 天主题行程')
    await expect(planCard.locator('.plan-day')).toHaveCount(3)
    await expect(planCard).toContainText('Day 1')
    await expect(planCard).toContainText('Day 2')
    await expect(planCard).toContainText('Day 3')
    await expect(appPage.getByTestId('chat-message-assistant')).toHaveCount(1)
  })

  test('E2E-VISION-01 识景链路：mock 200 → vision-result=1 且 vision-degraded=0；真实 stub 降级 → vision-degraded=1', async ({ appPage }) => {
    await openHome(appPage, { mockAttractions: true })
    await openChat(appPage)
    const fileInput = appPage.locator('[data-testid="chat-panel"] input[type="file"]')
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      'base64',
    )

    await appPage.route('**/api/vision', (route) => route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ summary: '识景成功：这是一张桂林山水照片。', narrative: null }),
    }))
    await fileInput.setInputFiles({ name: 'verify.png', mimeType: 'image/png', buffer: png })
    const result = appPage.getByTestId('vision-result')
    await expect(result).toHaveCount(1)
    await expect(result).toBeVisible()
    await expect(result).toContainText('识景成功')
    await expect(appPage.getByTestId('vision-degraded')).toHaveCount(0)
    await expect(appPage.getByTestId('chat-message-assistant')).toHaveCount(1)

    // 取消 mock 走真实 stub（不支持 seeImage）→ 200 降级信封
    await appPage.unroute('**/api/vision')
    await fileInput.setInputFiles({ name: 'verify.png', mimeType: 'image/png', buffer: png })
    const degraded = appPage.getByTestId('vision-degraded')
    await expect(degraded).toHaveCount(1)
    await expect(degraded).toBeVisible()
    await expect(degraded).toHaveText(COPY.C05)
    await expect(appPage.getByTestId('chat-message-assistant')).toHaveCount(2)

    // 同条消息二选一：vision-result 消息内不含 vision-degraded，反之亦然
    const msgs = appPage.getByTestId('chat-message-assistant')
    await expect(msgs.filter({ has: appPage.getByTestId('vision-result') }).getByTestId('vision-degraded')).toHaveCount(0)
    await expect(msgs.filter({ has: appPage.getByTestId('vision-degraded') }).getByTestId('vision-result')).toHaveCount(0)
  })

  test('E2E-MAP-01 节点点击链路：省图 city-node → 城市 attraction-node → attraction-view=1 且 map-3d=0', async ({ appPage }) => {
    await openHome(appPage)
    await expect(appPage.getByTestId('map-3d')).toHaveCount(1)
    await expect(appPage.getByTestId('map-2d')).toHaveCount(0)
    await expect(appPage.locator('[data-testid^="city-node-"]')).toHaveCount(4)
    await expect(appPage.getByTestId('city-node-nanning')).toHaveCount(1)

    await appPage.getByTestId('city-node-nanning').click()
    await expect(appPage.getByTestId('attraction-node-nanning-qingxiushan')).toHaveCount(1)
    await expect(appPage.getByTestId('attraction-node-nanning-yuanboyuan')).toHaveCount(1)
    await expect(appPage.getByTestId('attraction-node-nanning-qingxiushan')).toBeVisible()
    await expect(appPage.getByTestId('city-node-nanning')).toHaveCount(0)

    await appPage.getByTestId('attraction-node-nanning-qingxiushan').click()
    await expect(appPage.getByTestId('attraction-view')).toHaveCount(1)
    await expect(appPage.getByTestId('attraction-view')).toBeVisible()
    await expect(appPage.getByTestId('map-3d')).toHaveCount(0)
    await expect(appPage.getByTestId('city-node-nanning')).toHaveCount(0)
  })
})
