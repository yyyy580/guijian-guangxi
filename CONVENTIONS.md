# 《桂见广西》开发规范检查约定

> 规则来源：`.trae/rules/frontend.md`、`.trae/rules/backend.md`、`.trae/rules/three.md`。
> 执行目录：前端命令默认在 `frontend/` 下执行；后端命令默认在仓库根执行。
> 规则总数：82 条，与 `ARCHITECTURE_BOUNDARIES.md` 的 SC/FD/BE/GL/CT/DA/EN/DOC 规则一一对应。

## 一、规则文件检查表

| 规则 | 检查方式 | 违反后的处理 |
|---|---|---|
| frontend：组件只允许 `<script setup lang="ts">`，禁止 Options API | `grep -rL '<script setup lang="ts">' src/components src/views --include='*.vue'`；`grep -rn 'export default {' src/components src/views --include='*.vue'`；`npx eslint --rule 'vue/component-api-style: [error, script-setup]' src/components src/views`（ESLint 落地物未创建，阶段 8 生效） | PR 阻断；改为 `<script setup>` 后重提 |
| frontend：单文件组件不得超过 150 行 | `find src/components src/views -name '*.vue' -exec awk 'END{if(NR>150) print FILENAME":"NR}' {} \;` | PR 阻断；拆分为 components + composables |
| frontend：`tsconfig` 开启 `strict: true` | `grep -n '"strict": true' frontend/tsconfig.json`；`npx tsc --noEmit`（tsconfig 落地物未创建，阶段 8 生效） | CI 阻断；补配置并修复类型后重跑 |
| frontend：`tsconfig` 开启 `noUncheckedIndexedAccess: true` | `grep -n '"noUncheckedIndexedAccess": true' frontend/tsconfig.json`（tsconfig 落地物未创建，阶段 8 生效） | CI 阻断；补配置后重跑 |
| frontend：禁止 `any` | `grep -rn -e ': any' -e 'as any' -e '<any>' -e 'Array<any>' -e 'Record<string, any>' src`；`npx eslint --rule '@typescript-eslint/no-explicit-any: error'`（ESLint 落地物未创建，阶段 8 生效） | PR 阻断；改为具体类型 |
| frontend：禁止 `@ts-ignore` | `grep -rn '@ts-ignore' src` | PR 阻断；修复类型错误 |
| frontend：禁止内联 style 与 scoped CSS 混用 | `grep -rln '<style scoped' src/components src/views`；`grep -rln -e ':style=' -e 'style="' src/components src/views`（两结果交集人工复核） | 人工复核不通过 = 阻断合并 |
| frontend：全局样式只允许 `tokens.css` 与 `base.css` | `find src/styles -maxdepth 1 -type f -name '*.css' -not -name 'tokens.css' -not -name 'base.css'`；`grep -rn '<style' src/components src/views`（人工复核 `<style scoped>`） | PR 阻断；迁移或删除其他全局样式 |
| frontend：P1 结束时单 CSS ≤200 行 | `find frontend/src/styles -name '*.css' -exec wc -l {} +`（单文件 >200 行者列出，P1 结束必须为 0） | P1 验收阻断；继续拆解 |
| frontend：所有 HTTP 调用经过 `src/services/http.ts` | 见下方“请求约束”命令；`grep -rn -e 'XMLHttpRequest' -e 'axios' -e 'EventSource' src` | PR 阻断；改走 `src/services/http.ts` |
| frontend：组件内禁止直接 `fetch` | `grep -rn 'fetch(' src/components src/views` | PR 阻断；改走 service 或 composable |
| frontend：组件文件 PascalCase | `find src/components -name '*.vue' -not -regex '.*/[A-Z][A-Za-z0-9]*\.vue'` | PR 阻断；重命名并更新导入 |
| frontend：composable 使用 `useXxx` | `find src/composables -type f \( -name '*.ts' -o -name '*.js' \) -not -regex '.*/use[A-Z][A-Za-z0-9]*\.\(ts\|js\)'`；导出函数名人工复核 | PR 阻断；重命名 |
| frontend：service 文件使用 `xxx.service.ts` | `find src/services -type f \( -name '*.ts' -o -name '*.js' \) -not -name 'http.ts' -not -regex '.*/[a-z0-9-]+\.service\.\(ts\|js\)'` | PR 阻断；重命名 |
| frontend：类型文件使用 `xxx.types.ts` | `find src/types -name '*.ts' -not -regex '.*/[a-z0-9-]+\.types\.ts'` | PR 阻断；重命名 |
| backend：所有 `/api/**` 经过四个过滤器 | `grep -n -e 'AuthFilter' -e 'RateLimitFilter' -e 'InputValidationFilter' -e 'AuditFilter' backend/src/main/java/com/guijian/guangxi/config/WebConfig.java`；`grep -rn 'shouldNotFilter' backend/src/main/java/com/guijian/guangxi`（覆盖范围人工复核） | 人工复核不通过 = 阻断合并 |
| backend：Controller 不得自行实现鉴权或限流 | `grep -rn -e 'X-API-Key' -e 'ApiKeyAuth' -e 'RateLimit' backend/src/main/java/com/guijian/guangxi/controller`（人工复核） | 人工复核不通过 = 阻断合并 |
| backend：四个 Filter 在 `WebConfig` 注册且顺序固定 | `grep -n -e 'AuthFilter' -e 'RateLimitFilter' -e 'InputValidationFilter' -e 'AuditFilter' backend/src/main/java/com/guijian/guangxi/config/WebConfig.java`；注册顺序人工复核 | 人工复核不通过 = 阻断合并 |
| backend：Controller 只接参与封装响应，不调用 LLM | `grep -rn -e 'LlmAdapter' -e 'ChatClient' -e 'HttpClient' -e 'openai' -e 'bigmodel' -e 'chat/completions' -e 'prompt' backend/src/main/java/com/guijian/guangxi/controller`（未处理模型异常人工复核） | PR 阻断；LLM 逻辑迁移到 Service |
| backend：LLM 调用只出现在 Service | `grep -rn 'LlmAdapter' backend/src/main/java/com/guijian/guangxi/service`；`grep -rn 'LlmAdapter' backend/src/main/java/com/guijian/guangxi/controller` | PR 阻断；Controller 去 LLM 依赖 |
| backend：每个 LLM 请求显式设置 `max_tokens`，值来自配置或 Service 常量 | `grep -rn 'max_tokens' backend/src/main/java/com/guijian/guangxi`（逐请求覆盖与取值来源人工复核） | 人工复核不通过 = 阻断合并 |
| backend：禁止依赖 prompt 的“200字”约束 | `grep -rn -e '200字' -e '200 字' -e '三百字' backend/src/main/java/com/guijian/guangxi` | PR 阻断；改为 `max_tokens` |
| backend：SSE 流打开前错误返回非 2xx + JSON error | `curl -s -o /dev/null -w '%{http_code}' -H 'X-Session-Token: wrong' /api/chat` 返回 401（非 200 + SSE error） | PR 阻断；修复鉴权时序 |
| backend：SSE 错误不落入全局异常处理器 | `grep -rn -e 'RestControllerAdvice' -e 'ExceptionHandler' backend/src/main/java/com/guijian/guangxi`（SSE 控制器人工复核） | 人工复核不通过 = 阻断合并 |
| three：仅导出 `createMapRenderer` 与 `MapRenderer` | `grep -n -e 'export function createMapRenderer' -e 'export interface MapRenderer' src/three/index.ts`；`grep -n '^export' src/three/index.ts`；`grep -rn "@/three/" src --exclude-dir=three`（文件未落地，落地物未创建，阶段 8 生效） | 阶段 8 自动阻断；人工复核不通过 = 阻断合并 |
| three：省图、城市图、大屏统一通过 `options`，不各自维护管线 | `grep -rn -e 'createProvinceStage' -e 'createCityStage' -e 'createScreenStage' src/three`（统一管线人工复核） | 人工复核不通过 = 阻断合并 |
| three：销毁统一走 `MapRenderer.dispose()` | `grep -rn -e 'scene.traverse' -e 'renderer.dispose' -e 'geometry.dispose' -e 'material.dispose' -e 'texture.dispose' src/components src/views src/composables`；`grep -rn 'dispose' src/three`（封装完整性人工复核） | 人工复核不通过 = 阻断合并 |

