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
