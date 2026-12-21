# ADR-008: E2E 按业务链路组织而非按 testid（可选补充）

- 状态：已采纳
- 日期：2026-12-21（阶段 8-3；8-6 扩充到 18 条）
- 背景：8-3 前 E2E 仅有 `smoke.spec.js` 与 `webgl-context-lost.spec.js` 2 条（7b `6e0e7a1` 落地），`docs/testid-matrix.md` 的 31 个 `data-testid` 与 6 组互斥关系（`map-3d/map-2d`、`tts-mode-local/subtitle`、`mic-button/mic-disabled` 等）均靠一次性脚本抽查，未进仓库（P1-5 / RK-04）；若按 testid 一条用例平铺，每条用例独立加载页面会重复消耗会话/请求配额，容易触碰 stub 后端 IP 级限流（会话 10/60s、请求 120/60s），也无法自然表达降级链路与互斥关系。
- 决策：按业务链路分 3 组落地：`335f016` 组 1 核心链路 5 例（CHAT / NARRATOR / PLAN / VISION / MAP）、`30110c6` 组 2 降级与异常 5 例（2D / SESSION / RATELIMIT / AWAKEN / MIC）、`17ffc66` 组 3 文案回归 2 例（CONTENT C-11 / NETWORK C-12），12 新 + 既有 2 = 14 passed（run `50748486886`），覆盖 `docs/testid-matrix.md` 全部 31 testid 与 6 组互斥关系；`helpers.js` 提供逐字文案 `COPY`、`createSeededTest` 会话池复用（worker 级只签 1~2 个真实会话、用 `addInitScript` 预置 sessionStorage）、`mockAttractionDetails`、`sseBody`、`loseWebGLContext`。8-6 `6dbb09a` 增 2 条视觉回归（双主题四场景 8 张 ubuntu 截图基线）、`a1cc770` 增 2 条对比度断言（WCAG AA 双主题各 7 个目标），E2E 总数 18；8-8 `c01c9da` 修复其中的 `E2E-PLAN-01` 偶发失败（见 `docs/PITFALLS.md` 新坑 1）。
- 替代方案：每个 testid 一条独立用例（31+ 条）——未选：重复初始化拖慢并打爆 IP 限流，且无法断言「A 与 B 互斥」与整条 SSE/降级终态；只做组件单测——未选：前端无 Vitest 基建，且本项目主要风险在真实浏览器（WebGL、SSE、字体渲染）而非纯函数。
- 后果：正面：18 条 E2E 本地约 45~56s、CI 约 2 分钟，覆盖功能、降级、文案、视觉、对比度；作为阶段 8-7 拆组件（8 张截图直接通过）、8-8 修 flake、阶段 9 部署未破坏的回归证明。代价与约束：新增用例必须复用 `createSeededTest` 会话池并控制请求预算；`RATE_LIMIT_*` 仅注入 E2E webServer 后端进程（`playwright.config.js` env），生产 `application.yml` 默认值不改；本地 Windows 的 visual-regression theme-on 存在既知字体渲染差异，跨平台以 CI ubuntu 为准。
- 相关文件：`frontend/e2e/helpers.js`、`frontend/e2e/core-flows.spec.js`、`frontend/e2e/degraded-flows.spec.js`、`frontend/e2e/copy-regression.spec.js`、`frontend/e2e/visual-regression.spec.js`、`frontend/e2e/contrast.spec.js`、`frontend/e2e/__screenshots__/`、`docs/testid-matrix.md`