## 二、请求约束

所有 HTTP 调用必须经过 `src/services/http.ts`；该文件是 services 层唯一 fetch 入口。

> **例外**：`src/services/session.ts` 允许直接调用 `fetch("/api/session")`。原因：它是 `services/http.ts` 的底层依赖（http.ts 通过 getToken() 依赖 session.ts），若 session.ts 走 http.ts 会形成循环依赖。除 `/api/session` 外，session.ts 不得调用任何其他 `/api/**` 路径。
>
> **例外**：`src/services/tts.service.ts` 允许直接调用 `fetch("/api/tts")`。原因：`/api/tts` 的 200 响应可能是 `audio/wav` 二进制，而 `http.ts` 只覆盖 JSON 与 SSE、没有二进制分支。除 `/api/tts` 外，tts.service.ts 不得调用任何其他 `/api/**` 路径。

```bash
grep -rn 'fetch(' frontend/src/ | grep -v -e 'services/http.ts' -e 'services/session.ts' -e 'services/tts.service.ts'
```

除 `HomeView.vue` 的 2 处静态内容 `fetch`（L60、L64）、3 个 3D composable 的静态 GeoJSON `fetch`、`useVoice.js` 的 `/api/tts` 遗留 `fetch` 外，输出为空。

## 三、边界规则落地状态（82 条）

