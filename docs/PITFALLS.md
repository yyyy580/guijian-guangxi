# PITFALLS：重构前旧系统缺陷与 7c/8-x 新坑复盘

> 阶段 10 沉淀（2026-12-21）。每一条均为「旧系统症状 → 根因 → 新架构哪条规则防复发 → 证据（commit / CI run）」，事实来源为审计报告（2026-12-08）、`docs/阶段7-验收报告.md`、`docs/阶段8-候选清单.md`、`docs/阶段9-验收报告.md` 与 `git log 0b904ed..HEAD`。

## 一、审计 5 项 P0（旧系统）

### P0-1：2D 降级地图不存在（feature.flags 零读取）

- **旧系统症状**：`feature.flags.js` 声明 `map3D` / `map2DFallback` 均为 `true`，但全仓无任何读取方与 2D 组件；README、开发计划、技术文档把「2D SVG 降级」列为创新点与答辩风险预案；答辩机无 WebGL 或上下文丢失时三级漫游主体验全部失效，属「文档承诺 > 实际能力」。（审计 P0-1、P0-3 ①）
- **根因**：README 承诺功能但代码无实现，文档与代码脱节，且没有回归用例/视觉证据约束；功能开关只写不读成为死开关。
- **新架构防复发**：ADR-002（契约/文档唯一来源，接口与错误码有权威定义）+ ADR-005（2D 降级定为 P0，`MapStageHost`/`CityMap`/`ScreenView` 的 `use2D` + `utils/webgl.js` + `Map2D.vue`/`Screen2D.vue`，`map-3d`/`map-2d` 互斥）+ 8-6 截图基线（视觉等价证明）+ `E2E-2D-01`（`degraded-flows.spec.js`）+ 31 个 testid 矩阵。
- **证据**：`84570ca`（2D 组件与 ink 双门控同批落地）、`6e0e7a1`（7b-2 `webgl-context-lost.spec.js`）、`30110c6`（8-3 `E2E-2D-01`）、`6dbb09a` / `a1cc770`（8-6 视觉基线与对比度），CI run `50748486886` / `50763926573` 全绿。

### P0-2：/api/* 无鉴权无限流无输入上限

- **旧系统症状**：所有 AI 端点无鉴权、无限流、无输入长度/体积上限，单机可无限调用付费模型；旧 `WebConfig`（`4aa8cfa^`）只有 `addCorsMappings`、没有任何 Filter；旧 `AiController` 直接 import `LlmAdapter` / `TravelPlanAgent` / `RagService` 编排业务，旧 `ZhipuLlmAdapter` 请求体未设置 `max_tokens`；SSE 打开前后错误形态不统一。（审计 P0-2、§7.10）
- **根因**：Filter 层缺失，业务逻辑直接调模型且 Controller 承担编排；没有契约/脚本验证 401/429/400/413 行为。
- **新架构防复发**：ADR-004（授权先于能力：四 Filter 固定顺序 Audit 50 → Auth 100 → RateLimit 200 → InputValidation 300，`FilterRegistrationBean` 显式注册，白名单仅 `/api/session`、`/api/health`）+ `OpenApiContractTest` 8 tests + 6 个契约脚本（6/6 PASS）+ CI backend job；旧链路归档 `legacy/` 并由 `@ComponentScan(excludeFilters=…)` 排除。
- **证据**：`4aa8cfa`（四 Filter + LlmRouter/Adapter 分层 + 6 契约脚本 + openapi.yaml）、`939f546`（7d-2c 真实 CT-10 断言 + SSE 降级注入）、`63bea4c`（8-1 CI backend job），CI run `50744100777` 全绿；阶段 9-1 `37a892d` 新增 `X-Demo-Token` 时保持四 Filter 不变。

### P0-3：文档与代码 7 处事实偏差

- **旧系统症状**：审计 P0-3 列出 7 处：① 2D 降级不存在；② README 指向不存在的 `docs/`（实际 `相关文档/`）；③ 技术文档写 `LlmProvider` 接口（实际 `LlmAdapter`）；④ 写 `attractions.json`（实际 9 个分文件）；⑤ 写 `geo/` 含四城区县（实际在 `geojson/`）；⑥ `ScreenView` 页脚仍写 BLOOM（已移除）；⑦ draw call README 写 44、自检报告写 23。此外审计后阶段 8-9 又发现 `js-modules.types.ts` 2 处类型级漂移。
- **根因**：文档没有同步机制，与代码脱节；缺少机械校验阻止声明/实现漂移。
- **新架构防复发**：7d-1 `29ed208` 文档同步（恢复 `docs/` 并同步技术文档/README）+ 7d-2a 分批提交可追溯（`29ed208`…`4aa8cfa` 七个提交，`0b904ed` 混合提交历史保留不重写）+ 声明一致性 CI 脚本（`frontend/scripts/check-js-module-declarations.mjs` + `node --test` 5 用例，接入 frontend job typecheck 之后、build 之前）+ `OpenApiContractTest` 的 CT-10 真实路由断言。
- **证据**：`29ed208`、`635d12f`、`f9d09b6`（`docs/阶段7-验收报告.md` 与 `docs/阶段8-候选清单.md`）、`939f546`、`a6702ae` + `9277edd`（8-9），CI run `50804041409` 全绿；阶段 10 又同步 `ARCHITECTURE_BOUNDARIES.md` 的附录 B/SC-06/SC-07 过时口径。

