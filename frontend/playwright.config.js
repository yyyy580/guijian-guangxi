import { defineConfig, devices } from '@playwright/test'

// 7b-1 最小 E2E 骨架：e2e 跑在 Vite dev(5173) 上，/api 由 Vite 代理到后端(8080)。
// webServer 自动拉起前后端（后端强制 stub 模式，避免依赖外部 Key/网络），已启动则直接复用。
export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  expect: {
    timeout: 15_000,
    // P1-8 视觉回归：2% 像素容忍防止 CI 环境微小渲染波动误报
    toHaveScreenshot: { maxDiffPixelRatio: 0.02 },
  },
  // P1-8：截图基线统一存放在 e2e/__screenshots__/，不附加平台/项目后缀
  snapshotPathTemplate: '{testDir}/__screenshots__/{arg}{ext}',
  forbidOnly: !!process.env.CI,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'mvn spring-boot:run',
      cwd: '../backend',
      url: 'http://localhost:8080/api/health',
      timeout: 180_000,
      reuseExistingServer: !process.env.CI,
      env: {
        LLM_PROVIDER: 'stub',
        TTS_PROVIDER: 'stub',
      },
    },
    {
      command: 'npm run dev',
      url: 'http://localhost:5173',
      timeout: 120_000,
      reuseExistingServer: !process.env.CI,
    },
  ],
})