> 本节 82 行与 `ARCHITECTURE_BOUNDARIES.md` 的 82 条规则一一对应。上方“规则文件检查表”为新增规范的检查方式，不计入 82 条边界规则。
> “落地物未创建，阶段 8 生效”是阶段 0 第 0.4 节的预期状态；规则不因此降级。阶段 8 结束时，该状态行数必须为 0。

| 规则ID | 规则声明 | 当前落地状态 |
|---|---|---|
| SC-01 | 自动化（Playwright、契约测试、CI 脚本） | 落地物未创建，阶段 8 生效 |
| SC-02 | 自动化（CI 脚本） | 落地物未创建，阶段 8 生效 |
| SC-03 | 自动化（CI 脚本、Playwright） | 落地物未创建，阶段 8 生效 |
| SC-04 | 自动化（Playwright） | 落地物未创建，阶段 8 生效 |
| SC-05 | 自动化（Playwright、CI 脚本） | 落地物未创建，阶段 8 生效 |
| SC-06 | 自动化（环境变量脚本） | 落地物未创建，阶段 8 生效 |
| SC-07 | 自动化（环境变量脚本） | 落地物未创建，阶段 8 生效 |
| SC-08 | 自动化（gitleaks） | 落地物未创建，阶段 8 生效 |
| SC-09 | 自动化（文档脚本） | 落地物未创建，阶段 8 生效 |
| SC-10 | 自动化（CI 脚本） | 落地物未创建，阶段 8 生效 |
| SC-11 | 自动化（Playwright、gitleaks） | 落地物未创建，阶段 8 生效 |
| FD-01 | 自动化（dependency-cruiser） | 落地物未创建，阶段 8 生效 |
| FD-02 | 自动化（dependency-cruiser、ESLint） | 落地物未创建，阶段 8 生效 |
| FD-03 | 自动化（dependency-cruiser） | 落地物未创建，阶段 8 生效 |
| FD-04 | 自动化（dependency-cruiser） | 落地物未创建，阶段 8 生效 |
| FD-05 | 自动化（dependency-cruiser） | 落地物未创建，阶段 8 生效 |
| FD-06 | 自动化（dependency-cruiser） | 落地物未创建，阶段 8 生效 |
| FD-07 | 自动化（dependency-cruiser） | 落地物未创建，阶段 8 生效 |
| FD-08 | 自动化（dependency-cruiser） | 落地物未创建，阶段 8 生效 |
| FD-09 | 自动化（dependency-cruiser、ESLint） | 落地物未创建，阶段 8 生效 |
| FD-10 | 自动化（ESLint） | 落地物未创建，阶段 8 生效 |
| FD-11 | 自动化（dependency-cruiser） | 落地物未创建，阶段 8 生效 |
| FD-12 | 自动化（ESLint、CI 脚本） | 落地物未创建，阶段 8 生效 |
| FD-13 | 自动化（CI 脚本） | 落地物未创建，阶段 8 生效 |
| BE-01 | 自动化（ArchUnit） | 落地物未创建，阶段 8 生效 |
| BE-02 | 自动化（ArchUnit） | 落地物未创建，阶段 8 生效 |
| BE-03 | 自动化（ArchUnit、契约测试） | 落地物未创建，阶段 8 生效 |
| BE-04 | 自动化（ArchUnit） | 落地物未创建，阶段 8 生效 |
| BE-05 | 自动化（ArchUnit） | 落地物未创建，阶段 8 生效 |
| BE-06 | 自动化（ArchUnit、契约测试） | 落地物未创建，阶段 8 生效 |
| BE-07 | 自动化（ArchUnit、契约测试、CI 脚本） | 落地物未创建，阶段 8 生效 |
| BE-08 | 自动化（ArchUnit） | 落地物未创建，阶段 8 生效 |
| BE-09 | 自动化（ArchUnit） | 落地物未创建，阶段 8 生效 |
| BE-10 | 自动化（ArchUnit、JUnit） | 落地物未创建，阶段 8 生效 |
| BE-11 | 自动化（ArchUnit、gitleaks） | 落地物未创建，阶段 8 生效 |
| BE-12 | 自动化（JUnit） | 落地物未创建，阶段 8 生效 |
| BE-13 | 自动化（JUnit、契约测试） | 落地物未创建，阶段 8 生效 |
| BE-14 | 自动化（MockMvc 集成测试） | 落地物未创建，阶段 8 生效 |
| GL-01 | 自动化（ESLint、CI 脚本） | 落地物未创建，阶段 8 生效 |
| GL-02 | 自动化（ESLint、CI 脚本） | 落地物未创建，阶段 8 生效 |
| GL-03 | 自动化（CI 脚本） | 落地物未创建，阶段 8 生效 |
| GL-04 | 自动化（ESLint、dependency-cruiser） | 落地物未创建，阶段 8 生效 |
| GL-05 | 自动化（dependency-cruiser） | 落地物未创建，阶段 8 生效 |
| GL-06 | 自动化（Playwright） | 落地物未创建，阶段 8 生效 |
| GL-07 | 自动化（Playwright） | 落地物未创建，阶段 8 生效 |
| GL-08 | 自动化（jscpd + 体量脚本） | 落地物未创建，阶段 8 生效 |
| CT-01 | 自动化（Spectral） | 落地物未创建，阶段 8 生效 |
| CT-02 | 自动化（契约测试） | 落地物未创建，阶段 8 生效 |
| CT-03 | 自动化（契约测试） | 落地物未创建，阶段 8 生效 |
| CT-04 | 自动化（Spectral、契约测试） | 落地物未创建，阶段 8 生效 |
| CT-05 | 自动化（契约测试、Playwright） | 落地物未创建，阶段 8 生效 |
| CT-06 | 自动化（Spectral、CI 脚本） | 落地物未创建，阶段 8 生效 |
| CT-07 | 自动化（openapi-typescript + tsc） | 落地物未创建，阶段 8 生效 |
| CT-08 | 自动化（CI 脚本、openapi-typescript + tsc） | 落地物未创建，阶段 8 生效 |
| CT-09 | 自动化（CI 脚本） | 落地物未创建，阶段 8 生效 |
| CT-10 | 自动化（契约测试） | 落地物未创建，阶段 8 生效 |
| CT-11 | 自动化（oasdiff） | 落地物未创建，阶段 8 生效 |
| DA-01 | 自动化（Playwright） | 落地物未创建，阶段 8 生效 |
| DA-02 | 自动化（Playwright） | 落地物未创建，阶段 8 生效 |
| DA-03 | 自动化（Playwright） | 落地物未创建，阶段 8 生效 |
| DA-04 | 自动化（Playwright） | 落地物未创建，阶段 8 生效 |
| DA-05 | 自动化（Playwright） | 落地物未创建，阶段 8 生效 |
| DA-06 | 自动化（Playwright） | 落地物未创建，阶段 8 生效 |
| DA-07 | 自动化（Playwright） | 落地物未创建，阶段 8 生效 |
| DA-08 | 自动化（Playwright、JUnit） | 落地物未创建，阶段 8 生效 |
| DA-09 | 自动化（Playwright、JUnit） | 落地物未创建，阶段 8 生效 |
| DA-10 | 自动化（Playwright） | 落地物未创建，阶段 8 生效 |
| DA-11 | 自动化（Playwright） | 落地物未创建，阶段 8 生效 |
| DA-12 | 自动化（Playwright） | 落地物未创建，阶段 8 生效 |
| DA-13 | 自动化（CI 脚本） | 落地物未创建，阶段 8 生效 |
| EN-01 | 自动化（jscpd + 体量脚本） | 落地物未创建，阶段 8 生效 |
| EN-02 | 自动化（ESLint、Checkstyle） | 落地物未创建，阶段 8 生效 |
| EN-03 | 自动化（jscpd + 体量脚本） | 落地物未创建，阶段 8 生效 |
| EN-04 | 自动化（CI 脚本） | 落地物未创建，阶段 8 生效 |
| EN-05 | 自动化（CI 脚本） | 落地物未创建，阶段 8 生效 |
| EN-06 | 人工 | 已生效 |
| EN-07 | 自动化（CI 脚本） | 落地物未创建，阶段 8 生效 |
| EN-08 | 自动化（jscpd + 体量脚本、环境变量脚本、dependency-cruiser、Playwright） | 落地物未创建，阶段 8 生效 |
| DOC-01 | 自动化（自校验脚本） | 落地物未创建，阶段 8 生效 |
| DOC-02 | 自动化（自校验脚本） | 落地物未创建，阶段 8 生效 |
| DOC-03 | 自动化（自校验脚本） | 落地物未创建，阶段 8 生效 |
| DOC-04 | 自动化（自校验脚本） | 落地物未创建，阶段 8 生效 |

