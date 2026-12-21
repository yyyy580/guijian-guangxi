# 《桂见广西》src/three 公共层设计（4c）

> 依据：`ARCHITECTURE_BOUNDARIES.md` §4.2-§4.6（GL-04/05/06/08）；4b 对三个 composable 与 ThreeMapStage.vue 的盘点。
> 约束：`index.ts` 运行时导出 1 个符号（createMapRenderer）+ 2 个 type-only（MapRenderer、MapRendererOptions）；`createMapRenderer` ≤80 行、≤3 个 if/else if；差异全部走策略注入。
> 行数口径：4d 单文件目标 ≤150 行，终态单文件 ≤400 行，`index.ts` ≤120 行；禁止 `src/three` 内出现 Vue/Pinia/Element Plus/components/composables/stores/services 依赖。

## 1. 6 子目录职责与文件清单（11 文件）

| 文件 | 唯一职责 | 迁入函数（来源文件与行号） | 实际行数 |
|---|---|---|---|
| `scene/stage.ts` | 场景、相机、光照、控制器、后期、渲染循环、尺寸自适应 | `init` 骨架（省 834 / 城 409 / 屏 395）、`animate`（省 816 / 城 391 / 屏 378）、`onResize`（省 914 / 城 518 / 屏 478） | 137 |
| `scene/builders.ts` | 三场景地图网格与景点实例化 | `buildMap`（省 310）、`buildDistricts`（城 91）、`buildMap`（屏 132）、`buildSpots`（城 168） | 210 |
| `scene/decorations.ts` | 地面装饰、光柱、飞线、粒子、标签、倒影、水墨涟漪 | `buildGroundFx`（省 497 / 城 261）、`buildRipple`（屏 221）、`buildDashLoops`（屏 200）、`buildParticles`（省 685 / 城 339 / 屏 340）、`buildBeams`（省 602 / 城 168 / 屏 244）、`buildFlights`（省 653 / 屏 297）、`buildLabels`（省 706 / 屏 361）、`buildReflection`（屏 180）、`makeInkRippleGroup`（省 147） | 211 |
| `scene/animations.ts` | 开卷动画与相机运镜 | `playIntro`（省 787）、`finishIntroNow`（省 807）、`cancelIntro`（省 936）、`flyTo`（城 538） | 90 |
| `geometry/geometry.ts` | 挤出、分组拆分、顶点合并、LOD | `toNI`（省 36 / 城 30）、`splitExtrudeByGroups`（省 39 / 城 77）、`simplifyRing`（省 299）、`buildGeoParts`/`makeLevel` 通用化（省 356/378） | 98 |
| `texture/textures.ts` | 程序化纹理与侧壁材质 | `makeTerrainTexture`（省 58）、`makeGlowTexture`（省 108 / 屏 37）、`makeFlowTexture`（省 124 / 屏 53）、`makeSideMaterial`（省 195）、`makeInkShadowTexture`（省 177） | 137 |
| `picking/picking.ts` | 射线拾取核心与策略 | `bindPicking`（省 728 / 城 360）、`pick`（省 733）、`pickSpot`（城 365），新增 `NoopPickingStrategy` | 146 |
| `lifecycle/MapRenderer.ts` | 4 方法接口、选项、资源登记、销毁、resize | `dispose`（省 942 / 城 578 / 屏 515）、`reg` 资源登记（三份同构）、resize 转发 | 150 |
| lifecycle/factories.ts | 供 composables 深导入的工厂：Timer / Vector3 / InkShadowMesh | 新建（4f-4a） | 19 |
| `geo/geo.ts` | d3 投影与坐标转换 | `makeProjector`（省 272 / 城 46 / 屏 105）、`polygonToShape`（省 281 / 城 55 / 屏 114）、`normalizeRingWinding`（省 239 / 屏 90） | 66 |
| `index.ts` | 唯一门面：工厂组装 + re-export，不含实现 | 无（仅 `createMapRenderer` 装配与 `MapRenderer` 类型导出） | 7 |

## 2. index.ts 公共 API 签名

