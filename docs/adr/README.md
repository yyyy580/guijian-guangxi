# 架构决策记录（ADR）索引

> 阶段 10 复盘沉淀（2026-12-21）。每条 ADR 的决策日期依据提交历史（`git log --oneline 0b904ed..HEAD`）与审计报告（2026-12-08），结论以仓库实际代码与 CI 记录为准。

| 编号 | 标题 | 状态 | 关键引用 commit |
|---|---|---|---|
| [ADR-001](ADR-001-frontend-three-layer.md) | 前端采用 views→composables→services 三层，而非组件直接调 API | 已采纳 | `3496b6c` / `84570ca` / `9660297` / `fb4108e` / `c3b0b83` / `221801b` |
| [ADR-002](ADR-002-openapi-single-source.md) | 契约以 api/openapi.yaml 为唯一来源，而非从代码生成 | 已采纳 | `4aa8cfa` / `58afea3` / `939f546` / `63bea4c` |
| [ADR-003](ADR-003-maprenderer-factory.md) | 3D 渲染收敛到 MapRenderer 工厂，而非三个独立管线 | 已采纳 | `3496b6c` / `635d12f` |
| [ADR-004](ADR-004-auth-before-capability.md) | 授权先于能力——鉴权/限流/校验在 Filter 层，不在 Service 层 | 已采纳 | `4aa8cfa` / `63bea4c`（run `50744100777`） |
| [ADR-005](ADR-005-2d-fallback-is-p0.md) | 2D 降级是 P0 而非 P2 | 已采纳 | `84570ca` / `6e0e7a1` / `30110c6` / `6dbb09a` / `a1cc770` |
| [ADR-006](ADR-006-inktheme-dual-gating.md) | inkTheme 双门控（变量门控 + 规则门控）而非单一变量门控 | 已采纳 | `84570ca` / `0b904ed` / `abc95fe` / `26dd8cb` |
| [ADR-007](ADR-007-ci-five-gates.md) | CI 五道门禁固化（可选补充） | 已采纳 | `63bea4c`（run `50744100777`） / `9277edd` |
| [ADR-008](ADR-008-e2e-business-flows.md) | E2E 按业务链路组织而非按 testid（可选补充） | 已采纳 | `335f016` / `30110c6` / `17ffc66`（run `50748486886`） / `6dbb09a` / `a1cc770` |