## 四、验收记录

| 落地物 | 当前状态 |
|---|---|
| `frontend/eslint.config.js` | 未创建；阶段 8 生效 |
| `frontend/tsconfig.json` | 未创建；阶段 8 生效 |
| `api/openapi.yaml` | 未创建；阶段 8 生效 |
| `scripts/ci/**` | 未创建；阶段 8 生效 |
| `frontend/e2e/**` | 未创建；阶段 8 生效 |
| 82 条边界规则的自动校验器 | 81 条待落地；1 条人工清单已生效 |

`npx eslint --print-config` 与 `npx tsc --noEmit` 当前因落地物缺失不能完成校验，这是阶段 0 第 0.4 节的预期状态，不构成规则降级。阶段 8 结束时，“落地物未创建”行数必须为 0。

**v1.1 回写说明**：健康检查统一为 `/api/health`；删除 503，content 不可用改为 200 DEGRADED；500 边界明确；`/api/chat` 字段以 `question` 为准、禁止请求体 `sessionId`。规则总数仍为 82。

**v1.2 回写说明**：DA-10 加预设故障注入例外；E2E-DEMO-03 标注 `fault-injection: true`；`/api/session` 在契约中声明 500 `ErrorEnvelope`；12 码错误码表不变。规则总数仍为 82。

