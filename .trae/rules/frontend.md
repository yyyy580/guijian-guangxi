# 前端开发规则

> 适用范围：`frontend/src/**`。
> 本文件为强制规则，违反即阻断合并。
> 与 `ARCHITECTURE_BOUNDARIES.md` 的差异见根目录 `CONVENTIONS.md` 的“冲突与待裁决”节；差异未裁决前，不得据此判定架构违规。

## 1. 组件

- 所有 `.vue` 文件必须使用 `<script setup lang="ts">`。
- 禁止 Options API：不得使用 `export default { ... }`、`data()`、`methods`、`computed` 选项式写法、`created()`、`mounted()` 等选项式生命周期。
- 单文件组件不得超过 150 行。行数按文件总行数计算，包含 `<template>`、`<script>`、`<style>` 与注释。
- 超过 150 行必须拆分：展示部分放入 `src/components/`，状态与副作用编排放入 `src/composables/`，页面级组合留在 `src/views/`。
- 组件文件使用 PascalCase，例如 `AttractionCard.vue`、`CityMap.vue`。

## 2. 类型

- `frontend/tsconfig.json` 必须开启 `"strict": true`。
- `frontend/tsconfig.json` 必须开启 `"noUncheckedIndexedAccess": true`。
- 禁止 `any`：不得出现 `: any`、`as any`、`<any>`、`Array<any>`、`Record<string, any>`。
- 禁止 `@ts-ignore`。类型错误必须修复；不得用注释压制。
- 类型文件使用 `xxx.types.ts`，放在 `src/types/`。

## 3. 样式

- 同一组件禁止同时使用内联 `style` 或 `:style` 与 `<style scoped>`。
- 全局样式只允许出现在 `src/styles/tokens.css`（设计令牌）与 `src/styles/base.css`。
- 组件样式只能使用 `<style scoped>`；禁止 `<style>` 无 `scoped`。
- 不得新增其他全局 CSS 文件；已有全局样式必须迁移到 `tokens.css` 或 `base.css`。
- `ink.css` 1150 行必须在 P1 阶段拆解：设计令牌 → `tokens.css`；基础排版 → `base.css`；组件私有样式 → 各组件 `scoped`。P1 完成判据：`wc -l src/styles/*.css` 单文件 ≤200 行。

## 4. 请求

- 所有 HTTP 调用必须经过 `src/services/http.ts`。
- `src/services/http.ts` 是唯一允许调用 `fetch` 的文件。
- 组件与 composable 禁止直接调用 `fetch`、`XMLHttpRequest`、`axios`、`EventSource`。
- 业务 service 文件使用 `xxx.service.ts`，放在 `src/services/`；`src/services/http.ts` 是基础设施客户端，不受 `xxx.service.ts` 命名约束。

## 5. 命名

- 组件文件：`PascalCase.vue`。
- composable 文件与导出函数：`useXxx`，放在 `src/composables/`。
- service 文件：`xxx.service.ts`，放在 `src/services/`。
- 类型文件：`xxx.types.ts`，放在 `src/types/`。

## 6. 历史违反记录（阶段 7~9）

> 阶段 10 复盘追加（2026-12-21）：仅记录有提交/文档证据的违反，无证据的条目不编造。

- **单文件组件不得超过 150 行**：曾在阶段 8-7 前被违反，违反方式为 `CityMap.vue` 382 行、`ScreenView.vue` 351 行、`InkScenery.vue` 274 行、`HomeView.vue` 179 行（更早审计记录 `ChatPanel.vue` 774 行、`ThreeMapStage.vue` 702 行），修复为 8-7 P1-9 四提交 `9660297`（HomeView 179→124 +BootOverlay 67）、`fb4108e`（InkScenery 274→46 +5 子组件）、`c3b0b83`（ScreenView 351→123 +ScreenHeader/ScreenControls/ScreenFooter）、`221801b`（CityMap 382→127 +CityBackdrop/CitySpotTooltip/CityHeader/CitySpotList），全部 ≤150 行（最大 146），CI run `50786180400` / `50787054171` / `50787919207` / `50789563575` 18 passed；阶段 4 `84570ca` 已先拆 `ChatPanel`/`AttractionView` 等巨型组件。
- **全局样式/单 CSS ≤200 行与组件样式 scoped**：曾在阶段 7 前被违反，违反方式为 `ink.css` 1150 行单文件承载全部水墨样式、3 个组件存在非 scoped 全局样式块、审计记录 12 处内联 `:style`（AttractionView 2 / CityMap 6 / ThreeMapStage 4）；修复为 `84570ca`（ink.css 拆为 `tokens.css` 19 行 / `base.css` 50 行 / `main.css` 67 行 / `ink.css` 74 行；组件私有样式迁入 `<style scoped>`；`0b904ed` 清 `main.css` 3 处 `--ink-*` 残留），内联 `:style` 保留于动态定位/CSS 变量场景（现 12 处），按 `CONVENTIONS.md` §一 两结果交集人工复核，未新增非 scoped `<style>` 块。
- **所有 HTTP 调用经过 `src/services/http.ts`，组件/composable 禁止直接 fetch**：曾在阶段 4 前被违反，违反方式为全仓 9 处裸 `fetch`、`api/ai.js` 手写 SSE、错误文案各自拼接；修复为 `3496b6c` 收口 `services/http.ts`（`httpRequest`/`httpStream`）与业务 service、删除 `api/ai.js`，保留 `session.ts` 与 `tts.service.ts` 两处 CONVENTIONS §二明文例外；阶段 9-1 `37a892d` 将两处例外同步改走 `env.ts` 的 `apiUrl` 并统一附加 `X-Demo-Token`。
- **`tsconfig` 严格模式与类型门禁**：阶段 7a 接入 `vue-tsc --noEmit` 前存量 63 个类型错误（含 TS7016 25 个、R-04 声明后降至 8 个），修复为 `58afea3` 接入 vue-tsc + `gen:api`，新增 `js-modules.types.ts` 环境声明（R-04，阶段 8-9 `9277edd` 增加声明一致性 CI 脚本防再漂移），错误清零 exit 0；已验证 `frontend/src` 中 `any` / `@ts-ignore` 0 命中，未发现以 any/@ts-ignore 掩盖的记录。