```ts
// index.ts —— 唯一公共门面，导出 createMapRenderer 与 2 个 type-only 符号
export function createMapRenderer(options: MapRendererOptions): MapRenderer

// lifecycle/MapRenderer.ts —— 接口唯一出处，恰好 4 个方法，禁止第 5 个
export interface MapRenderer {
  mount(element: HTMLElement): void
  resize(): void
  dispose(): void
  on(eventName: string, handler: (payload: unknown) => void): () => void
}

// lifecycle/MapRenderer.ts —— 差异全部经策略注入，工厂内零 if/else
export interface MapRendererOptions {
  type: 'province' | 'city' | 'screen' // 仅调试标识，不参与任何分支
  mapBuilder: MapBuilder
  spotsBuilder: SpotsBuilder
  fxBuilder: FxBuilder
  pickingStrategy: PickingStrategy
  introStrategy: IntroStrategy
  labelStrategy: LabelStrategy
  statsFactory?: () => StatsPanel
  stage?: Partial<StageOptions>
}
```

`index.ts` 实际导出 3 个符号：`createMapRenderer`（值）、`MapRenderer`、`MapRendererOptions`（type-only）；各策略类型仅定义在 `lifecycle/`，不从门面导出，调用方以结构化字面量传参。`createMapRenderer(options)` 只构造并返回未挂载实例，不调用 `mount`；由调用方（4e）传入容器后执行 `mount(element)`。

## 3. 跨 composable 依赖解决

| 被依赖函数 | 现状 | 迁入位置 | 迁移后 import 改法 |
|---|---|---|---|
| `makeTerrainTexture` | 省 58 export；城 23、屏 21 import | `texture/textures.ts` | 城市、屏删除该 import，共享实现只留 `src/three` 一份 |
| `makeGlowTexture` | 省 108 export；城 23 import；屏 37 本地副本 | `texture/textures.ts`（统一签名） | 城市删 import；屏删除本地副本（L37-L50） |
| `makeSideMaterial` | 省 195 export；城 23 import | `texture/textures.ts` | 城市删 import |
| `normalizeRingWinding` | 省 239 export；城 23 import；屏 90 本地副本 | `geo/geo.ts` | 城市删 import；屏删除本地副本（L90-L102） |
| `makeInkRippleGroup` | 省 147 export；屏 21 import | `scene/decorations.ts` | 屏删 import |
| 终态 | 城市 L23、屏 L21 共 5 条跨 composable 依赖 | — | 两个 composable 仅保留 `import { createMapRenderer } from '@/three'`（4e 改写），互引归零（GL-05） |

## 4. 6 个新发现的处理方案

1. **跨 composable 依赖**：按第 3 章迁入 `texture/`、`geo/`、`scene/` 各一份；composable 之间不再互相 import，共享实现唯一化。
2. **纹理签名不一致**：`makeGlowTexture(inner?, outer?)` 统一签名，默认值取省图现值；大屏按原两参调用行为等价，省图零改动。
3. **死代码**：删除 `darken`（省 224）、`buildDistricts` 的 `cityColor`/`name`（城 93/110）、`setColorMode` 的 `void name`（屏 510）；由 no-unused-vars 兜底。
4. **无拾取策略**：新增 `NoopPickingStrategy`（`pick` 恒返回 null，`on` 不注册监听），大屏经 `options.pickingStrategy` 注入，拾取核心不再分支。
5. **文件超 400 行**：按 6 目录拆为 11 文件（4f-4a 新增 lifecycle/factories.ts）；4d 单文件 ≤150、终态 ≤400；`index.ts` ≤120 且禁止 `new THREE.`。
6. **ThreeMapStage 违规（702 行/无 lang=ts/非 scoped style）**：4e 拆 `MapStageHost.vue`（≤150、`<script setup lang="ts">`）+ `RiverFlowLayer.vue`；CSS2D 标签样式迁入 `src/styles/base.css`，删除非 scoped `<style>`。

## 5. 4d 实现批次拆分

口径：每批 ≤2 文件、每文件 ≤150 行；按"纯函数 → 场景 → 门面"顺序，每批结束可独立 `tsc --noEmit`。

| 批次 | 实现文件 | 实际行数 |
|---|---|---|
| 4d-1 | `geo/geo.ts`、`geometry/geometry.ts` | 66 + 98 |
| 4d-2 | `texture/textures.ts`、`picking/picking.ts` | 137 + 146 |
| 4d-3 | `scene/stage.ts`、`scene/decorations.ts` | 137 + 211 |
| 4d-4 | `scene/builders.ts`、`scene/animations.ts` | 210 + 90 |
| 4d-5 | `lifecycle/MapRenderer.ts`、`index.ts` | 150 + 7 |
