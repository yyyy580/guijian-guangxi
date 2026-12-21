import {
  createSeededTest,
  expect,
  COPY,
  openHome,
  openChat,
  sendChat,
} from './helpers.js'

const test = createSeededTest(1)

test.describe('组3 · 文案回归（P1-5 扩面）', () => {
  test('E2E-CONTENT-01 content-error：中断 /api/cities 与 HTTP 500 均显示 C-11 固定文案（保护 P1-2）', async ({ appContext, appPage }) => {
    // 1) 网络中断 → TypeError(Failed to fetch) 必须映射为 C-11
    await appPage.route('**/api/cities', (route) => route.abort('failed'))
    await appPage.goto('/')
    const error = appPage.getByTestId('content-error')
    await expect(error).toHaveCount(1)
    await expect(error).toBeVisible()
    await expect(error).toHaveText(COPY.C11)
    await expect(error).not.toContainText('Failed to fetch')

    // 2) HTTP 500 错误信封 → HttpError 同样映射为 C-11（不透传服务端 message）
    const page500 = await appContext.newPage()
    await page500.route('**/api/cities', (route) => route.fulfill({
      status: 500,
      contentType: 'application/json',
      body: JSON.stringify({ code: 'INTERNAL_ERROR', message: '服务内部错误，请稍后重试。', requestId: 'e2e-content' }),
    }))
    await page500.goto('/')
    const error500 = page500.getByTestId('content-error')
    await expect(error500).toHaveCount(1)
    await expect(error500).toBeVisible()
    await expect(error500).toHaveText(COPY.C11)
  })

  test('E2E-NETWORK-01 network-error：中断 /api/chat → network-error=1 文案 C-12 且 content-error=0', async ({ appPage }) => {
    await openHome(appPage, { mockAttractions: true })
    await expect(appPage.getByTestId('content-error')).toHaveCount(0)
    await openChat(appPage)

    await appPage.route('**/api/chat', (route) => route.abort('failed'))
    await sendChat(appPage, '你好')

    const toast = appPage.getByTestId('network-error')
    await expect(toast).toHaveCount(1)
    await expect(toast).toBeVisible()
    await expect(toast).toHaveText(COPY.C12)
    // 两条链路独立：chat 网络异常不触发 content-error，也不误触限流 toast
    await expect(appPage.getByTestId('content-error')).toHaveCount(0)
    await expect(appPage.getByTestId('rate-limit-toast')).toHaveCount(0)
    // toast 4 秒自动消失
    await expect(toast).toHaveCount(0, { timeout: 8_000 })
  })
})
