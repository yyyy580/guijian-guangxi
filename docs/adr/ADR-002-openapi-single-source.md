# ADR-002: 契约以 api/openapi.yaml 为唯一来源，而非从代码生成

- 状态：已采纳
- 日期：2026-12-21（阶段 2 契约先行；7d-2c CT-10 收口）
- 背景：审计 P0-3 记录文档与实现至少 7 处事实偏差：① 2D 降级不存在（P0-1）；② README 指向不存在的 `docs/`（实际 `相关文档/`）；③ 技术文档写 `LlmProvider` 接口（实际 `LlmAdapter`）；④ 写 `attractions.json`（实际 9 个分文件）；⑤ 写 `geo/` 含四城区县（实际在 `geojson/`）；⑥ `ScreenView` 页脚仍写 BLOOM（已移除）；⑦ draw call README 写 44、自检报告写 23。旧后端 `AiController` / `RagService` / `TravelPlanAgent` / `ChatSessionService` 与前端手写契约互相对不上，接口形态没有单一权威来源。
- 决策：契约先行：`4aa8cfa` 将 `api/openapi.yaml`（710 行、11 条 operation、封闭 12 码 `ErrorEnvelope`、SSE 事件集、x-rate-limit）与 6 个契约脚本（`api/contract-tests/*.ps1`）入库，并新增 `OpenApiContractTest`（8 tests：11 operation、白名单仅 session/health、每 operation 限流、SSE 事件集、12 错误码、chat 用 question 不用 sessionId、session 500、CT-10 路由对齐）；`58afea3` 接入 `openapi-typescript`（`npm run gen:api` → `frontend/src/types/api.gen.ts`）与 `vue-tsc`；`939f546`（7d-2c）把 CT-10 占位断言 `fail("阶段 3 前 Controller 尚未迁移…")` 替换为真实「Controller 实际映射 ↔ spec 端点」双向比对，并补 `StubLlmAdapter` delta 后故障注入验证 SSE 降级；`63bea4c` 把 6 个契约脚本 + `mvn test` 接入 CI backend job。
- 替代方案：从 Controller 注解/代码反向生成 OpenAPI（springdoc 等）——未选：反向生成只能描述既有实现，失去对实现与错误码封闭集合的约束力，也与「文档偏差会被评审扣分」的教训冲突；只靠文档约定人工同步——未选：P0-3 已证明会漂移，且阶段 8-9 仍发现 JS 导出与声明漂移（P1-6），需机械校验补齐。规划中的 Spectral / oasdiff 校验器未落地，本阶段以 JUnit 契约测试 + 6 脚本 + CI 承担。
- 后果：正面：路由/错误码/SSE 事件有唯一权威来源，CT-10 双向失败信息可定位缺失与多余端点；前端类型可从契约生成。代价与约束：改接口必须先改 `api/openapi.yaml` 并同步 `api.gen.ts`、`OpenApiContractTest`、6 个契约脚本与 E2E；契约外文档（README/技术文档）仍需人工回扫（7d-1 `29ed208`、7d-2b `f9d09b6`），阶段 8-9 再以 `check-js-module-declarations.mjs`（`9277edd`）防 JS 声明漂移。
- 相关文件：`api/openapi.yaml`、`api/contract-tests/*.ps1`、`backend/src/test/java/com/guijian/guangxi/contract/OpenApiContractTest.java`、`frontend/package.json`（`gen:api`）、`frontend/src/types/api.gen.ts`、`docs/阶段7-验收报告.md`