## 五、R1-R6 对齐记录

- R1：后端过滤器统一为 `AuthFilter`、`RateLimitFilter`、`InputValidationFilter`、`AuditFilter`，使用 `FilterRegistrationBean`，`setOrder` 为 Auth=100、RateLimit=200、InputValidation=300、Audit=50；边界文档 3.1 与 BE-01 已同步。
- R2：`src/services/http.ts` 已写入第 2.1 节 services 行与 CT-09；CONVENTIONS 请求约束命令已补充。
- R3：`src/three/index.ts` 仅导出 `createMapRenderer` 与 `MapRenderer`；`MapRenderer` 接口落在 `lifecycle/MapRenderer.ts`；边界文档 4.2、4.3、GL-03、GL-04、GL-06 已同步。
- R4：鉴权白名单为 `/api/session`、`/api/health`（v1.1 起；`/actuator/**` 为运维端点，不进入契约）；边界文档 BE-02 与 backend.md 已同步；Appendix A.3 保留 `spring-boot-starter-actuator` 为运维依赖。
- R5：SSE 两阶段错误形态已写入 backend.md；R5 先并入 BE-13，B-02 已拆分为 BE-13（健康检查）+ BE-14（SSE 错误形态），规则总数最终为 82。R5 示例中的 `X-Demo-Token` 与 BE-03 的 `X-Session-Token` 冲突，CONVENTIONS 已按实际鉴权头改为 `X-Session-Token`。
- R6：`frontend.md` 已增加 `ink.css` P1 拆解要求；CONVENTIONS 已增加单 CSS ≤200 行检查项。

## 六、R-04 JS 模块类型声明约定（阶段 7）

