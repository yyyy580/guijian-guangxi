# 后端开发规则

> 适用范围：`backend/src/main/java/com/guijian/guangxi/**`。
> 本文件为强制规则，违反即阻断合并。
> 与 `ARCHITECTURE_BOUNDARIES.md` 的差异见根目录 `CONVENTIONS.md` 的“冲突与待裁决”节；差异未裁决前，不得据此判定架构违规。

## 1. 鉴权与限流

- 除鉴权白名单外，所有 `/api/**` 必须经过 `AuthFilter`、`RateLimitFilter`、`InputValidationFilter`、`AuditFilter` 四个过滤器。
- 四个 Filter 统一使用 `FilterRegistrationBean` 注册，`setOrder` 分别为 `AuthFilter=100`、`RateLimitFilter=200`、`InputValidationFilter=300`、`AuditFilter=50`（环绕）。
- 禁止用 `@Component` 让 Spring 自动排序；顺序必须显式声明，且与 `ARCHITECTURE_BOUNDARIES.md` 第 3.1 节逐字一致。
- 鉴权白名单仅两条：`/api/session`（会话创建，本身不能要求 token）、`/api/health`（健康检查，供前端与 E2E 探测）。其余 `/api/**` 全部鉴权，无例外；`/actuator/**` 不经过 `/api/**` 的 Filter 链，由 Spring Actuator 独立管理，不进入 `api/openapi.yaml`。白名单增删必须改 `ARCHITECTURE_BOUNDARIES.md` 并走 CODEOWNERS 审批。
- 不得在 Controller 内自行实现鉴权或限流逻辑。

## 2. Controller 与 Service 分层

- Controller 只做参数接收与响应封装，不包含 LLM 调用逻辑。
- Controller 不得注入或调用 `LlmAdapter`、`ChatClient`、模型 HTTP 客户端、prompt 模板。
- LLM 调用只能出现在 Service 层；Service 负责组装上下文、调用适配器、处理流式回调与降级。
- Controller 不得把未处理的模型异常直接抛给全局异常处理器。

## 3. LLM 请求参数

- 每个 LLM 请求必须显式设置 `max_tokens`。
- `max_tokens` 必须来自配置或 Service 常量，不得依赖 prompt 里的“200字”约束输出长度。
- 禁止出现仅靠“200字”“三百字”等 prompt 文案控制模型输出长度的实现。

## 4. SSE 错误

- 流打开前（AuthFilter/RateLimitFilter/InputValidationFilter 拒绝）：返回 HTTP 状态码 + JSON body `{code, message, requestId}`，不打开 SSE 流。
- 流打开后（模型异常）：发送 `event: error`，data 为 `{code, message, requestId, stage}`，发完立即 close。
- SSE 错误不得落入全局异常处理器；SSE 控制器必须自行捕获并转换为上述响应。

## 5. 历史违反记录（阶段 7~9）

> 阶段 10 复盘追加（2026-12-21）：仅记录有提交/审计证据的违反，无证据的条目不编造。

- **所有 `/api/**` 经过四个过滤器（Auth/RateLimit/InputValidation/Audit）**：曾在阶段 5 前（审计 P0-2，2026-12-08）被违反，违反方式为旧 `WebConfig` 只有 `addCorsMappings`、无任何 Filter，AI 端点无鉴权、无限流、无输入长度/体积上限；修复为 `4aa8cfa` 新增四个 Filter 并以 `FilterRegistrationBean` 固定顺序（Audit 50 / Auth 100 / RateLimit 200 / InputValidation 300，白名单仅 `/api/session`、`/api/health`），`63bea4c` 起 6 个契约脚本 + `mvn test` 纳入 CI backend job（run `50744100777` 全绿）；阶段 9-1 `37a892d` 新增 `X-Demo-Token` 时在 `AuthFilter` 内加通道，未新增第 5 个 Filter。
- **Controller 只做参数接收与响应封装、LLM 调用只出现在 Service/Adapter**：曾在阶段 5 前被违反，违反方式为旧 `AiController` 直接 import `LlmAdapter`/`TravelPlanAgent`/`RagService` 编排 SSE 与规划、并内嵌 `friendly()` 错误翻译；修复为 `4aa8cfa` 新 Controller 薄层（Chat/Plan/Narrate/Vision/Tts 仅接参与封装，LLM 经 `LlmRouter`→`LlmAdapter`），旧链路整体归档 `backend/.../legacy/` 并由 `GuijianApplication` 的 `@ComponentScan(excludeFilters=…)` 排除。
- **每个 LLM 请求显式设置 `max_tokens`**：曾在阶段 5 前被违反，违反方式为旧 `ZhipuLlmAdapter`（归档前）请求体只有 `model`/`stream`/`messages`，未设置 `max_tokens`；修复为 `4aa8cfa` 新 `ZhipuLlmAdapter` 所有 `requestBody`/`streamRequestBody`/`visionRequestBody` 统一写入 `max_tokens`（配置 `app.llm.max-tokens: 512`，来自配置而非 prompt「200字」约束）。
- **SSE 流打开后异常必须终止并给出终态（`degraded` 或 `error`）**：曾在阶段 7 被暴露为验证盲区，违反方式为 `api/contract-tests/test-sse-error-after-open.ps1` 在 stub 上游正常成功时输出 `EXPECTED_FAIL: 上游未触发异常，未进入降级/错误分支`（P1-10，未验证降级分支）；修复为 `939f546`（7d-2c）在 `StubLlmAdapter` 注入 `__STUB_FAIL_AFTER_DELTA__` 故障，脚本实测先收 `delta` 再以 `degraded{degraded:true}` 终止并输出 `PASS`。
- **Service 层直接 `new Adapter`**：未发现明确违反记录（旧 `AiController` 为 import 后经容器依赖调用，未见 `new ZhipuLlmAdapter` 等直接实例化；`legacy/` 已归档不参与扫描），本项不编造违反记录。
