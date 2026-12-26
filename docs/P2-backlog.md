# P2 Backlog（阶段 10 归档）

> 归档日期：2026-12-21（2026-12-26 国赛文档同步更新：P2-4 文档整理项已关闭，剩余 5 项待办）。来源：`docs/阶段8-候选清单.md` P2 表（P2-6 已在 8-8 关闭，保留于候选清单作历史记录）。阶段 10 只做文档归档，未处理任何 P2 项；P2-4 于 2026-12-26 通过技术文档 v2.0 重写关闭。

| 编号 | 问题 | 来源 | 建议方案 | 优先级 | 是否适合赛后处理 |
|---|---|---|---|---|---|
| P2-1 | `frontend/src/components/InkFrame.vue` 未被任何视图引用（全仓仅组件自身注释），为阶段 6 拆层后遗留死代码 | 7d-2b 新发现（7d-1 README 同步时核对） | 清理该组件，或在后续阶段正式接入作为统一容器；清理前需确认无样式/文档引用 | 低 | 是（赛后清理，零风险） |
| P2-2 | `backend/src/main/java/com/guijian/guangxi/legacy/` 旧 AI 链路（AiController / RagService / ToolRegistry / TravelPlanAgent / ChatSessionService）归档未启用，与现行简化链路并存；README / 技术文档 §9 已注明未启用 | 7d-1 文档同步发现 / 7d-2b 确认 | 决策：恢复接入（需同步测试与契约 `api/openapi.yaml`）或删除归档并清理引用，同步 README / 技术文档 / CONVENTIONS；删除前需评估历史可追溯性 | 中 | 是（建议赛后再做，避免影响已验收的简化链路） |
| P2-3 | 6 个契约脚本无统一运行入口 / 文档命令，且位于 `api/contract-tests/`（中文路径下直接 `-File` 需注意编码），7d-2b 曾因中文路径乱码失败一次 | 7d-2b 任务 C 实操发现 | 增加统一 runner（如 `api/contract-tests/run-all.ps1`）并在 README 写明运行命令与前置（stub 后端 :8080）；CI 现有循环可复用该 runner | 低 | 是（赛后补齐，CI 已自动执行 6 脚本） |
| P2-4 | `docs/技术文档.md` 阶段 2 历史章节（§5.5~§5.7）与 §9 最新口径并存（已加同步说明，但篇幅冗余） | 7d-1 同步遗留 / 7d-2b 复核 | **已关闭（2026-12-26 国赛文档同步）**：`docs/技术文档.md` v2.0 已整体重写，历史设计压缩为演进说明，正文统一为当前实现口径；同步 `相关文档/技术文档.*` 与项目介绍文档 | 低 | 否（已完成） |
| P2-5 | `frontend/src/styles/ink.css` 其余 `#app` ID 选择器潜在优先级记录（8-4 P1-7 同类排查）：`#app a`（L30，`backdrop-filter:none !important`）、`#app,#app *`（L28–29，字体 / `text-shadow` / `box-shadow:none !important`）、`#app .ink-*` 装饰显隐（L72–78）、`#app .gx-*` 3D CSS2D 标牌（L81–86）仍带 ID 前缀；当前无组件 scoped `a` 规则（组件内 `<a>` 0 处）、`.gx-*`/`.ink-*` 无 scoped 冲突，无可见回归 | 8-4 盘点（P1-7 同类排查） | 后续涉及 `a` / `.gx-*` / `.ink-*` 样式改动时改为 `:where(#app)` 或语义类选择器；本轮（8-4）仅修 `button`/`[role='button']`，不改其余规则 | 低 | 是（潜在风险，随样式改动顺带处理） |
| P2-7 | `.js` → `.ts` 渐进迁移长期项（8-9 P1-6 备选方案 D）：12 个 JS 模块（`utils/webgl.js`、`config/feature.flags.js`、`stores/app.js`、9 个 composables）仍为 JS + `frontend/src/types/js-modules.types.ts` 环境声明双份维护；**与 8-9 checkJs 评估结论关联：开启 `checkJs` 实测 186 errors / 12 个 JS 文件（9/12 声明模块 181 个 + 3 个未声明 JS 5 个，含 61 个隐式 any 参数、32 个隐式 any 变量、29 个属性不存在与 `GeoJsonObject`/`GeoJsonData`、`ChatSourceItem`/`PlanItem`、`VisionResult` 联合收窄等真实类型冲突），当前阶段成本过高，暂以声明一致性脚本防导出名漂移** | 8-9 任务 B 实测（checkJs 186 errors） | 逐模块迁移为 `.ts` 并同步删除对应 `declare module` 块（R-04 后续路径；残留声明块会被 `frontend/scripts/check-js-module-declarations.mjs` 报错）；建议顺序：先低冲突的 `utils/webgl.js`、`config/feature.flags.js`、`composables/useAttractionState.js`，后 three 编排类 composables（需先解决 `getGeoJson` 返回 `GeoJsonObject` vs `GeoJsonData` 的类型缺口） | 中（长期项） | 是（长期项，建议赛后按模块渐进迁移；每迁一个模块跑 `npm run typecheck` + `npm run check:js-declarations` + `npm run e2e`） |

## 说明

- 阶段 8 已关闭的 P2-6（`E2E-PLAN-01` SSE 分片 + Vue 响应式竞态，`c01c9da`）为历史记录，不在待办内；其复盘见 `docs/PITFALLS.md` 新坑 1。
- 阶段 9 新增的公网部署待办（服务器/HTTPS 反代/域名/有效 Key/限流调参）见 `docs/阶段9-验收报告.md` §六，不属于 P2 代码项。
- 当前 P0=0、P1=0；本 backlog 剩 5 项待办（P2-1、P2-2、P2-3、P2-5、P2-7；P2-4 已于 2026-12-26 关闭），均适合赛后处理，不阻塞国赛提交。