未迁移为 `.ts` 的核心 JS 模块，其类型通过 `frontend/src/types/js-modules.types.ts` 中的 `declare module` 环境声明补齐（文件名符合 `xxx.types.ts` 规则）；`tsconfig.json` 的 `paths: { "@/*": ["src/*"] }` 负责把 `@/...` 导入映射到真实 `.js` 模块并命中声明。

| JS 模块（真实导出） | 声明块 | 覆盖导出 |
|---|---|---|
| `src/utils/webgl.js` | `declare module '@/utils/webgl'` | `isWebGLAvailable`、`markWebGLLost`、`resetWebGLLost`、`useWebGLLost` |
| `src/config/feature.flags.js`（default 导出） | `declare module '@/config/feature.flags'` | `FeatureFlags`（含 `riverFlow: RiverFlowConfig` 及全部 11 个字段）、`default flags` |
| `src/stores/app.js` | `declare module '@/stores/app'` | `CityInfo`、`AttractionInfo`、`AppStore`、`useAppStore`（state 5 项、getter `cityAttractions`、action 7 项） |

> 截至 8-9，`js-modules.types.ts` 实际共 **12** 个 `declare module` 块（上表为 7a 首批 3 个核心模块；另 9 个 composables 声明块：`useGuangxiMap3d`、`useCityMap3d`、`useGuangxiScreen`、`useAttractionState`、`useTts`、`useStt`、`useVoice`、`useChatPanelState`、`useNarratorState`），全部纳入下方机械化校验。

约束：
- 各 `declare module` 块互相独立、不互相 `import`（模块块内仅可 `import type`）；未知字段用 `[key: string]: unknown` 兜底，禁止 `any`。
- 声明必须与 `.js` 的真实导出逐字对齐，禁止漏导出；`.js` 增删导出时同步更新本文件，否则调用方会出现「属性不存在」错误。
- **机械化校验（8-9 落地，P1-6）**：`frontend/scripts/check-js-module-declarations.mjs`（`npm run check:js-declarations`；CI frontend job 独立 step，位于 typecheck 之后、build 之前）解析本文件全部 `declare module` 块的运行时导出名，与对应 `.js` 实际导出（含 `export { ... } from`、导入绑定 re-export 与 `export *` 递归源校验）逐名比对；缺失 / 多余 / 声明目标不存在（含已迁移 `.ts`）/ 重导出源失效均输出可定位差异并 exit 1。脚本自测 `npm run test:scripts`（`node --test`，5 用例：一致 exit 0、缺失+多余 exit 1、目标已迁移 `.ts` exit 1、re-export 源失效 exit 1、真实仓库 12/12 exit 0）。脚本只保证导出名一致，字段/签名级类型一致性仍靠人工评审与 `vue-tsc`；`.js` → `.ts` 迁移列为 P2-7 长期项，迁移后须同步删除对应声明块（残留声明块会被脚本报错）。
- 7a 当时未修改 `.js` 业务实现、未改 `tsconfig.json`；后续如需将上述模块迁移为 `.ts`，同步删除对应声明块。

## 七、inkTheme 门控约定（阶段 7c 固化）

> 适用：`frontend/src/**` 中所有仅在 `inkTheme=true` 时生效的样式规则、令牌与残留判据。
> 背景：7c-3 以 `inkTheme=false` 四场景实测证明仅靠「变量门控（方案 L）」不足——scoped 内携带字面量颜色的 ink 规则仍会命中，出现透明 / 浅底近白字；故固化「规则门控（方案 M）」。

### 7.1 三种门控写法及示例

1. **普通选择器**：每条 ink 规则前加 `html.ink-theme` 前缀（`main.js` 仅在 `inkTheme=true` 时为 `<html>` 挂 `ink-theme` 类）：

   ```css
   /* 写法：html.ink-theme .xxx { ... } */
   html.ink-theme .xxx { ... }
   /* 仓库实例：基线 .stage-hud 不加前缀；ink 覆盖段如下 */
   .stage-hud { position: absolute; ... }
   html.ink-theme .stage-hud { background: rgba(255,255,255,.6); ... }
   ```

2. **逗号多分支**：必须逐分支加前缀，禁止只给首个分支加前缀：

   ```css
   /* 写法：html.ink-theme .a, html.ink-theme .b { ... } */
   html.ink-theme .a, html.ink-theme .b { ... }
   /* 仓库实例（正确） */
   html.ink-theme .stage-hud, html.ink-theme .top-right { background: rgba(255,255,255,.6); }
   /* 错误：第二个分支未门控 */
   html.ink-theme .stage-hud, .top-right { background: rgba(255,255,255,.6); }
   ```

