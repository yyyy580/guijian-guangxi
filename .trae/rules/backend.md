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
