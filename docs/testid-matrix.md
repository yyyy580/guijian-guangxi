# data-testid 场景矩阵（阶段 6）

> 生成于 2026-12-18，来源：6a 盘点 + 6e-5 验收

## 表格

| # | testid | 出现条件 | 出现页面/组件 | 期望数量（触发时） | 备注 |
|---|---|---|---|---|---|
| 1 | `app-root` | 始终 | index.html `#app` | 1 | 应用根容器，不随路由变化 |
| 2 | `map-3d` | `use3D === true`（`flags.map3D && isWebGLAvailable() && !useWebGLLost().value`） | MapStageHost `.map-canvas` | 1 | 与 `map-2d` 互斥 |
| 3 | `map-2d` | `use2D === true`（`((!isWebGLAvailable() \|\| !flags.map3D) && flags.map2DFallback) \|\| useWebGLLost().value`） | Map2D 根 `<svg>` | 1 | 与 `map-3d` 互斥，标签名必须为 `svg` |
| 4 | `city-node-{cityId}` | 省图视图且四城数据已加载（3D 仅 `use3D`，2D 仅 `use2D`） | 3D：ThreeMapStage 四城图例 `<button>`；2D：Map2D `<circle>` | 每个 cityId 各 1 | 3D/2D 条件绑定互斥，共 4 城（baise、nanning、beihai、guilin） |
| 5 | `attraction-node-{attractionId}` | 城市视图（CityMap）且该城景点数据已加载（3D 仅 `use3D`，2D 仅 `use2D`） | 3D：CityMap `.spot-list .spot-item`；2D：Map2D `<circle>` | 每个 attractionId 各 1 | 3D/2D 互斥，全站 9 景点按所在城市出现 2~3 个 |
| 6 | `attraction-view` | `store.currentAttraction` 非空（打开景点详情） | AttractionView 根元素 | 1 | 与省图、城市图三选一 |
| 7 | `screen-view` | 访问 `/screen` 路由始终 | ScreenView 根 `.screen-root` | 1 | 3D 与 2D 模式都可见 |
| 8 | `screen-2d` | `/screen` 且 `use2D === true` | Screen2D 根 `<div>` | 1 | 与 3D `.stage` 容器互斥 |
| 9 | `chat-panel` | `flags.ragChat === true` 且位于 `/` 首页 | ChatPanel 根 `.chat-root` | 1 | 全站问答浮窗，不随视图切换销毁 |
| 10 | `chat-input` | ChatPanel 展开（`open === true`） | ChatInputBox 输入框 | 1 | 面板关闭时不渲染 |
| 11 | `chat-send` | ChatPanel 展开 | ChatInputBox 发送按钮 | 1 | streaming 或草稿为空时 disabled |
| 12 | `chat-message-assistant` | ChatPanel 展开且存在 assistant 消息（含思考占位） | ChatMessageList `.msg.assistant` | 每条 assistant 消息 1 个 | 不固定为 1，按消息条数累计 |
| 13 | `chat-source-item` | assistant 消息含非空 `sources` | ChatSourceList 列表项 | 每条来源 1 个 | 数量 0~9，按该消息 sources 长度 |
| 14 | `narrator-box` | 打开景点详情且 `flags.ttsNarrator === true` | AttractionView 内 NarratorBox 根 | 1 | 仅景点详情页存在 |
| 15 | `narrator-play` | 同上（NarratorBox 已挂载） | NarratorBox 播放按钮 | 1 | 与 `narrator-box` 同生命周期 |
| 16 | `tts-mode-local` | 讲解员服务端 TTS 失败已回退本地语音（`getTtsFallbackEvents().length > 0`）且 `speechSynthesis` 可用 | NarratorBox 提示 `<p>` | 1 | 与 `tts-mode-subtitle` 互斥 |
| 17 | `tts-mode-subtitle` | 浏览器不支持 `speechSynthesis` | NarratorBox 提示 `<p>` | 1 | 与 `tts-mode-local` 互斥 |
| 18 | `degraded-banner` | ChatPanel 展开且当前对话收到 SSE `degraded` 事件（chat 或 plan） | ChatPanel `<header>` 下方 | 1 | 新提问 `ask()` 时重置隐藏 |
| 19 | `fallback-2d-notice` | `use2D === true`（Map2D 或 Screen2D 渲染时） | Map2D `<g>`；Screen2D `<p>` | 1 | 同屏仅一处 2D 组件；文案逐字 C-01，不遮挡交互 |
| 20 | `session-rebuilt-toast` | 401 后会话重建成功，`session-rebuilt-toast` 事件派发 | GlobalToast | 1 | 4 秒自动消失；同类型去重；文案 C-02 |
| 21 | `session-rebuild-failed` | 会话预检或重建失败、或第二次 401，`session-rebuild-failed` 事件派发 | GlobalToast | 1 | 4 秒自动消失；文案 C-03 |
| 22 | `rate-limit-toast` | 经 `http.ts` 的请求返回 429，`rate-limit-toast` 事件派发 | GlobalToast | 1 | 4 秒自动消失；文案 C-10；`/api/session` 直连 fetch 暂不覆盖 |
| 23 | `vision-result` | 识景接口成功返回（非 degraded），该条消息 `vision === 'result'` | ChatMessageList 消息内 | 每条成功识景消息 1 个 | 与同条消息的 `vision-degraded` 二选一 |
| 24 | `vision-degraded` | 识景接口降级（`degraded: true`），该条消息 `vision === 'degraded'` | ChatMessageList 消息内 | 每条降级识景消息 1 个 | 与同条消息的 `vision-result` 二选一 |
| 25 | `awaken-video` | 打开景点详情且点击唤醒后视频挂载（`awakened && !videoError`） | AttractionView `<video>` | 1 | 懒加载，初始不存在；失败后卸载 |
| 26 | `awaken-fallback` | 打开景点详情且视频加载/解码失败（`videoError === true`） | AttractionView 提示 `<p>` | 1 | 文案逐字 C-08；失败时 `awakened` 回退 false |
| 27 | `mic-button` | ChatPanel 展开且 `flags.sttInput && sttSupported()` 为真 | ChatInputBox `.p-mic` 按钮 | 1 | 与 `mic-disabled` 互斥（同一按钮动态 testid） |
| 28 | `mic-disabled` | ChatPanel 展开且 `sttOk` 为假（浏览器不支持语音识别），仍受 `flags.sttInput` 门控 | ChatInputBox `.p-mic` 按钮 | 1 | 与 `mic-button` 互斥；disabled；tooltip 逐字 C-09 |
| 29 | `plan-card` | 路线规划 SSE 收到 `plan` 事件且 `m.plan.length > 0` | ChatMessageList `.plan-card` | 每条规划消息 1 个 | `days` 长度等于请求的 days 参数 |
| 30 | `content-error` | 首页 `/` 的 `listCities`/`getAttraction` 加载失败 | HomeView 固定提示 `<div>` | 1 | 文案 C-11；z-index 400 高于首屏遮罩 |
| 31 | `network-error` | 经 `http.ts` 的 fetch 抛出网络异常（首次请求或 401 重试），`network-error` 事件派发 | GlobalToast | 1 | 4 秒自动消失；文案 C-12；`/api/session` 直连 fetch 暂不覆盖 |

## 条件渲染说明
- `degraded-banner`：chat 降级时出现（SSE `degraded` 事件触发，`ask()` 开始新对话时重置隐藏）
- `vision-result` / `vision-degraded`：识景后出现（二选一，按该条消息是否降级决定）
- `plan-card`：plan 事件后出现（收到 `plan` 事件且 days 非空）
- `awaken-fallback`：视频失败时出现（同时 `awaken-video` 卸载）
- toast 类（`session-rebuilt-toast`、`session-rebuild-failed`、`rate-limit-toast`、`network-error`）：事件触发后出现，4 秒后自动消失，同类型重复触发时替换旧项

## E2E 断言口径
- 单页静态计数：**当前场景相关的 testid 数量 = 1，其余 = 0**（不是 31/31 全在）
- 触发场景后：对应 testid **存在且恰好 1 个**
- 互斥对：`map-3d` vs `map-2d`、`city-node-*` 3D 图例 vs 2D circle、`vision-result` vs `vision-degraded`