3. **`:deep()`**：直接写 `html.ink-theme :deep(.xxx)` 会把 scoped 属性挂到 `html` 元素上导致规则不命中；必须采用「方案 3」容器前缀写法，让 scoped 属性落在组件容器上：

   ```css
   /* 写法：html.ink-theme .容器类 :deep(.xxx) { ... }（scoped 属性落在容器上） */
   html.ink-theme .容器类 :deep(.xxx) { ... }
   /* 仓库实例 */
   html.ink-theme .story-tabs :deep(.el-tabs__item) { color: var(--ink-text); }
   ```

### 7.2 硬性约束

- `@keyframes` 不加 `html.ink-theme` 前缀（前缀会破坏 keyframes 解析，动画名由 scoped 机制处理）。
- `--ink-*` 令牌定义仅允许出现在 `frontend/src/styles/ink.css` 的 `:root`；禁止在 `tokens.css`、`base.css`、`main.css` 或任何组件内新增 `--ink-*` 定义。
- `tokens.css` 只保留暗色科技基线令牌；`inkTheme=false` 时 ink.css 不加载、`--ink-*` 未定义，UI 回退暗色科技基线（3D 青绿山水渲染层按既定口径不随开关回退，叠在其上的基线 HUD 需自带暗色半透明底，见 7c-5 HUD 返工）。
- 禁止用 `!important` 绕过前缀问题。

### 7.3 残留归零的唯一机械判据（按行，不按文件）

```bash
grep -rn "var(--ink-" frontend/src/ | grep -v ink.css | grep -v main.js | grep -v html.ink-theme
```

- 上述命令输出**必须为空**（0 行）；任一命中行即视为未门控 ink 残留，必须补 `html.ink-theme` 前缀或按裁决改基线令牌。
- **旧的 `grep -rln "var(--ink-" ...` 文件级判据无效**：已门控组件仍引用 `var(--ink-*)` 变量，按文件名筛选必然非空，不能作为残留归零依据。
- 辅助判据：`grep -rn -E -- "--ink-[a-z0-9-]+[[:space:]]*:" frontend/src/ | grep -v "styles/ink.css"` 必须为空（`--ink-*` 令牌定义仅在 ink.css）。

### 7.4 固化实例数量

- 截至 7c-4e + 7c-5：`html.ink-theme` 前缀共 **146 处 / 13 个文件**（7c-4a~7c-4d 累计 123 处 / 11 文件；7c-4e 新增 `ThreeMapStage.vue` 19 条规则→22 前缀、`MapStageHost.vue` 1 条→1 前缀；7c-5 HUD 基线返工只改 `ThreeMapStage.vue` L88–104 基线规则，未新增门控前缀）。
- `tokens.css` 中 `--ink-*` 命中 0；`--ink-*` 令牌定义仅存于 `ink.css`。

## 阶段 7 变更记录

- **7a**：接入 `vue-tsc --noEmit` 类型门禁（63 个错误清零至 exit 0）；新增 §六 R-04 JS 模块类型声明约定（`js-modules.types.ts` 补齐 `.js` 模块类型）。
- **7b**：落地 Playwright E2E 基建（`frontend/playwright.config.js`、`e2e/smoke.spec.js`、`e2e/webgl-context-lost.spec.js`，2 passed）与接口契约测试脚本（`api/contract-tests/*.ps1`）。
- **7c**：inkTheme 门控由方案 L（变量门控）经 7c-3 实测转折为方案 M（规则门控，`html.ink-theme` 前缀）；新增 §七 inkTheme 门控约定并固化（146 处 / 13 文件）；7c-4e 收口 `ThreeMapStage` 19 条 + `MapStageHost` 1 条 + `main.css` 基线令牌；7c-5 HUD 基线可读性返工（B→A，提交 `abc95fe`）与双主题验收（`docs/7c-验收报告.md`）。
- **7d**：恢复 `docs/`（`技术文档.md`、`开发计划方案-v0.1.md`）；修复 README 文档链接并同步功能 / 性能描述与时间戳；技术文档补充 §9 阶段 3~7 架构演进与已知问题；CONVENTIONS 补写 §七与本节阶段 7 变更记录。
