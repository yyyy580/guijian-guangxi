# Three.js 渲染层规则

> 适用范围：`frontend/src/three/**`。
> 本文件为强制规则，违反即阻断合并。
> 与 `ARCHITECTURE_BOUNDARIES.md` 的差异见根目录 `CONVENTIONS.md` 的“冲突与待裁决”节；差异未裁决前，不得据此判定架构违规。

## 1. 唯一公共 API

- `frontend/src/three/index.ts` 是 `src/three/` 的唯一公共入口。
- `createMapRenderer(options)` 工厂函数定义在 `frontend/src/three/index.ts`，只做组装与 re-export。
- `MapRenderer` 接口定义在 `frontend/src/three/lifecycle/MapRenderer.ts`；`dispose()` 是 `MapRenderer` 接口的方法，实现在 `lifecycle/` 子目录。
- `src/three/` 对外只允许导出 `createMapRenderer(options)` 工厂函数与 `MapRenderer` 接口。
- 禁止导出其他符号；禁止导出 `THREE` 命名空间、`Scene`、`Renderer`、`Camera`、`Geometry`、`Material`、`Texture` 或任何 Three.js 类实例。
- `src/three/` 外部禁止深层导入 `src/three/*`；只能从 `src/three`（即 `index.ts`）导入。
- `index.ts` 行数上限为 120 行；`index.ts` 中禁止 `new THREE.` 实例化；接口定义禁止出现在 `index.ts`。

## 2. 统一渲染管线

- 省图、城市图、大屏三种场景必须通过 `createMapRenderer(options)` 的 `options` 配置区分。
- 禁止为三种场景分别维护独立的渲染循环、相机控制、资源注册或销毁管线。
- 三种场景的差异只能通过 `options` 与内部策略注入表达；公共渲染管线只允许 1 份实现。
- `MapRenderer` 接口至少包含 `dispose(): void`。

## 3. 资源销毁

- 所有几何体、材质、纹理、RenderTarget、事件监听、`requestAnimationFrame` 与 WebGL 上下文销毁逻辑必须封装在 `MapRenderer.dispose()` 内。
- 调用方（`views`、`components`、`composables`）禁止手动遍历场景图销毁对象。
- 调用方禁止直接调用 `renderer.dispose()`、`geometry.dispose()`、`material.dispose()`、`texture.dispose()`。
- 调用方只允许调用 `MapRenderer.dispose()`，不得在外部保留或复用已销毁的 Three.js 对象。