### P0-4：会话 id 永久缓存导致 AI 失忆

- **旧系统症状**：前端把 `gx_session_id` 永久写入 `localStorage` 且从不失效（旧 `api/ai.js` L7-8、L18）；后端会话是内存 Map，TTL 30 分钟且进程重启即清空。重启后端或间隔超过 30 分钟后前端仍复用旧 id：`history()` 返回空、`append()` 静默丢弃，用户追问时 AI 完全丢失上下文且界面无提示。（审计 P0-4）
- **根因**：前端无会话失效感知，前后端会话生命周期不匹配（`localStorage` 永久 vs 后端 30 分钟 TTL）。
- **新架构防复发**：`frontend/src/services/session.ts`（sessionStorage 三键 `gx_session_id`/`gx_session_token`/`gx_session_expires_at`，带过期时间）+ `frontend/src/services/http.ts`（`preflightSession` 过期预检、401 自动重建并重试 1 次、失败发 `session-rebuild-failed` 事件、文案 C-02/C-03）+ 规则 DA-05/DA-06/DA-07 + `E2E-SESSION-01`（401 重建 toast 与重建失败分支）。
- **证据**：`3496b6c`（services 层收口 `session.ts`/`http.ts`）、`4aa8cfa`（后端 `SessionService` TTL 与 `/api/session`）、`30110c6`（8-3 `E2E-SESSION-01`，`degraded-flows.spec.js`），CI run `50748486886` 全绿。

### P0-5：.env 机制不存在却被文档要求使用

- **旧系统症状**：`.env.example` 要求「复制为 `.env` 并填入 Key」，但后端不加载 `.env`（`pom.xml` 无 dotenv/spring-dotenv 依赖，`application.yml` 只读进程环境变量），照文档操作 Key 不生效；`VIDEO_API_KEY` 全仓无读取方是死变量；`TTS_BASE_URL`/`TTS_MODEL`/`TTS_VOICE` 未在模板列出；无 `DEMO_TOKEN` / CORS 可配 / 限流 env 占位。（审计 P0-5、§1.3、§7.10）
- **根因**：pom.xml 无 dotenv 依赖，只读进程环境变量；模板与 `application.yml` 变量集合不一致，且未被任何自动化校验。
- **新架构防复发**：阶段 9-1 `37a892d` 新增 `io.github.cdimascio:dotenv-java:3.3.0` + `DotenvEnvironmentPostProcessor`（`./.env` → `../.env` → `backend/.env`，最低优先级注入、日志不打印值）+ `app.demo.token=${DEMO_TOKEN:}`（`X-Demo-Token` 常量时间比对，未配置 WARN 并禁用）+ `app.cors.allowed-origins=${APP_CORS_ALLOWED_ORIGINS:http://localhost:5173}` + `RATE_LIMIT_*` 占位（默认值不变）+ `.env.example` 18 变量重写 + `frontend/src/config/env.ts` 类型化；阶段 9-2 `870671c` 一键脚本 `dev.*`/`demo.*`；阶段 9-3 `4bac91f` 全新机器验证 11 步与 README；阶段 10 同步 `ARCHITECTURE_BOUNDARIES.md` SC-06/SC-07/附录 B。
- **证据**：`37a892d`、`870671c`、`4bac91f`、`5d8871d`；全新克隆 `bash scripts/dev.sh` 42s 就绪、无效 Key 降级 SSE `degraded`、正确/错误 `X-Demo-Token` 200/401、CORS 预检 200、SIGINT 释放端口（`docs/阶段9-验收报告.md` §三）；CI run `50817716934` / `50818452867` 全绿。

## 二、7c / 8-x 期间新发现的坑

### 新坑 1：E2E-PLAN-01 CI 偶发失败（8-8，P2-6）

