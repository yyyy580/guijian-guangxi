# ADR-007: CI 五道门禁固化（可选补充）

- 状态：已采纳
- 日期：2026-12-21（阶段 8-1；8-9 增补声明一致性两步）
- 背景：审计 RK-04 与 `docs/阶段7-验收报告.md` 实测：仓库无任何 CI 流水线，typecheck / build / e2e / `mvn test` / 6 个契约脚本全靠本地手工逐条复跑；`mvn test` 长期失败（P0-1，`OpenApiContractTest.controllersMustMatchSpec` 占位断言）与契约脚本盲区（P1-10）无人阻断，`0b904ed` 等改动也缺少统一门禁记录；评审无法从仓库直接看到门禁状态。
- 决策：`63bea4c`（8-1）新增 `.github/workflows/ci.yml`，frontend / backend 两 job 并行：frontend 执行 `npm ci` → `npm run typecheck` → `npm run build` → `npm run e2e`；backend 执行 `mvn -B -ntp test` → `mvn package -DskipTests` → 后台启动 stub 后端（`LLM_PROVIDER/TTS_PROVIDER=stub`）→ 等待 `/api/health` → 6 个契约脚本逐个执行并校验 exit=0 且完整一行为 `PASS`（工作流内用 `curl.exe → curl` 软链适配 ubuntu，未改断言语义）。8-9 `9277edd` 在 frontend job typecheck 后、build 前新增「声明一致性脚本自测（node --test）」（5 用例）与「JS 模块类型声明一致性（declare module ↔ .js 导出）」两步，frontend job 共 15 步。首个全绿 run 为 `50744100777`。
- 替代方案：本地 git hook / 人工门禁清单——未选：不可见、可绕过、评审无法确认；一次性把 ARCHITECTURE_BOUNDARIES 0.4 中规划的所有校验器（ESLint / dependency-cruiser / ArchUnit / Spectral / oasdiff / gitleaks 等）都落地——未选：这些落地物至今未创建，强行声明只会形成「配置存在但从不执行」的假门禁，本阶段只固化能真实运行的门禁。
- 后果：正面：每次 push 自动跑全量门禁，阶段 8/9 每项修复以 CI run 作为验收证据（如 `50748486886` 14 passed、`50793598331` 18 passed、`50817716934` 阶段 9 两 job 全绿）；评审可在 Actions 页面复核。代价与约束：E2E 截图基线绑定 ubuntu-latest 字体渲染，本地 Windows theme-on 差异（ratio≈0.05）不得用于覆盖基线；backend job 不读 `.env`、不注入 `RATE_LIMIT_*`，6 契约脚本始终运行于默认限流阈值（30/10/120/10），演示放宽值只允许在 E2E/webServer 或本地 `.env` 生效；`mvn test` 需保持 8 tests 全过。
- 相关文件：`.github/workflows/ci.yml`、`frontend/playwright.config.js`、`frontend/scripts/check-js-module-declarations.mjs`、`api/contract-tests/*.ps1`、`docs/阶段8-候选清单.md`
