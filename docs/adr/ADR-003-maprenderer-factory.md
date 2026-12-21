# ADR-003: 3D 渲染收敛到 MapRenderer 工厂，而非三个独立管线

- 状态：已采纳
- 日期：2026-12-21（阶段 4 公共层收口）
- 背景：审计 P1-1 记录约 330 行 3D 重复：`normalizeRingWinding` / `makeProjector` / `polygonToShape` / `splitExtrudeByGroups` / `makeGlowTexture` / `makeFlowTexture` / `buildParticles` / `dispose` / 光柱 shader 在省图、城市图、大屏三份 composable（`useGuangxiMap3d.js` 1114 行、`useCityMap3d.js` 671 行、`useGuangxiScreen.js` 669 行）各自维护渲染循环、相机控制与资源销毁，并存在直接 `geometry.dispose()` 等越界写法；倒影/过曝/波纹等渲染修复需同步改 3 个文件，重复已放大调试成本。
- 决策：阶段 4 建立 `frontend/src/three/` 公共层：`3496b6c` 收敛 26 文件（+2693/−2485），唯一入口 `frontend/src/three/index.ts`（7 行）只导出 `createMapRenderer(options)` 与 `MapRenderer` 接口（`lifecycle/MapRenderer.ts`，`mount/resize/dispose/on`）；内部按 `geo/`（投影与绕向自愈）、`geometry/`（挤出与去重）、`picking/`、`scene/`（舞台/构建/动画/装饰）、`texture/`、`lifecycle/` 分层；三场景以 `type: 'province' | 'city' | 'screen'` 与 `mapBuilder/spotsBuilder/fxBuilder/pickingStrategy/introStrategy/labelStrategy` 策略选项区分，共用一份渲染循环与销毁管线；`useGuangxiMap3d` / `useCityMap3d` / `useGuangxiScreen` 仅保留业务编排；规则固化于 `.trae/rules/three.md`（`635d12f` 补齐）与 `ARCHITECTURE_BOUNDARIES.md` GL-03~GL-06。
- 替代方案：保留三份独立管线、仅抽公共工具函数——未选：渲染循环、相机、RAF 与销毁仍三份，生命周期一致性无法保证；换用其他 3D 框架——未选：偏离既有 Three.js/d3-geo 栈且重写风险大。规划中的 jscpd 重复率校验未落地，以目录结构、唯一入口规则与人工评审为准。
- 后果：正面：公共渲染管线仅 1 份、`index.ts` 唯一公共导出、销毁统一走 `MapRenderer.dispose()`；后续 8-7 拆分 `ScreenView`/`CityMap` 舞台壳层组件（`c3b0b83` / `221801b`）未触碰 3D 公共层。代价与约束：`src/three/` 外部只能从 `@/three`（index.ts）导入，`composables/` 允许深层导入子模块（GL-04 例外）；新增视图必须通过 `options`，禁止另起渲染循环或手动遍历场景图销毁；`MapRenderer` 接口方法封闭为 4 个。
- 相关文件：`frontend/src/three/index.ts`、`frontend/src/three/lifecycle/MapRenderer.ts`、`frontend/src/three/DESIGN.md`、`frontend/src/three/{geo,geometry,picking,scene,texture,lifecycle}/`、`frontend/src/composables/use{GuangxiMap3d,CityMap3d,GuangxiScreen}.js`、`.trae/rules/three.md`