- **症状**：CI frontend job 偶发仅 `E2E-PLAN-01` 失败（`getByTestId('plan-card')` 期望 1 实得 0，15s 轮询 30 次仍为 0，用例耗时 22.7s），backend job 全绿、rerun 即通过；原失败 run `50787919207` attempt 1。8-7 曾误判为 stub 限流窗口波动。
- **根因**：SSE 分片边界 + Vue 响应式竞态——`useChatPanelState.js` 的 `plan()`/`reply()` 先 `messages.value.push(bubble)`，再在 SSE 回调里直接改原始对象 `bubble.plan`/`bubble.text`；当 `delta` 先到触发 `thinking=false` 渲染后，后续分片的 `plan`+`done` 写到非响应式原始对象上不触发更新、`finally streaming=false` 仅重渲染父组件而子组件 `messages` prop 引用未变被跳过，`plan-card` 永不出现。
- **修复与防复发**：`c01c9da` 将 assistant 气泡改为 `reactive({...})`（同时覆盖 `reply()` 的 `sources`/`tools`/`text` 同类竞态），本地用 Node SSE 分片服务确定性复现 `planCards: 0 → 1`；E2E webServer 后端 env 注入演示放宽值 `RATE_LIMIT_PER_IP=1200` 等（不影响生产默认值）；未加 retry、未改断言。
- **证据**：`c01c9da`，CI run `50793598331` attempt 1 与 rerun attempt 2 均 `18 passed`；`docs/阶段8-候选清单.md` P2-6 已关闭记录。

### 新坑 2：checkJs 成本过高（8-9，P1-6）

- **症状/评估**：为校验 `js-modules.types.ts` 12 个 `declare module` 与实际 `.js` 导出引入 checkJs——临时 `tsconfig.checkjs.tmp.json`（`allowJs: true` + `checkJs: true`）跑 `vue-tsc --noEmit` 得 **186 errors / 12 个 JS 文件**（9/12 声明模块 181 个 + 3 个未声明 JS 5 个；`useTts.js` 41、`useGuangxiScreen.js` 40、`useGuangxiMap3d.js` 37、`useCityMap3d.js` 27、`useChatPanelState.js` 12、`useStt.js` 10、`stores/app.js` 8、`useVoice.js` 4、`useNarratorState.js` 2；TS7006 隐式 any 参数 61、TS7005 隐式 any 变量 32、TS2339 属性不存在 29、TS7034 22、TS18049 12 等），含 `GeoJsonObject` vs `GeoJsonData`、`ChatSourceItem` vs `PlanItem`、`VisionResult` 联合收窄等真实类型冲突，需大面积改写 9 个 JS 模块且禁止 any/@ts-ignore 掩盖。
- **根因**：核心模块保留 JS + 环境声明双份维护，`checkJs` 下真实文件优先于 `declare module`，一次性开启把隐式 any 与既有类型缺口全部暴露。
- **决策/防复发**：选方案 A 而非 B——`frontend/scripts/check-js-module-declarations.mjs`（TS AST 比对 declare module 运行时导出与 `.js` 实际导出，含 re-export 源递归校验、声明目标缺失/已迁移 `.ts` 失败，exit 1）+ `node --test` 5 用例 + CI frontend job 两步（`npm run test:scripts`、`npm run check:js-declarations`）；同时修复 2 处声明过宽（`a6702ae`：`normalizeRingWinding` 泛型约束、`ChatSourceItem`/`ChatSource`）；`.js` → `.ts` 迁移列为 P2-7 长期项（`docs/P2-backlog.md`）。
- **证据**：`a6702ae`、`9277edd`、`2be7934`；CI run `50804041409`（head `9277edd`）与 `50804679655`（docs）全绿。

### 新坑 3：`#app button` ID 优先级覆盖组件 scoped 样式（8-4，P1-7）

- **症状**：`ink.css` 的全局 `#app button` / `#app [role='button']` 因 ID 选择器优先级高于组件 scoped 类选择器，在 `inkTheme=true` 时覆盖 `CityMap` / `AttractionView` / `ChatPanel` / `NarratorBox` / `ChatInputBox` 等组件内按钮的水墨样式（7c-4b 验证发现，属 6g 拆层既有问题）。
- **根因**：ink 规则门控只解决「开/关是否生效」，未处理全局规则与 scoped 规则的优先级层级；ID 选择器天然压过类选择器，且此前全局样式未统一降权。
- **修复与防复发**：`26dd8cb` 将 `ink.css` L30/L45–50 的 `#app button` / `[role='button']` 改为 `:where(#app) button` / `:where(#app) [role='button']` 归零优先级（hover/active 同步），新增 L51–60 `html.ink-theme` 前缀的墨块外观补偿规则承接组件 scoped 未声明但依赖基线的 7 类按钮；双主题计算样式复核 true 态恢复按钮圆角/底色/描边、false 态与修复前逐项一致；未用新增 `!important`、未改组件 scoped；同类排查将其余 `#app a`/`.gx-*`/`.ink-*` ID 选择器记录为 P2-5。
- **证据**：`26dd8cb`，CI run `50752256421` 两 job 全绿；`docs/阶段8-候选清单.md` P1-7 关闭记录与 P2-5。
