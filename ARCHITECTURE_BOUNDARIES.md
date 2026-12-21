# 《桂见广西》架构边界

> 文档编号：GX-ARCH-BOUNDARY-001
> 版本：1.4（冻结）
> 生效日期：2026-12-09
> 适用仓库：`guijian-guangxi`（`master`）
> 所有者：架构守门人
> 效力：本文件是「桂见广西」重构项目的最高架构约束。违反任一条 = 重构失败，PR 不得合并。
> **阶段 10 同步（2026-12-21）**：§1.2 FORBID-12、§1.6 SC-06/SC-07、附录 B、§7.7 P0-5 已按阶段 9 现状同步（`.env` 由后端自动加载、`VITE_DEMO_TOKEN` 非机密例外、环境变量 18+2 清单）；其余阶段 0 边界规则保持不变，未删除任何原有规则。

---

## 0. 总则

### 0.1 效力与优先级

- 本文件优先于 `README.md`、`相关文档/技术文档.md`、`相关文档/开发计划方案-v0.1.md` 中与本文件冲突的陈述。
- 冲突陈述必须在同一 PR 内修正；未修正 = CI 失败。
- 本文件只定义边界、验收证据、校验方式，不定义业务实现。
- 本文件、`api/**`、`frontend/eslint.config.js`、`frontend/.dependency-cruiser.js`、`frontend/tsconfig.services.json`、`frontend/package.json`、`backend/pom.xml`、`scripts/ci/**`、`.github/workflows/**`、`.github/CODEOWNERS` 为受保护文件；业务 PR 不得修改。
- 任一规则失败 → 对应校验器 exit code ≠ 0 → 合并阻断 → 判定重构失败。

### 0.2 适用范围

纳入校验：

- `frontend/src/**`
- `frontend/e2e/**`
- `backend/src/**`
- `api/**`
- `scripts/**`
- `.github/**`
- `content/**`
- 仓库根目录配置文件与文档

排除校验：

- `node_modules/**`
- `frontend/dist/**`
- `backend/target/**`
- `.git/**`
- `content/assets/**` 的二进制内容（只校验文件存在性与命名）

所有路径相对于仓库根 `guijian-guangxi/`。

### 0.3 规范用语

- `MUST` / `必须`：唯一允许的实现方式。
- `MUST NOT` / `禁止` / `不得`：唯一禁止的实现方式。
- `ONLY` / `仅允许`：封闭集合，集合外一律禁止。
- 规则行禁止出现：`等`、`相关`、`适当`、`尽量`、`合理`、`若干`、`必要时`、`视情况`、`大概`、`左右`、`建议`、`尽可能`、`基本`、`良好`、`友好`、`TODO`、`TBD`、`待定`、`待确认`。
- 禁止词匹配语义：检查前先剥离反引号代码片段；`等` 仅匹配 `(?<!相)等(?=[，。；、\s]|$)`；`相关` 排除 `相关文档` 路径后按独立词匹配；其余 17 个词按子串匹配。
- 所有阈值必须是十进制数字；所有路径必须是仓库相对路径；所有文案必须逐字给出；所有标识符必须给出正则或枚举。
- 规则行格式：`| 规则ID | 规则 | 判定证据 | 校验器 |`。校验器必须是 0.4 登记的 ID。

### 0.4 校验器登记表

| 校验器 | 类型 | 落地物 | 执行命令 | 通过判据 |
|---|---|---|---|---|
| V-LINT-01 | ESLint | `frontend/eslint.config.js` | `cd frontend && npm run lint` | exit 0；0 error；0 warning |
| V-DEP-01 | dependency-cruiser | `frontend/.dependency-cruiser.js` | `cd frontend && npm run arch:check` | exit 0；0 forbidden；0 circular；0 orphan |
| V-ARCH-01 | ArchUnit + JUnit | `backend/src/test/java/com/guijian/guangxi/arch/ArchitectureBoundaryTest.java` | `cd backend && mvn -q test -Dtest=ArchitectureBoundaryTest` | 0 failures |
| V-TEST-01 | JUnit 单元与集成测试 | `backend/src/test/java/**` | `cd backend && mvn -q test` | 0 failures |
| V-CHK-01 | Checkstyle | `backend/config/checkstyle.xml` | `cd backend && mvn -q checkstyle:check` | 0 violations |
| V-CT-01 | Spectral | `api/.spectral.yaml` | `cd frontend && npx spectral lint ../api/openapi.yaml --ruleset ../api/.spectral.yaml` | 0 errors |
| V-CT-02 | openapi-typescript + tsc | `frontend/package.json` 的 `api:gen`、`typecheck` | `cd frontend && npm run api:gen && git diff --exit-code -- src/api/generated && npm run typecheck` | exit 0；diff 为空 |
| V-CT-03 | JUnit 契约覆盖 + springdoc 结构比对 | `backend/src/test/java/com/guijian/guangxi/contract/ContractCoverageTest.java` | `cd backend && mvn -q test -Dtest=ContractCoverageTest` | 0 failures |
| V-CT-04 | oasdiff | CI `contract` job | `git show origin/master:api/openapi.yaml > /tmp/base-openapi.yaml && oasdiff breaking /tmp/base-openapi.yaml api/openapi.yaml --fail-on ERR` | exit 0 |
| V-CI-01 | 功能边界脚本 | `scripts/ci/check-feature-boundaries.mjs` | `node scripts/ci/check-feature-boundaries.mjs` | exit 0 |
| V-CI-02 | 文档一致性脚本 | `scripts/ci/check-doc-consistency.mjs` | `node scripts/ci/check-doc-consistency.mjs` | exit 0 |
| V-CI-03 | 体量与重复率脚本 | `scripts/ci/check-size.mjs` + jscpd | `node scripts/ci/check-size.mjs` | exit 0 |
| V-CI-04 | 环境变量契约脚本 | `scripts/ci/check-env-contract.mjs` | `node scripts/ci/check-env-contract.mjs` | exit 0 |
| V-CI-05 | 密钥与 Git 卫生 | gitleaks + `git check-ignore` | `gitleaks detect --redact --exit-code 1` | exit 0 |
| V-E2E-01 | Playwright 演示矩阵 | `frontend/e2e/demo-availability.spec.js` | `cd frontend && npx playwright test e2e/demo-availability.spec.js` | 7/7 pass |
| V-E2E-02 | Playwright 3D 生命周期 | `frontend/e2e/three-lifecycle.spec.js` | `cd frontend && npx playwright test e2e/three-lifecycle.spec.js` | pass |
| V-DOC-01 | 本文件自校验脚本 | `scripts/ci/check-boundaries-doc.mjs` | `node scripts/ci/check-boundaries-doc.mjs` | exit 0 |
| V-MAN-01 | 标准化人工清单 | 本文附录 D | 逐项执行 | 100% YES，附命令输出或截图 |

上述落地物在重构阶段必须存在；任一缺失 = EN-04 失败。

### 0.5 变更与豁免

- 不设豁免名单。
- 用于规避本文件规则的 `eslint-disable`、`@SuppressWarnings`、`@Disabled`、`test.skip`、`continue-on-error`、`|| true`，一律判定失败。
- 变更流程：架构守门人书面批准 → 本文件版本号变更 → 同一 PR 更新对应校验器、阈值、基线 → 变更记录追加一行。
- 兼容新增：版本号 +0.1.0；不兼容变更：版本号 +1.0.0。
- 业务 PR 修改受保护文件 → CI 失败，必须追加 `boundary-change` 标签并由 CODEOWNERS 批准。
- 规则冲突：以更严格者为准。

### 0.6 术语

- 机械校验：命令 exit code 或脚本输出的二元结论，不依赖评审者主观判断。
- 门禁：CI 中阻断合并的必过检查。
- 降级：外部依赖失败时切换到预定义替代路径，核心流程不中断。
- 核心演示流程：3D 浏览 → 点击省份 → AI 问答 → 语音输出。
- 会话：匿名 `sessionId` + `sessionToken`，无账号体系。
- 契约：`api/openapi.yaml`。
- 发布构建：`npm run build` 产物 + `mvn package` 产物。
- 空响应：无 `delta`、无 `sources`、无 `plan`、无 `sentence` 的流。

---

## 1. 系统上下文边界

本章定义系统做什么、不做什么、依赖谁、依赖失败时怎么办。所有集合均为封闭集合。

### 1.1 系统定位

本系统是面向第九届传智杯的广西文旅 AI Web 演示系统：省域 3D 地图 → 四城九景 → 景点详情，叠加 RAG 问答、AI 讲解员、路线规划、多模态识景、唤醒风景。系统为匿名、只读、无交易、无 UGC 的演示型 Web 应用。

### 1.2 必须实现的功能集合

| 功能ID | 功能 | 最小验收行为（可观测） | 判定证据 | 校验器 |
|---|---|---|---|---|
| MUST-01 | 省域 3D 导览 | `/` 渲染 `[data-testid="map-3d"]`；广西 14 市浮雕；百色、南宁、桂林、北海 4 个 `[data-testid="city-node-{cityId}"]` 可点击并进入城市视图 | E2E-DEMO-01 步骤 1-3；`content/geojson/guangxi.json` 的 features 数量为 14 | V-E2E-01 |
| MUST-02 | 2D SVG 降级地图 | WebGL 不可用时 `[data-testid="map-2d"]` 存在且标签名为 `svg`；4 城与 9 景点节点全部存在并可点击；AI 问答、讲解、语音可用 | E2E-DEMO-02；`map-2d` 的 `tagName === "svg"`；9 个 `attraction-node-*` 均能打开 `attraction-view` | V-E2E-01 |
| MUST-03 | 四城九景浏览 | `content/cities.json` 恰含 4 个 cityId；`content/attractions/*.json` 恰含 9 个 attractionId；每个 `cityId` 属于四城枚举 | V-CI-01 输出 `cities=4 attractions=9` | V-CI-01 |
| MUST-04 | RAG 多轮问答 | `POST /api/chat` 的 operationId 为 `chatStream`；单次流至少 1 个 `sources`、1 个 `delta`、1 个 `done`；同一 token 的第 2 轮请求可引用第 1 轮实体 | E2E-DEMO-01；后端集成测试断言第 2 轮 prompt 含第 1 轮实体 | V-E2E-01、V-TEST-01 |
| MUST-05 | AI 讲解员 | `POST /api/narrate` 的 operationId 为 `narrateStream`；单次流至少 1 个 `sentence`；`[data-testid="narrator-box"]` 可见；点击播放触发 TTS 调用 | E2E-DEMO-01 步骤 7-8 | V-E2E-01 |
| MUST-06 | 路线规划 Agent | `POST /api/plan` 的 operationId 为 `planStream`；单次流至少 1 个 `plan`；`[data-testid="plan-card"]` 可见；`days` 长度等于请求 `days` | E2E-DEMO-01 步骤 9 | V-E2E-01 |
| MUST-07 | 多模态识景 | `POST /api/vision` 的 operationId 为 `analyzeImage`；`[data-testid="vision-result"]` 可见；请求图片解码后 ≤5 MiB；请求体不落盘 | E2E-DEMO-01 步骤 10；后端测试断言无文件写入 | V-E2E-01、V-TEST-01 |
| MUST-08 | 唤醒风景 | `content/assets/attractions/` 存在 9 个 `.mp4`；`[data-testid="awaken-video"]` 可见；加载失败显示 `[data-testid="awaken-fallback"]` | V-CI-01 输出 `videos=9`；E2E-DEMO-01 步骤 11 | V-E2E-01、V-CI-01 |
| MUST-09 | 语音输入 | `[data-testid="mic-button"]` 存在；浏览器支持时点击进入识别；不支持时 `disabled` 且 tooltip 为附录 C 文案 | E2E-DEMO-02 断言 `mic-button` 存在且交互状态与浏览器能力一致 | V-E2E-01 |
| MUST-10 | 数据大屏 | `/screen` 路由可访问；`[data-testid="screen-view"]` 可见；3D 不可用时显示 `[data-testid="screen-2d"]` | E2E-DEMO-02 | V-E2E-01 |
| MUST-11 | 会话生命周期 | `POST /api/session` 返回 `sessionId`、`sessionToken`、`expiresAt`；401 可自动重建；TTL 为 30 分钟 | E2E-DEMO-03；后端会话测试 | V-E2E-01、V-TEST-01 |
| MUST-12 | 内容只读 API 与健康检查 | `GET /api/cities`、`GET /api/foods`、`GET /api/attractions/{attractionId}`、`GET /api/geojson/{name}`、`GET /api/health` 全部存在于契约；`/api/cities`、`/api/foods`、`/api/attractions/{attractionId}` 的 200 响应必须引用 `ContentObject`；`ContentObject` 至少含 `id`（1-64 字符）与 `name`（1-128 字符）两个必填字段 | V-CT-03 路径集合相等；契约测试断言 ContentObject.required 恰为 [id, name]，且 id/name 的 maxLength 分别为 64/128 | V-CT-03、V-CT-01 |
| MUST-13 | 统一降级提示 | 2D、会话、LLM、TTS、Vision 五类降级提示均带 `data-testid`，且不阻塞地图与输入框 | E2E-DEMO-02 至 E2E-DEMO-06 | V-E2E-01 |

规则 SC-01：必须实现的功能集合为 MUST-01 至 MUST-13，缺一即失败。

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| SC-01 | MUST-01 至 MUST-13 全部存在并通过各自判定证据 | E2E 报告 7/7 pass；契约测试 0 failures；功能边界脚本输出 `must=13 pass=13` | V-E2E-01、V-CT-03、V-CI-01 |

### 1.3 绝对禁止实现的功能集合

| 禁止ID | 禁止功能 | 判定信号（机械） |
|---|---|---|
| FORBID-01 | 酒店、机票、火车票、门票预订 | `openapi.yaml` 路径出现 `/hotel`、`/flight`、`/train`、`/booking`、`/ticket`；依赖出现 OTA SDK |
| FORBID-02 | 支付、订单、退款、发票、会员 | 路径出现 `/pay`、`/order`、`/refund`、`/invoice`、`/vip`；依赖出现 `stripe`、`alipay`、`wxpay` |
| FORBID-03 | UGC 社区 | 路径出现 `/post`、`/comment`、`/like`、`/follow`、`/message`、`/feed`；数据库依赖出现 |
| FORBID-04 | 账号、登录、第三方 OAuth、实名认证 | 路径出现 `/login`、`/register`、`/oauth`、`/user`、`/profile`；依赖出现 JWT、OAuth 客户端 |
| FORBID-05 | 用户图片或文件持久化、multipart 上传 | `multipart/form-data` 出现；请求体写入磁盘；路径出现 `/upload` |
| FORBID-06 | 实时导航、定位、轨迹 | `navigator.geolocation` 出现；路径出现 `/navigate`、`/route`、`/location` |
| FORBID-07 | 后台管理、CMS、内容在线编辑 | 路径出现 `/admin`；出现 PUT、PATCH、DELETE 方法；内容写入接口 |
| FORBID-08 | 广告、联盟、第三方追踪 | 依赖出现广告 SDK、分析 SDK；`index.html` 出现外部脚本 |
| FORBID-09 | 直播、短视频上传、点播平台 | 路径出现 `/live`、`/stream/upload`；视频来源不是 `content/assets/attractions/*.mp4` |
| FORBID-10 | 外部内容爬取、抓取、代理 | 路径出现 `/crawl`、`/scrape`、`/proxy`；运行时出站主机不在 SC-03 白名单 |
| FORBID-11 | 数据库、ORM、缓存中间件 | `pom.xml` 出现 JDBC、JPA、MyBatis、Redis；`application.yml` 出现 `spring.datasource` |
| FORBID-12 | 前端密钥与外部 CDN | `VITE_*KEY*`、`VITE_*SECRET*` 出现；`VITE_*TOKEN*` 出现（**阶段 10 同步**：原口径「任何 `VITE_*TOKEN*` 出现即失败」→ 现状「`VITE_DEMO_TOKEN` 例外——阶段 9-1 批准的非机密演示标识，会进入前端 bundle，仅用于防误调用，须在 README 如实说明；其余 `VITE_*TOKEN*` 仍禁止」，依据 commits `37a892d` / `4bac91f`、`docs/阶段9-验收报告.md` §2.2/§六）；`sk-` 出现；`index.html` 出现 `http://` 或 `https://` 的 script 或 link |

规则 SC-02：绝对禁止实现的功能集合为 FORBID-01 至 FORBID-12，任一出现即失败。

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| SC-02 | FORBID-01 至 FORBID-12 全部为 0 命中；OpenAPI 路径集合、前端路由集合、依赖集合均为封闭白名单 | `check-feature-boundaries.mjs` 输出 `forbidden=0`；路径白名单等于 11 条（见 CT-02）；前端路由白名单等于 `/`、`/screen` | V-CI-01 |

### 1.4 外部依赖枚举与降级契约

运行时出站主机白名单：`open.bigmodel.cn`。测试环境允许 `localhost` 与 `127.0.0.1`。白名单外主机 = SC-03 失败。

| 依赖ID | 外部依赖 | 用途 | 故障判定（可观测） | 降级行为 | 响应规则 | 用户提示（逐字） | 校验器 |
|---|---|---|---|---|---|---|---|
| EXT-01 | 智谱 LLM Chat Completions（`LLM_BASE_URL` + `LLM_MODEL`） | 问答、讲解、路线规划流式生成 | 连接 >3000ms；首 token >8000ms；总时长 >60000ms；HTTP 5xx；HTTP 429；HTTP 401；HTTP 403；JSON 解析失败；流中断 | T1 `LLM_MODEL` → T2 `LLM_FALLBACK_MODEL` → T3 本地离线模板（拼接 `content/` 的 `summary` 与 `narrative`） | HTTP 200 SSE；先发 `degraded` 再发 `done`；响应头 `X-Degraded: llm`、`X-Model: stub` | `AI 服务暂时不可用，已切换至离线讲解模式。`（`degraded-banner`） | V-E2E-01 |
| EXT-02 | 智谱 Vision（`LLM_VISION_MODEL`） | 多模态识景 | 连接 >8000ms；HTTP 非 2xx；base64 解析失败 | 返回匹配景点的 `summary` 与 `narrative.geo` 前 120 字；无匹配时返回固定离线文案 | HTTP 200 JSON `DegradedEnvelope`（`degraded=true`、`code=VISION_UNAVAILABLE`、`message`、`requestId`）；响应头 `X-Degraded: vision` | `识景服务暂时不可用，请稍后重试；你仍可查看景点图文介绍或直接向 AI 提问。`（`vision-degraded`） | V-E2E-01 |
| EXT-03 | 智谱 Embedding（`LLM_EMBEDDING_MODEL`） | RAG 向量检索 | 连接 >3000ms；HTTP 非 2xx | 关键词检索（对 `content/` 的 JSON 做分词匹配） | HTTP 200；响应头 `X-RAG-Mode: keyword`；无用户提示 | 无 | V-TEST-01 |
| EXT-04 | 智谱 TTS（`TTS_BASE_URL` + `TTS_MODEL`） | 讲解语音合成 | 连接 >5000ms；HTTP 429；HTTP 5xx；余额不足；空音频 | 浏览器 `speechSynthesis`；浏览器不支持时字幕模式 | HTTP 200 `audio/wav` 或 JSON `DegradedEnvelope`（`code=TTS_UNAVAILABLE`）；响应头 `X-Degraded: tts` | `本地语音`（`tts-mode-local`）；浏览器不支持时 `语音暂不可用，已切换为字幕模式。`（`tts-mode-subtitle`） | V-E2E-01 |
| EXT-05 | 浏览器 WebGL | 3D 渲染 | `getContext("webgl2")` 与 `getContext("webgl")` 均返回 `null`；`webglcontextlost` 事件 | 切换为 2D SVG 地图 | 前端切换；无 HTTP 调用 | `当前浏览器不支持 3D，已切换为 2D 地图；AI 问答与语音讲解不受影响。`（`fallback-2d-notice`） | V-E2E-01 |
| EXT-06 | 浏览器 speechSynthesis | 本地语音合成 | `speechSynthesis` 不存在；`speak()` 抛错；无可用 voice | 字幕模式 | 前端切换；无 HTTP 调用 | `语音暂不可用，已切换为字幕模式。`（`tts-mode-subtitle`） | V-E2E-01 |
| EXT-07 | 浏览器 SpeechRecognition | 语音输入 | `SpeechRecognition` 与 `webkitSpeechRecognition` 均不存在；权限拒绝；`onerror` | 键盘输入 | 麦克风按钮 `disabled` | `当前浏览器不支持语音输入，请使用键盘输入。`（`mic-disabled` tooltip） | V-E2E-01 |
| EXT-08 | 浏览器 sessionStorage | 会话凭证存储 | 写入抛错（隐私模式、quota） | 内存存储 | 前端切换；无 HTTP 调用 | 无 | V-E2E-01 |
| EXT-09 | 本地 `content/` JSON | 内容、检索、离线降级 | 文件缺失；JSON 解析失败；必填字段缺失 | 该内容返回 404；RAG 跳过该块；`/api/health` 返回 `DEGRADED` | HTTP 404 `CONTENT_NOT_FOUND`；健康检查 200 `DEGRADED` | `内容加载失败，请刷新重试。`（`content-error`） | V-CT-03 |
| EXT-10 | 本地唤醒视频 | 唤醒风景 | 404；解码失败 | 静态封面图；播放按钮 `disabled` | 前端切换；无 HTTP 5xx | `视频暂不可用，已为你保留静景。`（`awaken-fallback`） | V-E2E-01 |
| EXT-11 | 即梦、可灵（离线素材生产） | 生成 `content/assets/attractions/*.mp4` | 不属于运行时依赖 | 运行时只读本地 mp4；凭证不得进入运行时 | 无运行时调用 | 无 | V-CI-01、V-CI-05 |

规则 SC-03：外部依赖完整集合为 EXT-01 至 EXT-11；运行时出站主机仅允许 `open.bigmodel.cn`；测试环境仅允许追加 `localhost`、`127.0.0.1`。

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| SC-03 | EXT-01 至 EXT-11 的降级行为、响应规则、用户提示与表内逐字一致；`backend/src/main/java/**` 的 `https://` 主机解析结果 ⊆ 白名单 | 脚本输出 `hosts=[open.bigmodel.cn]`；E2E 故障注入 7/7 pass | V-CI-01、V-E2E-01 |

### 1.5 降级响应与提示统一规则

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| SC-04 | 上游失败不得映射为浏览器可见 5xx；必须返回 HTTP 200 并携带 `degraded` 语义；每个 SSE 流必须以 `done` 或 `error` 终止；本规则约束上游失败（LLM/TTS/Vision/content 数据）；`INTERNAL_ERROR` 500 不受本规则约束，但 E2E 用例设计必须保证不触发 500；触发即判定 E2E 失败 | E2E 断言浏览器收到的 `/api/**` 状态码 ∈ {200,400,401,404,413,415,429}；每个流有且仅有 1 个终态事件 | V-E2E-01 |
| SC-05 | 所有降级提示必须为非模态；禁止 `el-dialog`、`alert`、`confirm`；同一 `code` 在 60 秒内最多提示 1 次；禁止出现 `充值`、`余额`、`API Key`、`升级`、`套餐` 字样；前端必须按 `code` 映射附录 C 文案，不得直接展示服务端 `message` 作为降级提示 | E2E 断言提示可见且地图可点击；`frontend/src` 中禁用字样命中数为 0；同一故障重复触发 2 次只出现 1 次提示 | V-E2E-01、V-CI-01 |

### 1.6 配置与密钥边界

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| SC-06 | `.env.example` 是唯一环境变量模板；其变量集合与附录 B 完全相等；后端变量子集（附录 B 中除 `VITE_*` 外的 18 个变量）与 `application.yml` 的 `${VAR}` 集合完全相等；前端变量子集恰好为 `VITE_API_BASE_URL`、`VITE_DEMO_TOKEN`（非机密演示标识）；`.env` 由后端启动时自动加载（`DotenvEnvironmentPostProcessor`，`./.env` → `../.env` → `backend/.env`，最低优先级注入，进程环境变量优先，日志不打印值）；`frontend/.env.example` 为前端独立模板。**阶段 10 同步**：原口径「后端 20 个变量、前端仅 `VITE_API_BASE_URL`+`VITE_E2E`、`.env` 不被后端自动加载、首行逐字包含 `本模板不会被后端自动加载；请通过进程环境变量注入。`」→ 现状「后端 18 个变量、前端 `VITE_API_BASE_URL`+`VITE_DEMO_TOKEN`、`.env` 自动加载、`.env.example` 首行改为使用说明」，依据 commits `37a892d` / `870671c` / `4bac91f`、`docs/阶段9-验收报告.md` §2.1 / `docs/P2-backlog.md`；未配置 `DEMO_TOKEN` 时启动打印 WARN 并禁用 `X-Demo-Token` 通道（不静默放行）。 | 环境变量契约脚本输出 `missing=0 extra=0 frontend_extra=0`；`npm run check:js-declarations` 不涉及本项；`docs/阶段9-验收报告.md` §三 全新机器 11 步验证 `.env` 加载与 `X-Demo-Token` 行为 | V-CI-04（规划中，未落地；当前以阶段 9 全新机器验证替代） |
| SC-07 | 禁止 `VIDEO_API_KEY` 出现在运行时模板；即梦、可灵凭证仅允许在仓库外使用；前端仅允许 `VITE_API_BASE_URL` 与 `VITE_DEMO_TOKEN`（非机密演示标识，阶段 9-1 批准），禁止 `VITE_*KEY*`、`VITE_*SECRET*` 与任何真实 Token/密钥。**阶段 10 同步**：原口径「前端仅允许 `VITE_API_BASE_URL` 与 `VITE_E2E`，禁止 `VITE_*KEY*`、`VITE_*TOKEN*`、`VITE_*SECRET*`」→ 现状「允许非机密 `VITE_DEMO_TOKEN`（会进入前端 bundle，README 如实说明，仅防误调用；生产部署改为会话鉴权），`VIDEO_API_KEY` 已从 `.env.example` 删除（`37a892d`），其余 `VITE_*TOKEN*`/`VITE_*KEY*`/`VITE_*SECRET*` 仍禁止」，依据 commits `37a892d` / `4bac91f`、`docs/阶段9-验收报告.md` §2.2/§六 | `grep -R "VIDEO_API_KEY"` 命中数为 0（`.env.example` 已删）；`.env.example` / `frontend/.env.example` 仅含占位符；`git ls-files` 无 `.env` / `frontend/.env*` | V-CI-04（规划中，未落地；当前以 37a892d 提交与阶段 9 验收核对） |
| SC-08 | 密钥不得入库、不得入日志；`.gitignore` 必须包含 `.env`、`backend/Key`、`*.log`、`logs/`；`git ls-files` 不得包含上述文件 | gitleaks exit 0；`git check-ignore -q .env`、`git check-ignore -q backend/Key`、`git check-ignore -q logs/audit.jsonl` 均 exit 0 | V-CI-05 |
| SC-09 | 文档与实现一致：README 与 `相关文档/**` 的反引号路径必须存在；反引号中以 `.java` 结尾的路径必须存在；以 `Adapter`、`Service`、`Controller`、`Agent`、`Registry`、`Config`、`Application` 结尾的标识符必须在 `backend/src/main/java/**` 存在同名 `.java`；文档 API 路径必须 ⊆ `api/openapi.yaml`；文档命令必须存在；Markdown 链接必须可解析；`LlmProvider`、`attractions.json` 命中数为 0；`frontend/src/**` 中 `BLOOM` 命中数为 0；README 的 draw calls 表中 `优化后（实测）` 列数字必须与 `相关文档/selfcheck/hardware-fps.json` 的 `home.stat`、`city.stat` 中 `Calls` 数值相等 | 文档一致性脚本输出 `broken_paths=0 broken_symbols=0 unknown_apis=0 broken_links=0 stale_tokens=0 drawcall_mismatch=0` | V-CI-02 |

SC-09 路径解析规则：以 `./`、`../` 开头的路径相对于文档所在目录；其余路径相对于仓库根；包含 `{`、`<`、`*`、`$` 的模板路径跳过；`http://`、`https://` 开头的 URL 跳过。命令解析规则：`npm run X` 的 X 必须存在于 `frontend/package.json` 的 `scripts`；`mvn X` 的 X 必须为 Maven 生命周期阶段或 `backend/pom.xml` 中已配置的插件目标。

### 1.7 依赖白名单与运行模式

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| SC-10 | `frontend/package.json` 的 `dependencies` 与 `devDependencies` 并集 ⊆ 附录 A；`backend/pom.xml` 的依赖坐标 ⊆ 附录 A；白名单外依赖命中数为 0 | 功能边界脚本输出 `deps_extra=0` | V-CI-01 |
| SC-11 | `LLM_PROVIDER` ∈ {`stub`,`zhipu`}；`TTS_PROVIDER` ∈ {`stub`,`zhipu`}；`stub` 模式必须在无网络、无 Key 条件下完成核心演示流程；`zhipu` 模式 Key 只从 `LLM_API_KEY`、`TTS_API_KEY` 读取 | `stub` 模式 7/7 pass；`zhipu` 模式故障注入 7/7 pass；代码中 `sk-` 命中数为 0 | V-E2E-01、V-CI-05 |

---

## 2. 前端依赖方向（不可逆约束）

### 2.1 分层定义

| 层 | 目录 | 职责 | 允许的 npm 依赖 |
|---|---|---|---|
| L0 | `frontend/src/types/**` | 纯类型、JSDoc 类型 | 无 |
| L1 | `frontend/src/api/generated/**` | OpenAPI 生成类型 | 无 |
| L2 | `frontend/src/services/**` | HTTP 与 SSE 调用；`src/services/http.ts` 为唯一 HTTP 入口 | 生成的类型、`@/config` |
| L3 | `frontend/src/composables/**` | 可复用状态与副作用编排 | Vue、`@/services`、`@/three` 门面、`@/types`、`@/config` |
| L3S | `frontend/src/stores/**` | Pinia 全局状态 | Pinia、`@/services`、`@/types`、`@/config` |
| L4 | `frontend/src/components/**` | 展示组件；入边仅限 `views/**`，出边仅限 `@/composables`、`@/three` 门面、`@/types`、`@/config`、`@/styles`；禁止导入 `@/services`、`@/stores`、`@/api`、其他 `components/**`。 | Vue、`@/composables`、`@/three` 门面、`@/types`、`@/config`、`@/styles` |
| L5 | `frontend/src/views/**` | 页面编排 | Vue、`@/components`、`@/composables`、`@/stores`、`@/types`、`@/config`、`@/styles` |
| R | `frontend/src/three/**` | Three.js 渲染层 | `three`、`three/examples/jsm` 白名单、`d3-geo`、`@/types`、`@/config` |
| U | `frontend/src/config/**`、`frontend/src/directives/**`、`frontend/src/styles/**` | 叶子工具 | `@/types`、`@/config` |
| RT | `frontend/src/router/**` | 路由表 | `@/views` |

### 2.2 允许依赖矩阵

行 = 导入方；列 = 被导入方。`YES` = 允许；`NO` = 禁止。

| 导入方 \ 被导入 | types | api/generated | services | three | composables | stores | components | views | config | styles |
|---|---|---|---|---|---|---|---|---|---|---|
| types | NO | NO | NO | NO | NO | NO | NO | NO | NO | NO |
| api/generated | NO | NO | NO | NO | NO | NO | NO | NO | NO | NO |
| services | YES | YES | NO | NO | NO | NO | NO | NO | YES | NO |
| three | YES | NO | NO | YES | NO | NO | NO | NO | YES | NO |
| composables | YES | NO | YES | YES | YES | NO | NO | NO | YES | NO |
| stores | YES | NO | YES | NO | NO | YES | NO | NO | YES | NO |
| components | YES | NO | NO | YES | YES | NO | NO | NO | YES | YES |
| views | YES | NO | NO | NO | YES | YES | YES | NO | YES | YES |
| router | NO | NO | NO | NO | NO | NO | NO | YES | NO | NO |
| directives | YES | NO | NO | NO | NO | NO | NO | NO | YES | NO |
| config | YES | NO | NO | NO | NO | NO | NO | NO | YES | NO |

补充：

- `frontend/src/main.js` 仅允许导入 `@/App.vue`、`@/router`、`@/stores`、`@/styles`、`@/config`；`frontend/src/App.vue` 仅允许导入 `@/router`、`@/stores`、`@/styles`、`@/config`。
- `src/styles/**` 仅允许 `@import` 其他 CSS 或静态资源；禁止导入任何 `.js`、`.vue`、`.ts`。
- `src/api/generated/**` 由 `openapi-typescript` 生成；禁止手工编辑。
- `src/three` 列中的 `YES` 指同层文件之间允许相对导入。

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| FD-01 | 分层目录与 2.1 表完全一致；目录名称、层级不得新增或重命名 | dependency-cruiser 输出 0 个未知层目录 | V-DEP-01 |
| FD-02 | 2.2 矩阵中所有 `NO` 单元格必须为 0 条导入边 | `depcruise` 输出 `forbidden=0`；ESLint 输出 0 error | V-DEP-01、V-LINT-01 |

### 2.3 禁止依赖边

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| FD-03 | `views/**` 禁止导入 `services/**`、`api/**`、`three/**` | `grep -R "from '@/services\|from '@/api\|from '@/three" frontend/src/views` 命中数为 0 | V-DEP-01 |
| FD-04 | `components/**` 只能被 `views/**` 导入；`components/**` 之间禁止互相导入；组件的组合只能在 `views/**` 通过模板、props、slots 完成 | dependency-cruiser 的 `components` 入边来源集合等于 `{views}`；`components` 内部互导边数为 0 | V-DEP-01 |
| FD-05 | `components/**` 禁止导入 `services/**`、`stores/**`、`api/**`、`router/**`、`views/**` | 对应 forbidden 规则命中数为 0 | V-DEP-01 |
| FD-06 | `composables/**` 禁止导入 `stores/**`、`components/**`、`views/**`、`api/**` | 对应 forbidden 规则命中数为 0 | V-DEP-01 |
| FD-07 | `services/**` 禁止导入 Vue、Pinia、Element Plus、`three/**`、`composables/**`、`stores/**`、`components/**`、`views/**` | `services` 的第三方导入集合 ⊆ {`@/types`,`@/api/generated`,`@/config`} | V-DEP-01 |
| FD-08 | `stores/**` 仅允许导入 `services/**`、`types/**`、`config/**`；禁止导入 `composables/**`、`components/**`、`views/**` | 对应 forbidden 规则命中数为 0 | V-DEP-01 |
| FD-09 | `types/**` 的 `import` 语句数为 0；`api/generated/**` 的 src 内部导入数为 0；`directives/**` 仅允许 `types`、`config`；`router/**` 仅允许 `views`；`three/**` 禁止导入 Vue 层 | 对应 forbidden 规则命中数为 0；`grep -R "^import" frontend/src/types` 命中数为 0 | V-DEP-01、V-LINT-01 |

### 2.4 导入语法

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| FD-10 | 跨目录导入仅允许 `@/` 别名；同目录导入仅允许 `./`；`../` 前缀命中数为 0 | ESLint `no-restricted-imports` 的 `patterns: ["../*"]` 输出 0 error | V-LINT-01 |
| FD-11 | 模块依赖图必须无环；循环依赖数为 0 | `depcruise` 输出 `circular=0` | V-DEP-01 |

### 2.5 零豁免与目录白名单

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| FD-12 | 边界规则禁止使用 `eslint-disable`、`eslint-disable-next-line`、`eslint-disable-line` 规避；命中数为 0 | `grep -R "eslint-disable" frontend/src` 命中数为 0 | V-LINT-01、V-CI-01 |
| FD-13 | `frontend/src/` 一级条目仅允许 `api`、`components`、`composables`、`config`、`directives`、`router`、`services`、`stores`、`styles`、`three`、`types`、`views`、`App.vue`、`main.js`；新增一级条目必须走变更流程 | 脚本输出 `src_entries_extra=0` | V-CI-01 |

### 2.6 违约判定

- 任一 `NO` 边出现 = 重构失败。
- `views` 直接导入 `services` = 重构失败。
- `components` 被非 `views` 模块导入 = 重构失败。
- `components` 直接导入 `services` 或 `stores` = 重构失败。
- `eslint-disable` 规避边界 = 重构失败。

---

## 3. 后端请求处理顺序（不可逆约束）

### 3.1 固定执行链路

```text
HTTP 请求
  → AuditFilter（order=50，环绕）
  → AuthFilter（order=100）
  → RateLimitFilter（order=200）
  → InputValidationFilter（order=300）
  → Controller
  → Service
  → LLM Adapter
  → HTTP 响应
```

- 数字越小越先进入。
- `AuditFilter` 在 order=50 进入，环绕全部请求，落盘发生在业务与 LLM 调用完成后。
- 四个过滤器统一通过 `FilterRegistrationBean` 注册，`setOrder` 分别为 Auth=100、RateLimit=200、InputValidation=300、Audit=50；禁止用 `@Component` 自动排序。
- 非业务过滤器仅允许 CORS（`Ordered.HIGHEST_PRECEDENCE`）与错误分发；禁止插入 100 至 400 之间。
- 拒绝路径的审计机制：AuthFilter/RateLimitFilter/InputValidationFilter 任一拒绝时，向 HttpServletRequest 写入 attribute `audit.stage`（值分别为 `AUTH`/`RATE_LIMIT`/`VALIDATION`）、`audit.result=REJECTED`、`audit.status`。AuditFilter 在 finally 中读取该 attribute 并落盘；未设置 attribute 的请求视为通过全部 Filter，`stage=BUSINESS`、`result=SUCCESS` 或 `FAILED`。禁止在单个 Filter 内直接调用 AuditWriter。

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| BE-01 | 自定义业务过滤器恰为 `AuthFilter`、`RateLimitFilter`、`InputValidationFilter`、`AuditFilter` 四个；四个过滤器统一通过 `FilterRegistrationBean` 注册，`setOrder` 分别为 Auth=100、RateLimit=200、InputValidation=300、Audit=50（环绕）；禁止用 `@Component` 让 Spring 自动排序；链路顺序不可调整 | 反射测试断言 4 个类存在且 setOrder 值完全相等；`@Component` 命中数为 0；`FilterRegistrationBean` 存在；任何新增 100 至 400 之间的过滤器导致失败 | V-ARCH-01 |
| BE-02 | 四个过滤器均匹配 `/api/**`；鉴权白名单仅两条：`/api/session`（会话创建，本身不能要求 token）、`/api/health`（健康检查，供前端与 E2E 探测）；其余 `/api/**` 全部鉴权，无例外；`/actuator/**` 不经过 `/api/**` 的 Filter 链，由 Spring Actuator 独立管理，不进入 `api/openapi.yaml`；OPTIONS 预检由 CORS filter 在 Auth 之前处理，不计入业务白名单；白名单增删必须改本文件并走 CODEOWNERS 审批 | MockMvc 断言 OPTIONS 200、`/api/health` 200（无 token 也可）、`/api/session` 200（无 token 也可）、无 token 的 `/api/chat` 401、无 token 的 `/api/cities` 401 | V-ARCH-01 |
| BE-03 | 鉴权凭证仅允许请求头 `X-Session-Token`；token 正则 `^[A-Za-z0-9_-]{43}$`；token 不得出现在 query、cookie、body；`sessionId` 不得由客户端提交；所有 POST `/api/**` 请求体禁止出现 `sessionId` 字段；会话标识仅由 `X-Session-Token` 头传递。 | MockMvc 断言 body 携带 `sessionId` 返回 400 `INVALID_ARGUMENT`；日志中 token 出现次数为 0 | V-ARCH-01、V-CT-03 |
| BE-04 | 缺失 token 返回 401 `AUTH_REQUIRED`；无效或过期 token 返回 401 `SESSION_EXPIRED`；响应体为 `ErrorEnvelope`；响应头包含 `WWW-Authenticate: Session realm="guijian"` | MockMvc 断言 status、code、schema、header | V-ARCH-01 |
| BE-05 | 限流为固定 60 秒窗口：每 token 30 次；AI 端点每 token 10 次；每 IP 120 次；`POST /api/session` 每 IP 10 次；超限返回 429 `RATE_LIMITED`，响应头 `Retry-After` 为剩余秒数 | 第 31 次请求返回 429；第 11 次 AI 请求返回 429；`Retry-After` 为正整数 | V-ARCH-01 |
| BE-06 | CORS 仅允许 `CORS_ALLOWED_ORIGINS` 中的精确来源；默认 `http://localhost:5173`；禁止 `*`；`allowCredentials=false`；允许头 `Content-Type,X-Session-Token,X-Request-Id`；方法 `GET,POST,OPTIONS` | 预检请求断言 `Access-Control-Allow-Origin` 等于配置值；`*` 命中数为 0 | V-ARCH-01、V-CT-03 |
| BE-07 | `InputValidationFilter` 必须基于 `api/openapi.yaml` 的 requestBody schema 与 path/query parameter schema 校验请求；请求 schema 必须 `additionalProperties: false`；Controller 方法体内禁止出现 `badRequest`、`notFound`、`payloadTooLarge`、`unprocessable` 四类手工 4xx 返回 | 未知字段请求返回 400；`grep -R "badRequest\|notFound\|payloadTooLarge\|unprocessable" backend/src/main/java/**/controller` 命中数为 0；path 参数违反 pattern 返回 400（例如 GET /api/geojson/ABC 返回 400 INVALID_ARGUMENT）；path 参数长度超限返回 400（例如 GET /api/geojson/ 后 33 字符返回 400）；query 参数违反约束返回 400 | V-ARCH-01、V-CT-03、V-CI-01 |
| BE-08 | 请求体上限：`/api/chat`、`/api/narrate`、`/api/plan`、`/api/session`、`/api/tts` 为 16 KiB；`/api/vision` 为 8 MiB；超限返回 413 `PAYLOAD_TOO_LARGE`；无 `Content-Length` 时按实际读取字节计数 | 17 KiB 文本请求返回 413；8 MiB + 1 字节图片请求返回 413 | V-ARCH-01 |

### 3.2 字段级约束

| 端点 | 字段 | 约束 |
|---|---|---|
| `POST /api/chat` | `question` | 去首尾空白后 1 至 500 个 Unicode 码点 |
| `POST /api/chat` | `attractionId` | 可选；正则 `^[a-z0-9-]{3,40}$`；必须存在于 `content/attractions/` |
| `POST /api/narrate` | `attractionId` | 必填；正则 `^[a-z0-9-]{3,40}$`；必须存在 |
| `POST /api/plan` | `days` | 整数 1 至 7 |
| `POST /api/plan` | `budget` | 整数 0 至 100000；可省略 |
| `POST /api/plan` | `tags` | 数组 0 至 4 项；每项 ∈ {`山水`,`红色`,`海滨`,`美食`}；不得重复 |
| `POST /api/vision` | `image` | 前缀正则 `^data:image/(jpeg\|png\|webp);base64,`；解码后 ≤5 MiB |
| `POST /api/vision` | `hint` | 0 至 100 个 Unicode 码点 |
| `POST /api/tts` | `text` | 1 至 2000 个 Unicode 码点 |

所有 POST `/api/**` 请求体的会话标识一律通过 `X-Session-Token` 头传递，**禁止**在请求体出现 `sessionId` 字段；任何端点请求体出现 `sessionId` 视为违反 BE-03，返回 400 `INVALID_ARGUMENT`。

### 3.3 后端包依赖

| 包 | 仅允许依赖 |
|---|---|
| `controller` | `service`、`dto`、`common` |
| `service` | `adapter`、`rag`、`plan`、`tools`、`session`、`dto`、`common` |
| `rag`、`plan`、`tools` | `adapter`、`session`、`dto`、`common` |
| `adapter` | `dto`、`common` |
| `filter` | `security`、`session`、`audit`、`dto`、`common` |
| `security` | `session`、`dto`、`common` |
| `audit` | `common` |
| `session` | `common` |
| `config` | `common` |
| `common` | 无业务包依赖 |

补充：

- 仅 `adapter` 包允许使用 `java.net.http` 或供应商 SDK。
- 仅 `service`、`rag`、`plan`、`tools` 包允许依赖 `adapter`。
- `controller` 禁止依赖 `adapter`、`rag`、`plan`、`tools`、`session`。

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| BE-09 | 包依赖与 3.3 表完全一致；`controller` 对 `adapter` 的依赖边数为 0；`filter` 对 `service`、`adapter` 的依赖边数为 0 | ArchUnit 输出 0 violations | V-ARCH-01 |
| BE-10 | 401、429、400、413 四类拒绝请求不得触达 `service` 与 `adapter`；Mockito 断言 `verifyNoInteractions` 通过；拒绝请求必须写入审计记录，`stage` 分别为 `AUTH`、`RATE_LIMIT`、`VALIDATION`；本条约束的「400」仅指流打开前 / Controller 方法前的参数校验类 400（stage=VALIDATION）；业务态 400（如 UNKNOWN_ATTRACTION「景点不存在」、内容层业务判断）可触达 service 且审计记 stage=BUSINESS、model=null、result=FAILED | MockMvc 四场景测试 0 failures；审计文件对应 4 行；审计记录中 `stage` ∈ {`AUTH`,`RATE_LIMIT`,`VALIDATION`} 的记录，其 `model` 字段必须为 `null`；`grep -c '"model":null' logs/audit.jsonl` ≥ 拒绝请求数；业务态 400（UNKNOWN_ATTRACTION）的审计行 stage=BUSINESS 不计入本条断言 | V-ARCH-01、V-TEST-01 |

### 3.4 审计日志

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| BE-11 | 每个请求恰好 1 条审计记录，写入 `logs/audit.jsonl`；字段为 `ts`、`requestId`、`sessionId`、`method`、`path`、`status`、`stage`、`result`、`durationMs`、`model`、`degraded`；`stage` ∈ {`AUTH`,`RATE_LIMIT`,`VALIDATION`,`BUSINESS`}；`result` ∈ {`SUCCESS`,`REJECTED`,`FAILED`}；无会话时 `sessionId` 为 `null`；无 LLM 调用时 `model` 为 `null`；禁止记录 token、Key、prompt、answer、图片；按天轮转，保留 7 天；`logs/` 不入库 | 四场景请求后文件行数为 4；JSON Schema 校验 0 error；敏感字段命中数为 0 | V-ARCH-01、V-CI-05 |

### 3.5 会话

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| BE-12 | 会话仅存于进程内；禁止 Redis、数据库、文件持久化；TTL 为创建后 30 分钟绝对过期；最大 200 个会话；超出时按最近最少使用淘汰；历史最多 6 轮（user 与 assistant 各 6 条）；清理任务每 60 秒执行 | 创建 201 个会话后 `size() ≤ 200` 且最早会话返回 401；测试 profile `SESSION_TTL_SECONDS=2` 下等待 3 秒返回 401 | V-TEST-01 |

### 3.6 健康检查与请求追踪

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| BE-13 | `GET /api/health` 返回 200 与 `status`、`dependencies`（键恰为 `llm`、`tts`、`content`）、`time`；LLM 或 TTS 不可用时 `status=DEGRADED`；`content` 不可用时 `status=DEGRADED`、`dependencies.content="DOWN"`，HTTP 仍为 200（依据 SC-04：上游失败不得映射为浏览器可见 5xx；content 数据不可用视为上游失败）；本健康检查服务于前端与 E2E，不承担 Kubernetes liveness/readiness 职责；如未来需要 K8s 探针，另开 `/actuator/health` 端点，不进入本契约；健康检查响应不得包含 Key、prompt、answer、图片，仅暴露 `llm/tts/content` 三个依赖的 UP/DOWN 状态；健康检查不得发起外部调用；每个请求生成或透传 `X-Request-Id`，错误体与审计记录均包含该值 | MockMvc 断言 200/DEGRADED（三种依赖 DOWN 场景各一个用例，全部 HTTP 200）、0 次外部调用、响应体不含敏感字段；响应头与错误体 `requestId` 相等；断言测试中 `content` DOWN 时 `dependencies.content="DOWN"` 且 `status=DEGRADED` | V-TEST-01、V-CT-03 |
| BE-14 | SSE 流打开前（AuthFilter/RateLimitFilter/InputValidationFilter 拒绝）返回 HTTP 状态码 + JSON body `{code, message, requestId}`，不打开 SSE 流；SSE 流打开后（模型异常）发送 `event: error`，data 为 `{code, message, requestId, stage}`，发完立即 close。SSE 错误不得落入全局异常处理器 | MockMvc 集成测试：流前拒绝场景 HTTP 状态码 ∈ {401,429,400,413} 且响应体非 SSE；流后异常场景 SSE 事件流中恰有 1 个 `event: error` 且 stream 立即关闭 | V-TEST-01、V-CT-03 |

### 3.7 违约判定

- 过滤器顺序调整 = 重构失败。
- `Controller` 依赖 `adapter` = 重构失败。
- 任意 4xx 在 Controller 方法体内手工返回 = 重构失败。
- 鉴权、限流、输入校验任一不通过仍触达 `Service` = 重构失败。

---

## 4. 3D 渲染层边界

### 4.1 导入白名单

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| GL-01 | 仅 `frontend/src/three/**` 允许导入 `three`、`three/examples/jsm/*`、`d3-geo`；`three/examples/jsm` 仅允许 `controls/OrbitControls.js`、`renderers/CSS2DRenderer.js`、`utils/BufferGeometryUtils.js`；`three/examples/jsm/postprocessing/**` 导入数为 0；`three` 版本必须是精确值 `0.186.1`，不得使用 `^` 或 `~` | ESLint 与 `grep -R` 输出 0 违规；`package.json` 中 `three` 值等于 `0.186.1` | V-LINT-01、V-CI-01 |
| GL-02 | `views/**`、`components/**`、`composables/**`、`services/**`、`stores/**` 禁止出现 `import * as THREE from "three"`、任何形式的 `three` 导入、`THREE.`、`getContext("webgl")`、`getContext("webgl2")`、`WebGLRenderer`、`PerspectiveCamera`、`BufferGeometry`、`TextureLoader`、`Raycaster`、`OrbitControls`。此外，`frontend/src/services/**` 下禁止出现文件名包含 `three` 的文件、路径包含 `/three/` 或 `/webgl/` 的子目录；禁止出现仅做 re-export 的 `export * from '@/three'` 转发文件。 | `grep -R` 输出 0 命中；ESLint `no-restricted-imports` 与 `no-restricted-syntax` 输出 0 error；`find frontend/src/services -iname '*three*' -o -path '*/three/*' -o -path '*/webgl/*'` 输出为空；`grep -rn "export .* from '@/three'" frontend/src/services/` 输出为空。 | V-LINT-01、V-CI-01 |

### 4.2 目录职责

| 目录 | 唯一职责 |
|---|---|
| `frontend/src/three/scene/**` | 场景、相机、光照、渲染循环 |
| `frontend/src/three/geometry/**` | 挤出、顶点合并、LOD、几何构建 |
| `frontend/src/three/texture/**` | 程序化纹理 |
| `frontend/src/three/picking/**` | 射线拾取 |
| `frontend/src/three/lifecycle/**` | 资源登记、销毁、上下文丢失处理 |
| `frontend/src/three/geo/**` | `d3-geo` 投影 |
| `frontend/src/three/index.ts` | 唯一公共门面；只做 re-export 与 `createMapRenderer(options)` 工厂组装，不含具体几何/场景/纹理/拾取/生命周期实现逻辑 |

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| GL-03 | `frontend/src/three/` 下除 `index.ts` 外，所有 `.js` 与 `.ts` 必须位于上述 6 个子目录之一；禁止新增子目录；`index.ts` 行数 ≤120 行；`index.ts` 中禁止 `new THREE.` 实例化；接口定义禁止出现在 `index.ts` | 脚本输出 `three_dirs_extra=0`；`wc -l` 输出 `index.ts` ≤120；`new THREE.` 命中数为 0 | V-CI-01 |

### 4.3 公共门面

`frontend/src/three/index.ts` 仅允许导出以下 2 个符号：

- `createMapRenderer`
- `MapRenderer`

MapRenderer 接口定义（唯一出处，本节）：

`frontend/src/three/lifecycle/MapRenderer.ts` 中的接口必须提供以下 4 个方法：`mount(element: HTMLElement): void`、`resize(): void`、`dispose(): void`、`on(eventName: string, handler: (payload: unknown) => void): () => void`。`on` 返回取消订阅函数。禁止新增第 5 个方法；新增方法必须改本节并走 CODEOWNERS。

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| GL-04 | `src/three/index.ts` 的运行时值导出恰好 1 个（createMapRenderer）；type-only 导出 ≤2 个（MapRenderer 接口 + 至多 1 个辅助类型如 MapRendererOptions）；type-only 导出不计入运行时符号；禁止导出其他符号；禁止导出 `THREE`、`Scene`、`Renderer`、`Camera`、`Geometry`、`Material`、`Texture`；`createMapRenderer(options)` 函数体不得超过 80 行；禁止出现 3 个以上 `if/else if` 分支（防止退化为三份管线的 switch）；views/、components/、stores/ 禁止通过 `@/three/*` 别名或 `../three/` 相对路径深导入 `src/three` 子模块；`composables/` 允许深层导入 `src/three` 的子路径（作为 builder 策略宿主，见 4e-1 裁决）；子模块（geo/geometry/texture/picking/scene/lifecycle）的运行时导出不受本规则约束，可导出工厂函数供 composables 深导入；GL-04 的「运行时值导出恰好 1 个」仅约束 index.ts 门面 | AST 扫描运行时值导出集合恰好 1 个（仅 createMapRenderer），type-only 导出（MapRenderer、MapRendererOptions）另行统计 ≤2 个；AST 扫描 `MapRenderer` 接口方法集合恰好等于 `{mount, resize, dispose, on}`；`grep -R "@/three/" frontend/src/views/ frontend/src/components/ frontend/src/stores/ 命中数为 0（composables/ 与相对路径 ../three/ 不在扫描范围）`；`grep -R "@/three/" frontend/src/views/ frontend/src/components/ frontend/src/stores/` 命中数为 0；`grep -R "\.\./three/" frontend/src/views/ frontend/src/components/ frontend/src/stores/` 命中数为 0；`composables/` 不计入；composables/ 允许通过 `../three/` 相对路径或 `@/three` 别名深导入，两者等价，均不计入违规；子模块导出不计入 GL-04 门面导出统计 | V-LINT-01、V-DEP-01 |
| GL-05 | `src/three/**` 禁止导入 Vue、Pinia、Element Plus、`views`、`components`、`composables`、`stores`、`services`；仅允许 `types`、`config`、`three`、`d3-geo` | dependency-cruiser 输出 0 violations | V-DEP-01 |

### 4.4 生命周期与资源

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| GL-06 | 任意时刻最多 1 个 WebGL 上下文、1 个 `canvas`；`MapRenderer.dispose()` 必须取消 `requestAnimationFrame`、移除事件监听、销毁几何体、材质、纹理、调用 `renderer.dispose()` 与 `renderer.forceContextLoss()`、移除 `canvas`；`MapRenderer` 的 4 方法接口见 `lifecycle/MapRenderer.ts`；`VITE_E2E=1` 时暴露 `window.__GX_3D__`，销毁后其 `activeContexts`、`geometries`、`textures` 均为 0 | `three-lifecycle.spec.js` 连续 mount/dispose 3 次，每次销毁后三个值均为 0，`document.querySelectorAll("canvas").length ≤ 1` | V-E2E-02 |
| GL-07 | `webglcontextlost` 事件发生后 1000ms 内切换为 2D SVG，显示 `fallback-2d-notice`，页面不刷新，AI 输入框保持可用 | E2E-DEMO-07 断言 1000ms 内 `map-2d` 可见且 `chat-input` 可聚焦 | V-E2E-01 |

### 4.5 重复与体量

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| GL-08 | `frontend/src/three/**` 的 jscpd 重复率为 0；任何 ≥30 行、≥50 token 的重复块数为 0；挤出、顶点合并、LOD、纹理、拾取逻辑各只允许 1 份实现；单文件 ≤400 行 | jscpd 输出 `clones=0 percentage=0`；体量脚本输出 `three_over_limit=0` | V-CI-03 |

### 4.6 违约判定

- `views` 或 `components` 直接导入 `three` = 重构失败。
- `THREE.` 出现在 `src/three/` 之外 = 重构失败。
- `dispose()` 后 GPU 资源计数非 0 = 重构失败。
- 3D 逻辑重复块数大于 0 = 重构失败。

---

## 5. 契约唯一来源

### 5.1 唯一事实来源

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| CT-01 | `api/openapi.yaml` 是前后端接口定义的唯一事实来源；文件必须位于仓库根 `api/openapi.yaml`；OpenAPI 版本为 `3.0.3`；`info.version` 为语义化版本；`servers` 为 `[{url: "/"}]`；UTF-8 编码；Spectral 0 error | 文件存在；`openapi: 3.0.3`；Spectral exit 0 | V-CT-01 |

### 5.2 必需接口

| 方法 | 路径 | operationId | 成功媒体类型 |
|---|---|---|---|
| POST | `/api/session` | `createSession` | `application/json` |
| GET | `/api/health` | `getHealth` | `application/json` |
| GET | `/api/cities` | `listCities` | `application/json` |
| GET | `/api/foods` | `listFoods` | `application/json` |
| GET | `/api/attractions/{attractionId}` | `getAttraction` | `application/json` |
| GET | `/api/geojson/{name}` | `getGeoJson` | `application/json` |
| POST | `/api/chat` | `chatStream` | `text/event-stream` |
| POST | `/api/narrate` | `narrateStream` | `text/event-stream` |
| POST | `/api/plan` | `planStream` | `text/event-stream` |
| POST | `/api/vision` | `analyzeImage` | `application/json` |
| POST | `/api/tts` | `synthesizeSpeech` | `audio/wav` 或 `application/json` |

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| CT-02 | `api/openapi.yaml` 的路径与方法集合恰好等于 5.2 表 11 条；新增或删除任一条必须走变更流程 | 契约覆盖测试输出 `operations=11 extra=0 missing=0` | V-CT-03 |
| CT-03 | 每个 operation 必须有唯一 camelCase `operationId`；每个 Controller 处理方法必须有 `@Operation(operationId="...")`，值与契约完全相等 | AST 与反射扫描输出 `operationId_mismatch=0 duplicate=0` | V-CT-03 |

### 5.3 错误契约

```json
{
  "code": "AUTH_REQUIRED",
  "message": "缺少会话凭证。",
  "requestId": "3f1c2a9e-7b4d-4c1a-9e2f-5a6b7c8d9e0f",
  "details": [{ "field": "question", "rule": "maxLength" }]
}
```

`ErrorEnvelope` 必填字段：`code`、`message`、`requestId`。`details` 可选。

`DegradedEnvelope` 必填字段：`degraded`（恒为 `true`）、`code`、`message`、`requestId`。

错误码封闭集合与传输映射：

| code | HTTP 或传输 | schema | message（逐字） |
|---|---|---|---|
| `AUTH_REQUIRED` | 401 | `ErrorEnvelope` | `缺少会话凭证。` |
| `SESSION_EXPIRED` | 401 | `ErrorEnvelope` | `会话已过期。` |
| `RATE_LIMITED` | 429 | `ErrorEnvelope` | `请求过于频繁，请稍后再试。` |
| `INVALID_ARGUMENT` | 400 | `ErrorEnvelope` | `参数不合法。` |
| `UNKNOWN_ATTRACTION` | 400 | `ErrorEnvelope` | `景点不存在。` |
| `PAYLOAD_TOO_LARGE` | 413 | `ErrorEnvelope` | `请求内容过大。` |
| `UNSUPPORTED_MEDIA_TYPE` | 415 | `ErrorEnvelope` | `不支持的媒体类型。` |
| `CONTENT_NOT_FOUND` | 404 | `ErrorEnvelope` | `内容不存在。` |
| `LLM_UNAVAILABLE` | 200，SSE `degraded` 事件 | `SseEvent` | `AI 服务暂时不可用，已切换至离线讲解模式。` |
| `VISION_UNAVAILABLE` | 200，JSON | `DegradedEnvelope` | `识景服务暂时不可用，请稍后重试；你仍可查看景点图文介绍或直接向 AI 提问。` |
| `TTS_UNAVAILABLE` | 200，JSON 或 SSE `degraded` 事件 | `DegradedEnvelope` 或 `SseEvent` | `语音暂不可用，已切换为字幕模式。` |
| `INTERNAL_ERROR` | 500 | `ErrorEnvelope` | `服务内部错误，请稍后重试。` |

`INTERNAL_ERROR` 500 适用于所有 `/api/**` 端点，包括 `/api/session`；`/api/session` 在 `openapi.yaml` 中必须声明 500 `ErrorEnvelope`。E2E-DEMO-03 的 500 为预设故障注入，不违反本表。

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| CT-04 | `ErrorEnvelope` 与 `DegradedEnvelope` 恰含上述 12 个错误码；每个错误码的 HTTP 或传输、schema、message 逐字一致；所有 4xx 与 5xx 响应引用 `ErrorEnvelope`；`VISION_UNAVAILABLE` 与 `TTS_UNAVAILABLE` 的 200 JSON 响应引用 `DegradedEnvelope`；`LLM_UNAVAILABLE` 使用 SSE `degraded` 事件 | Spectral 与契约测试输出 `error_codes=12 mismatch=0 schema_mismatch=0` | V-CT-01、V-CT-03 |

### 5.4 SSE 事件契约

- 帧格式：`data: <JSON>\n\n`。
- 流打开前错误不进入 SSE，返回 HTTP 状态码 + `ErrorEnvelope`；流打开后错误使用 `event: error` + data，发完立即 close。
- 心跳：每 15 秒发送 `: ping\n\n`。
- 响应头：`Cache-Control: no-cache`、`X-Accel-Buffering: no`。
- 每个流有且仅有 1 个终态事件：`done` 或 `error`；终态之后禁止再发送事件。
- 事件类型封闭集合：`sources`、`tool_call`、`plan`、`sentence`、`delta`、`degraded`、`done`、`error`。

| 端点 | 允许的事件集合 |
|---|---|
| `/api/chat` | `sources`、`tool_call`、`delta`、`degraded`、`done`、`error` |
| `/api/narrate` | `sentence`、`delta`、`degraded`、`done`、`error` |
| `/api/plan` | `plan`、`delta`、`degraded`、`done`、`error` |

| 事件 | 必填字段 |
|---|---|
| `sources` | `type`、`items[{attractionId,title}]`，`items` 长度 0 至 9 |
| `tool_call` | `type`、`name`、`status`、`summary`；`name` ∈ {`weather`,`attraction`,`plan`,`food`}；`status` ∈ {`start`,`success`,`error`}；`summary` ≤100 字 |
| `plan` | `type`、`days[{day,cityId,items[{attractionId,title,period}]}]`；`day` 为 1 至 7；`cityId` ∈ 四城；`period` ∈ {`上午`,`下午`,`晚上`} |
| `sentence` | `type`、`text`、`index`；`text` 为 1 至 500 字；`index` ≥0 |
| `delta` | `type`、`text`；`text` 为 1 至 500 字 |
| `degraded` | `type`、`code`、`message`；`code` ∈ {`LLM_UNAVAILABLE`,`VISION_UNAVAILABLE`,`TTS_UNAVAILABLE`} |
| `done` | `type`、`degraded`；`degraded` 为布尔值 |
| `error` | `event: error`；data 为 type、code、message、requestId、stage；type 恒为 "error"；`stage` ∈ {`BUSINESS`,`AUTH`,`RATE_LIMIT`,`VALIDATION`}；`code` ∈ {`INTERNAL_ERROR`,`LLM_UNAVAILABLE`} |

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| CT-05 | 三个流式端点的 `x-sse-events` 扩展恰好等于 5.4 表；事件 schema 覆盖全部事件类型与必填字段；每个流恰好 1 个终态事件；心跳间隔为 15 秒 | 契约测试输出 `sse_events_mismatch=0 terminal_missing=0`；E2E 断言流终止 | V-CT-03、V-E2E-01 |

### 5.5 传输限制

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| CT-06 | HTTP 方法仅允许 `GET`、`POST`、`OPTIONS`；媒体类型仅允许 `application/json`、`text/event-stream`、`audio/wav`；禁止 `multipart/form-data`、`application/x-www-form-urlencoded`、WebSocket、STOMP、SockJS | 契约与依赖扫描输出 `methods_extra=0 media_extra=0 websocket=0` | V-CT-01、V-CI-01 |

### 5.6 前端类型生成

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| CT-07 | 前端请求与响应类型必须由 `api/openapi.yaml` 自动生成到 `frontend/src/api/generated/schema.d.ts`；生成命令为 `npm run api:gen`；生成文件首行为 `/* AUTO-GENERATED FROM api/openapi.yaml — DO NOT EDIT */`；重新生成后 `git diff --exit-code` 为空 | `api:gen` 后 diff 为空；首行完全匹配 | V-CT-02 |
| CT-08 | 禁止手写 API 请求或响应类型：`frontend/src/**` 除 `src/api/generated/**` 外，名称匹配 `(Request\|Response\|Req\|Res\|Payload\|Dto)$` 的 `@typedef`、`interface`、`type` 声明数为 0；`src/services/**` 每个文件必须从 `@/api/generated` 导入至少 1 个类型 | 脚本输出 `handwritten_api_types=0 services_without_generated_type=0` | V-CI-01、V-CT-02 |
| CT-09 | 只有 `frontend/src/services/http.ts` 允许调用 `fetch`；该文件是 services 层唯一 fetch 入口；其余文件 `fetch(` 命中数为 0；`/api/` 字符串字面量仅允许出现在 `src/services/**`，且每个字面量必须匹配 `api/openapi.yaml` 中的路径；`EventSource`、`XMLHttpRequest`、`axios`、`WebSocket` 命中数为 0 | 脚本输出 `fetch_outside=0 unknown_paths=0 banned_clients=0` | V-CI-01 |

### 5.7 后端绑定

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| CT-10 | `backend/src/main/java/**/controller/**` 的 `@RequestMapping`、`@GetMapping`、`@PostMapping` 合并后的路径与方法集合，与 `api/openapi.yaml` 的路径与方法集合完全相等；`GET /error` 除外；springdoc 生成的 `/v3/api-docs` 规范化后与契约的路径、方法、operationId、必填字段、属性名、枚举完全相等 | 契约覆盖测试输出 `controllers=11 mismatch=0`；springdoc 规范化 diff 为空 | V-CT-03 |

### 5.8 变更管理

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| CT-11 | `paths` 或 `components` 发生任何变更时，`info.version` 必须变更；破坏性变更必须提升主版本号并由架构守门人批准；`oasdiff breaking` 的 ERR 数为 0；`origin/master` 中不存在 `api/openapi.yaml` 时，以空 OpenAPI 文档作为 base，新增路径不判定为破坏性变更；首次提交后恢复常规比对 | CI `contract` job exit 0；`info.version` 变更检测为真；`oasdiff` 输出 `ERR=0` | V-CT-04 |

### 5.9 违约判定

- 任何 `/api/**` 路径不在契约中 = 重构失败。
- 任何手写请求或响应类型 = 重构失败。
- 生成类型与契约漂移 = 重构失败。
- 契约与后端实现路径集合不相等 = 重构失败。

---

## 6. 演示可用性底线

### 6.1 2D 降级

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| DA-01 | 创建任何 `WebGLRenderer` 之前必须调用 `isWebGLAvailable()`；返回 `false` 时直接进入 2D 模式，不得抛出异常；`[data-testid="map-2d"]` 的标签名必须为 `svg` | E2E-DEMO-02 在拦截 `getContext` 返回 `null` 后断言 `map-2d` 可见且 `tagName === "svg"` | V-E2E-01 |
| DA-02 | 2D 模式必须支持 4 城与 9 景点点击、景点详情、数据大屏、AI 问答、AI 讲解、路线规划、识景、语音输出；所有 `/api/**` 调用与 3D 模式一致；不得因降级禁用输入框或播放按钮 | E2E-DEMO-02 逐一进入 4 城并点击全部 9 个景点，发送 1 次问答，提交 1 次规划与 1 次识景，触发 1 次讲解，访问 `/screen`，断言 `/api/chat`、`/api/plan`、`/api/vision`、`/api/narrate` 返回 200 | V-E2E-01 |
| DA-03 | 2D 模式必须显示 `fallback-2d-notice`，文案逐字等于 EXT-05；提示不得遮挡 `city-node-*`、`chat-input`、`narrator-play` | E2E 断言文案完全相等；点击 4 个城市节点均成功；`chat-input` 可聚焦 | V-E2E-01 |
| DA-04 | `webglcontextlost` 发生后 1000ms 内进入 2D 模式并显示 `fallback-2d-notice`；不得自动刷新页面；`chat-input` 保持可用 | E2E-DEMO-07 计时断言 ≤1000ms；`page.reload` 调用次数为 0 | V-E2E-01 |

### 6.2 会话过期与自动重建

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| DA-05 | 前端在每次请求前检查 `expiresAt`；已过期（expiresAt ≤ now）时先重建会话；收到 401 `AUTH_REQUIRED` 或 `SESSION_EXPIRED` 时重建 1 次并重试原请求 1 次；每个原请求最多重建 1 次；第 2 次 401 必须停止并显示失败提示 | E2E-DEMO-03 断言成功重建阶段 `/api/session` 新增 1 次、原请求 ≤2 次；失败重建阶段不发送原请求；无无限循环；修订说明：原「剩余 ≤60000ms 提前重建」与 E2E-DEMO-03 的 SESSION_TTL_SECONDS=2 冲突（TTL<60s 时每次请求都触发重建，/api/session 超出用例要求的 3 次）；且 401 自动重建已覆盖过期场景，无需提前重建 | V-E2E-01 |
| DA-06 | 重建成功必须显示 `session-rebuilt-toast`，文案逐字为 `会话已过期，已自动重建，请继续提问。`；重建失败必须显示 `session-rebuild-failed`，文案逐字为 `会话重建失败，请刷新页面重试。` | E2E 断言文案完全相等；toast 不阻塞输入框 | V-E2E-01 |
| DA-07 | 会话凭证仅允许存入 `sessionStorage`，键恰好为 `gx_session_id`、`gx_session_token`、`gx_session_expires_at`；`localStorage` 中 `gx_` 前缀键数为 0；禁止在存储中保存消息、prompt、answer、图片；过期或重建失败时清空 3 个键 | E2E 断言 `Object.keys(sessionStorage)` 集合完全相等；`localStorage` 的 `gx_` 键数为 0 | V-E2E-01 |

### 6.3 智谱模型不可用与降级链

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| DA-08 | LLM 降级链固定为 T1 `LLM_MODEL` → T2 `LLM_FALLBACK_MODEL` → T3 本地离线模板；连接超时 3000ms；首 token 超时 8000ms；总超时 60000ms；每层对 5xx、429、网络错误重试 1 次；401、403 不重试并直接进入 T3；熔断阈值为 60 秒内连续 3 次失败，熔断 30 秒，半开探测 1 次 | 故障注入 E2E-DEMO-04 断言 T3 生效；后端单元测试用虚拟时钟断言 3 次失败后熔断、30 秒后半开 | V-E2E-01、V-TEST-01 |
| DA-09 | TTS 降级链固定为 GLM-TTS → 浏览器 `speechSynthesis` → 字幕模式；切换必须静默，不弹窗，不中断当前字幕；Vision 降级为本地图文摘要；Embedding 降级为关键词检索 | E2E-DEMO-05 断言 `tts-mode-local` 可见且无弹窗；E2E-DEMO-06 断言 `vision-degraded` 可见；后端测试断言 `X-RAG-Mode: keyword` | V-E2E-01、V-TEST-01 |

### 6.4 不崩溃约束

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| DA-10 | 在 7 个 E2E 用例执行期间，浏览器观测到的 `/api/**` 状态码必须 ∈ {200,400,401,404,413,415,429}；禁止上游失败（LLM/TTS/Vision/content 数据）导致的 5xx；`INTERNAL_ERROR` 500 仅允许作为未预期内部错误的兜底，E2E 用例执行期间观测到的 500 数量必须为 0；**预设故障注入场景除外**（见 E2E-DEMO-03，该类 500 由测试主动拦截触发，不计入本统计）；页面不得白屏，`#app` 子元素数 >0；禁止未捕获 `pageerror`；每个 SSE 流必须在 60000ms 内出现 `done` 或 `error`；LLM 不可用时 `/api/health` 必须返回 200 `DEGRADED`，进程不得退出 | E2E-DEMO-04 断言 health 200；7 个用例全部断言状态码集合、`#app` 子元素数、`pageerror` 数为 0、终态事件存在；E2E 断言中的 `/api/**` 状态码集合扩展为 {200,400,401,404,413,415,429}，500 不在集合中；若出现 500，该 E2E 用例判定失败并记录触发路径；预设故障注入场景（E2E-DEMO-03 的 `/api/session` 500）需在测试代码中显式标注 `fault-injection: true`，统计脚本必须排除该标注行 | V-E2E-01 |

### 6.5 演示 E2E 矩阵

| 用例 | 故障注入 | 关键步骤 | 通过判据 |
|---|---|---|---|
| E2E-DEMO-01 | 无 | 3D 首页 → 桂林 → 漓江 → 景点页 → 问答 → 讲解 → 规划 → 识景 → 唤醒视频 | 每步 testid 可见；`/api/chat` 有 `sources` 与 `delta`；TTS 触发 1 次 |
| E2E-DEMO-02 | `getContext("webgl")` 与 `getContext("webgl2")` 返回 `null` | 2D 首页 → 4 城逐一进入 → 9 个景点逐一进入 → 问答 → 规划 → 识景 → 讲解 → 语音 → `/screen` 数据大屏 | `map-2d` 为 `svg`；4 城点击成功；9 个景点均打开 `attraction-view`；`/api/chat`、`/api/plan`、`/api/vision` 返回 200；`plan-card` 与 `vision-result` 可见；`screen-view` 与 `screen-2d` 可见 |
| E2E-DEMO-03 | 后端 `SESSION_TTL_SECONDS=2`；第三次提问前拦截 `/api/session` 返回 500（**预设故障注入，`fault-injection: true`，不计入 DA-10 的 500=0 统计**） | 提问 → 等待 3 秒 → 再次提问（重建成功）→ 等待 3 秒 → 第三次提问（重建失败） | `/api/session` 总计 3 次（初始 1 + 成功重建 1 + 失败重建 1）；第二次提问的 `/api/chat` 请求次数 ≤2；第三次提问的 `/api/chat` 请求次数为 0；`session-rebuilt-toast` 与 `session-rebuild-failed` 均可见；3 个 `sessionStorage` 键被清空 |
| E2E-DEMO-04 | 所有 LLM 上游返回 500 | 首页 → 城市 → 景点 → 连续问答 2 次 → 讲解 | `degraded-banner` 数量为 1；离线答案非空；`sources` 非空；浏览器无 5xx；无 `pageerror` |
| E2E-DEMO-05 | `/api/tts` 返回 `TTS_UNAVAILABLE` | 景点页 → 点击讲解播放 | `tts-mode-local` 可见；无弹窗；字幕继续增长 |
| E2E-DEMO-06 | `/api/vision` 返回 `VISION_UNAVAILABLE` | 景点页 → 上传 fixture 图片 | `vision-degraded` 可见；页面可继续交互 |
| E2E-DEMO-07 | 调用 `WEBGL_lose_context.loseContext()` | 3D 首页 → 触发上下文丢失 | 1000ms 内 `map-2d` 可见；`fallback-2d-notice` 可见；`chat-input` 可聚焦 |

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| DA-11 | E2E-DEMO-01 至 E2E-DEMO-07 全部通过；任一失败 = 重构失败 | Playwright 报告 `7 passed`；0 skipped；0 failed | V-E2E-01 |

### 6.6 测试钩子与稳定标识

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| DA-12 | 下列 `data-testid` 必须存在且不得重命名：`app-root`、`map-3d`、`map-2d`、`city-node-{cityId}`、`attraction-node-{attractionId}`、`attraction-view`、`screen-view`、`screen-2d`、`chat-panel`、`chat-input`、`chat-send`、`chat-message-assistant`、`chat-source-item`、`narrator-box`、`narrator-play`、`tts-mode-local`、`tts-mode-subtitle`、`degraded-banner`、`fallback-2d-notice`、`session-rebuilt-toast`、`session-rebuild-failed`、`rate-limit-toast`、`vision-result`、`vision-degraded`、`awaken-video`、`awaken-fallback`、`mic-button`、`mic-disabled`、`plan-card`、`content-error`、`network-error` | E2E 对每个 testid 执行 `toBeVisible` 或 `toHaveCount`；缺失 = 失败 | V-E2E-01 |
| DA-13 | 附录 C 的 12 条用户文案必须逐字一致；任何字符差异 = 失败；发布构建的 `map3D`、`map2DFallback`、`ragChat`、`ttsNarrator`、`awakenVideo`、`sttInput` 必须为 `true`；`map3D` 与 `map2DFallback` 必须在代码中存在读取点 | 文案脚本逐字比对 0 差异；开关脚本输出 `release_flags=6 pass=6`；死开关数为 0 | V-CI-01 |

### 6.7 违约判定

- WebGL 不可用时白屏或 AI 不可用 = 重构失败。
- 会话过期后问题丢失或无限重建 = 重构失败。
- 智谱不可用时出现 5xx、白屏、崩溃、充值提示 = 重构失败。
- 7 个 E2E 用例任一失败 = 重构失败。

---

## 7. 工程化门禁与历史债务清零

### 7.1 文件体量

| 范围 | 上限 |
|---|---|
| `frontend/src/**/*.js` | 400 行 |
| `frontend/src/**/*.vue` | 400 行 |
| `frontend/src/**/*.css` | 800 行 |
| `frontend/e2e/**/*.js` | 800 行 |
| `backend/src/main/java/**/*.java` | 500 行 |
| `backend/src/test/java/**/*.java` | 800 行 |

排除：`frontend/src/api/generated/**`、`node_modules/**`、`dist/**`、`target/**`、`content/**`、`package-lock.json`。

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| EN-01 | 上述范围内超限文件数为 0；历史 13 个超过 2000 行的文件必须全部消除 | 体量脚本输出 `over_limit=0`；`max_lines` 报告逐文件打印 | V-CI-03 |

### 7.2 函数复杂度

| 检查项 | 上限 |
|---|---|
| 单函数行数 | 80 |
| 圈复杂度 | 15 |
| 嵌套深度 | 4 |
| 参数个数 | 5 |
| 嵌套回调层数 | 3 |

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| EN-02 | ESLint 的 `max-lines-per-function`、`complexity`、`max-depth`、`max-params`、`max-nested-callbacks` 全部为 `error`；Checkstyle 的 `MethodLength`、`CyclomaticComplexity`、`NestedIfDepth` 全部为 `error`；违规数为 0 | `npm run lint` 0 error；`mvn checkstyle:check` 0 violations | V-LINT-01、V-CHK-01 |

### 7.3 重复率

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| EN-03 | 全仓 jscpd 配置为 `--min-lines 30 --min-tokens 50 --threshold 1`；重复率 ≤1%；`frontend/src/three/**` 重复率 = 0；任何 ≥30 行的重复块数为 0；历史 330 行重复 3D 逻辑必须消除 | jscpd 输出 `percentage ≤ 1`、`three percentage = 0`、`clones ≥30 lines = 0` | V-CI-03 |

### 7.4 CI 必过作业

| 作业 | 命令 | 必过 |
|---|---|---|
| `frontend-lint` | `cd frontend && npm ci && npm run lint` | YES |
| `frontend-arch` | `cd frontend && npm run arch:check` | YES |
| `contract` | `cd frontend && npm run api:gen && git diff --exit-code -- src/api/generated && npm run typecheck && npx spectral lint ../api/openapi.yaml --ruleset ../api/.spectral.yaml` | YES |
| `backend-arch` | `cd backend && mvn -B -q checkstyle:check && mvn -B -q test -Dtest=ArchitectureBoundaryTest` | YES |
| `backend-test` | `cd backend && mvn -B -q test` | YES |
| `e2e` | `cd frontend && npx playwright test` | YES |
| `docs` | `node scripts/ci/check-doc-consistency.mjs` | YES |
| `security` | `gitleaks detect --redact --exit-code 1` | YES |
| `size-dup` | `node scripts/ci/check-size.mjs` | YES |
| `boundaries-doc` | `node scripts/ci/check-boundaries-doc.mjs` | YES |

每个前端作业开始前必须执行 `npm ci`；每个后端作业必须使用 `mvn -B`。

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| EN-04 | 上述 10 个作业全部存在且为 required status checks；任一缺失或未运行 = 失败；CI 必须使用 `npm ci` 与 `mvn -B` | `.github/workflows/ci.yml` 的 job 集合完全相等；分支保护 required checks 集合完全相等 | V-CI-01、V-MAN-01 |

### 7.5 禁止绕过

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| EN-05 | 以下命中数全部为 0：CI 中 `continue-on-error`、shell 短路成功写法；ESLint `--max-warnings` 大于 0；测试中 `.skip`、`@Disabled`；边界规则的 `eslint-disable`；`@SuppressWarnings` 用于屏蔽架构测试 | 脚本输出 `bypass=0` | V-CI-01 |

### 7.6 分支保护与受保护文件

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| EN-06 | `master` 分支必须要求 PR、至少 1 个批准、全部 10 个 required checks、禁止 force push、禁止直接 push；`.github/CODEOWNERS` 必须覆盖 `ARCHITECTURE_BOUNDARIES.md`、`api/**`、`frontend/eslint.config.js`、`frontend/.dependency-cruiser.js`、`frontend/tsconfig.services.json`、`frontend/package.json`、`backend/pom.xml`、`scripts/ci/**`、`.github/workflows/**`、`.github/CODEOWNERS` | `gh api repos/{owner}/{repo}/branches/master/protection` 输出包含 required checks 10 项；`grep` CODEOWNERS 覆盖 10 个路径；附录 D 第 1 项为 YES | V-MAN-01 |

### 7.7 P0 缺陷与技术债务映射

| 历史问题 | 防线规则 | 机械证据 |
|---|---|---|
| P0-1 2D 降级能力缺失 | MUST-02、DA-01、DA-02、DA-03、DA-04 | E2E-DEMO-02、E2E-DEMO-07 |
| P0-2 `/api` 路径无统一鉴权 | BE-01 至 BE-10 | 401/429/400/413 四场景测试 |
| P0-3 文档与实现 7 处偏差 | SC-09、SC-06、CT-02、CT-10 | 文档一致性脚本、契约覆盖测试 |
| P0-4 会话永久缓存 | BE-12、DA-05、DA-06、DA-07 | TTL 测试、E2E-DEMO-03 |
| P0-5 无标准化 `.env` 配置机制（阶段 9-1 `37a892d` 已关闭：`dotenv-java 3.3.0` + `DotenvEnvironmentPostProcessor` + `.env.example` 18 变量 + `X-Demo-Token`；阶段 10 同步：SC-06/SC-07/附录 B 口径已按现状更新，依据 `37a892d` / `870671c` / `4bac91f` / `docs/阶段9-验收报告.md`） | SC-06、SC-07、SC-08 | 阶段 9 全新机器验证 11 步（`docs/阶段9-验收报告.md` §三）、CI run `50817716934`；环境变量契约脚本与 gitleaks 仍为规划中 |
| 330 行重复 3D 逻辑 | GL-08、EN-03 | jscpd `src/three` 0 重复 |
| 13 个超过 2000 行巨型文件 | EN-01、EN-02 | 体量脚本 `over_limit=0` |
| 17 项死代码（2 个零读取 feature flag、InkFrame.vue、AiController.stream() 等） | EN-08（孤立模块 0 / 死开关 0 / 死环境变量 0） | dependency-cruiser `no-orphans` 报告 0；`grep -rn "feature.flags" frontend/src/` 显示每个 flag 至少 1 处读取 |
| 0 工程化门禁 | EN-04、EN-05、EN-06 | 10 个 required checks、分支保护 |

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| EN-07 | 上表 9 行的防线规则全部存在且通过；任一历史问题无对应防线 = 失败 | 映射脚本输出 `p0_covered=5 debt_covered=4 uncovered=0` | V-CI-01 |

### 7.8 债务清零判定

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| EN-08 | 重构完成必须同时满足：超限文件 0；重复块 0；死开关 0；死环境变量 0；孤立模块 0；边界违规 0；跳过的门禁 0；E2E 7/7 pass | 体量、jscpd、env、dependency-cruiser、E2E 报告全部为 0 或 pass | V-CI-03、V-CI-04、V-DEP-01、V-E2E-01 |

---

## 8. 最终自检

### 8.1 自检方法

自检脚本 `scripts/ci/check-boundaries-doc.mjs` 执行以下检查：

1. 规则 ID 正则 `^(SC|FD|BE|GL|CT|DA|EN|DOC)-[0-9]{2}$`；重复数为 0。
2. 每条规则行必须包含 0.4 登记表中的 `V-` 校验器 ID；缺失数为 0。
3. 规则行禁止词命中数为 0；禁止词集合为 0.3 列出的 19 个词；匹配前剥离反引号代码片段；`等` 使用 0.3 规定的正则；`相关` 排除 `相关文档` 路径。
4. 规则行中 `TODO`、`TBD`、`待定`、`待确认` 命中数为 0。
5. 8.2 表格的规则计数与正文实际行数完全相等。
6. 附录 C 的文案在文档全文（含附录 C）中出现次数 ≥1；缺失数为 0。

规则 ID 正则为 `^(SC|FD|BE|GL|CT|DA|EN|DOC)-[0-9]{2}$`。

| 规则ID | 规则 | 判定证据 | 校验器 |
|---|---|---|---|
| DOC-01 | 规则 ID 唯一且符合 8.1 规定的正则；重复数为 0 | 自校验脚本输出 `rules_total=82 rules_duplicate=0` | V-DOC-01 |
| DOC-02 | 每条规则行必须包含 0.4 登记表中的 `V-` 校验器 ID；缺失数为 0 | 自校验脚本输出 `rules_without_validator=0` | V-DOC-01 |
| DOC-03 | 规则行的禁止词命中数为 0；禁止词集合为 0.3 列出的 19 个词；`TODO`、`TBD`、`待定`、`待确认` 命中数为 0 | 自校验脚本输出 `banned_words=0 todo=0` | V-DOC-01 |
| DOC-04 | 8.2 表格的规则计数与正文实际行数完全相等；不可机械校验数为 0 | 自校验脚本输出 `count_mismatch=0 unverifiable=0` | V-DOC-01 |

### 8.2 自检结果

| 章节 | 规则数 | 自动化校验 | 人工清单 | 不可机械校验 |
|---|---|---|---|---|
| 1 系统上下文边界 | 11 | 11 | 0 | 0 |
| 2 前端依赖方向 | 13 | 13 | 0 | 0 |
| 3 后端请求处理顺序 | 14 | 14 | 0 | 0 |
| 4 3D 渲染层边界 | 8 | 8 | 0 | 0 |
| 5 契约唯一来源 | 11 | 11 | 0 | 0 |
| 6 演示可用性底线 | 13 | 13 | 0 | 0 |
| 7 工程化门禁 | 8 | 7 | 1 | 0 |
| 8 最终自检 | 4 | 4 | 0 | 0 |
| 合计 | 82 | 81 | 1 | 0 |

说明：

- 第 1 章规则数为 SC-01 至 SC-11，共 11 条。
- 第 6 章规则数为 DA-01 至 DA-13，共 13 条。
- 第 7 章 EN-06 由附录 D 第 1 项人工判定，其余 7 条由脚本判定。
- 全部 82 条规则均有登记校验器；0 条依赖主观判断；0 条使用模糊词。

### 8.3 自检结论

- 可机械校验：82 / 82。
- 自动化校验：81 / 82。
- 标准化人工清单：1 / 82。
- 不可机械校验：0 / 82。
- 未使用模糊词：是。
- 未使用 TODO、TBD、待定、待确认：是。
- 规则 ID 唯一：是。
- 每条规则均有校验器：是。

### 8.4 变更记录

| 版本 | 日期 | 变更内容 | 批准 |
|---|---|---|---|
| 1.0.0 | 2026-12-09 | 初始冻结：系统上下文、前端依赖、后端链路、3D 边界、契约唯一来源、演示底线、工程门禁、自检 | 架构守门人 |

- v1.1：健康检查统一为 /api/health；删除 503；500 边界明确；/api/chat 字段以 question 为准
- v1.2：DA-10 加预设故障注入例外；E2E-DEMO-03 标注 fault-injection: true
- v1.3：BE-07 覆盖范围扩展为 requestBody + path/query parameter schema
- v1.4：MUST-12 覆盖 ContentObject 最小字段（id/name）
- v1.5：DA-05 修订：60s 提前重建改为已过期重建（解决与 E2E-DEMO-03 的 TTL=2 冲突）

---

## 附录 A：依赖白名单

### A.1 前端运行时依赖

| 包名 | 版本约束 |
|---|---|
| `vue` | `^3.5.0` |
| `vue-router` | `^4.5.0` |
| `pinia` | `^2.3.0` |
| `element-plus` | `^2.9.0` |
| `three` | `0.186.1`（精确值） |
| `gsap` | `^3.15.0` |
| `d3-geo` | `^3.1.1` |

### A.2 前端开发依赖

> `@typescript-eslint/parser` 与 `@typescript-eslint/eslint-plugin` 版本必须与 `typescript` 主版本对齐（例如 TS 5.x 对应 @typescript-eslint 8.x）；`eslint.config.js` 中必须启用 `parser: '@typescript-eslint/parser'`。

| 包名 | 用途 |
|---|---|
| `vite` | 构建 |
| `@vitejs/plugin-vue` | Vue 插件 |
| `eslint` | 静态检查 |
| `eslint-plugin-vue` | Vue 规则 |
| `eslint-plugin-import` | 导入规则 |
| `dependency-cruiser` | 依赖图门禁 |
| `openapi-typescript` | 契约类型生成 |
| `typescript` | `tsc --noEmit` |
| `@typescript-eslint/parser` | 用于 ESLint 解析 `.ts` 文件 |
| `@typescript-eslint/eslint-plugin` | 提供 `no-explicit-any`、`no-restricted-imports` 等 TS 规则 |
| `@playwright/test` | E2E |
| `vitest` | 单元测试 |
| `@vue/test-utils` | 组件测试 |
| `jsdom` | 组件测试 DOM |
| `jscpd` | 重复率 |
| `@stoplight/spectral-cli` | 契约 lint |

### A.3 后端依赖

| 坐标 | 用途 |
|---|---|
| `org.springframework.boot:spring-boot-starter-web` | Web |
| `org.springframework.boot:spring-boot-starter-validation` | Bean Validation |
| `org.springframework.boot:spring-boot-starter-actuator` | 运维端点 `/actuator/**`，不进入契约，不经过 `/api/**` Filter 链 |
| `org.springdoc:springdoc-openapi-starter-webmvc-api` | 契约结构导出 |
| `com.atlassian.oai:swagger-request-validator-springmvc` | OpenAPI 请求校验 |
| `org.springframework.boot:spring-boot-starter-test` | 测试 |
| `com.tngtech.archunit:archunit-junit5` | 架构测试 |
| `maven-checkstyle-plugin` | 风格与体量 |
| `maven-surefire-plugin` | 测试执行 |
| `spring-boot-maven-plugin` | 打包 |

### A.4 CI 二进制

| 工具 | 用途 |
|---|---|
| `oasdiff` | 契约破坏性变更 |
| `gitleaks` | 密钥扫描 |

规则：白名单外依赖命中数为 0；新增依赖必须走 0.5 变更流程。

---

## 附录 B：环境变量清单

> **阶段 10 同步（2026-12-21，依据 commits `37a892d` / `870671c` / `4bac91f`、`docs/阶段9-验收报告.md` §2.1、`.env.example`、`frontend/.env.example`、`backend/src/main/resources/application.yml`）**：
> 原阶段 0 清单为「后端 20 个变量 + 前端 `VITE_API_BASE_URL`/`VITE_E2E`」，且要求 `.env` 不被后端自动加载。现状：后端 / 演示侧 18 个变量 + 前端 2 个变量，`.env` 由 `DotenvEnvironmentPostProcessor` 自动加载（`./.env` → `../.env` → `backend/.env`，最低优先级，进程环境变量优先）。逐项偏差：
> ① `SESSION_TTL_SECONDS`、`SESSION_MAX` 未落地（`SessionService` 固定 30 分钟 TTL、无上限配置）；
> ② 原 `RATE_LIMIT_PER_MINUTE`/`RATE_LIMIT_AI_PER_MINUTE`/`RATE_LIMIT_IP_PER_MINUTE` → 现为 `RATE_LIMIT_PER_TOKEN_CONTENT`/`RATE_LIMIT_PER_TOKEN_AI`/`RATE_LIMIT_PER_IP`，并新增 `RATE_LIMIT_PER_IP_SESSION`（`application.yml` 默认值仍 30/10/120/10）；
> ③ 原 `CORS_ALLOWED_ORIGINS` → 现为 `APP_CORS_ALLOWED_ORIGINS`（`app.cors.allowed-origins`）；
> ④ 原 `CONTENT_PATH`、`AUDIT_LOG_PATH` 未提供 env 占位（`application.yml` 中 `app.content.path: ../content`、`audit.log.path: logs/audit.jsonl` 为字面量，仅支持 Spring 外部配置覆盖）；
> ⑤ 新增 `DEMO_TOKEN`（`app.demo.token`，`X-Demo-Token` 演示门禁，未配置时启动 WARN 并禁用该通道）；
> ⑥ 前端 `VITE_E2E` 未使用，改为 `VITE_API_BASE_URL`（默认 `http://localhost:8080`）+ `VITE_DEMO_TOKEN`（非机密演示标识，进入前端 bundle）；
> ⑦ `VIDEO_API_KEY` 已从 `.env.example` 删除（非运行时变量）；
> ⑧ `.env` 现由后端自动加载（阶段 9-1），不再是原口径的「不自动加载」。

| 变量 | 必填 | 默认值 | 用途 | 密钥 |
|---|---|---|---|---|
| `DEMO_TOKEN` | 否 | 空（空则 WARN 并禁用 X-Demo-Token 通道） | 演示门禁 Token（`X-Demo-Token`），阶段 9-1 新增 | 否（演示标识，非机密；README 已注明） |
| `LLM_PROVIDER` | 否 | `stub` | `stub` 或 `zhipu` | 否 |
| `LLM_BASE_URL` | 否 | `https://open.bigmodel.cn/api/paas/v4` | 智谱 API 基址 | 否 |
| `LLM_API_KEY` | `zhipu` 模式必填 | 空 | 智谱 Key | 是 |
| `LLM_MODEL` | 否 | `glm-4-flash` | 主模型 | 否 |
| `LLM_FALLBACK_MODEL` | 否 | `glm-4-air` | 备用模型 | 否 |
| `LLM_VISION_MODEL` | 否 | `glm-4v-flash` | 识景模型 | 否 |
| `LLM_EMBEDDING_MODEL` | 否 | `embedding-3` | 向量模型 | 否 |
| `TTS_PROVIDER` | 否 | `${LLM_PROVIDER}` | `stub` 或 `zhipu` | 否 |
| `TTS_BASE_URL` | 否 | `https://open.bigmodel.cn/api/paas/v4` | TTS 基址 | 否 |
| `TTS_API_KEY` | `zhipu` 模式必填 | `${LLM_API_KEY}` | TTS Key | 是 |
| `TTS_MODEL` | 否 | `glm-tts` | TTS 模型 | 否 |
| `TTS_VOICE` | 否 | `tongtong` | 音色 | 否 |
| `APP_CORS_ALLOWED_ORIGINS` | 否 | `http://localhost:5173` | 允许来源，逗号分隔（`app.cors.allowed-origins`） | 否 |
| `RATE_LIMIT_PER_TOKEN_CONTENT` | 否 | `30` | 每 token 每 60s 内容接口次数（演示 `.env` 模板放宽为 300） | 否 |
| `RATE_LIMIT_PER_TOKEN_AI` | 否 | `10` | 每 token 每 60s AI 接口次数（演示模板 100） | 否 |
| `RATE_LIMIT_PER_IP` | 否 | `120` | 每 IP 每 60s 请求次数（演示模板 1200） | 否 |
| `RATE_LIMIT_PER_IP_SESSION` | 否 | `10` | 每 IP 每 60s 创建会话次数（演示模板 120） | 否 |
| `VITE_API_BASE_URL` | 否 | `http://localhost:8080` | 前端 API 基址（`frontend/src/config/env.ts`） | 否 |
| `VITE_DEMO_TOKEN` | 否 | 空 | 前端自动携带的 `X-Demo-Token`；**非机密**，会进入前端 bundle，仅防误调用；生产部署改为会话鉴权 | 否（演示标识） |

规则（阶段 10 同步后）：

- `.env.example` 的变量集合与上表后端/演示侧 18 个变量完全相等，差集为空；`frontend/.env.example` 仅列 `VITE_API_BASE_URL`、`VITE_DEMO_TOKEN`。
- 禁止 `VIDEO_API_KEY`（已从 `.env.example` 删除，`grep` 命中 0）。
- 前端仅允许 `VITE_API_BASE_URL`、`VITE_DEMO_TOKEN`（非机密演示标识）；禁止 `VITE_*KEY*`、`VITE_*SECRET*` 与真实 Token/密钥。
- `LLM_API_KEY`、`TTS_API_KEY` 不得出现在前端、日志、审计记录、Git 历史；`.env` / `frontend/.env*`（模板除外）由 `.gitignore` 排除。
- 限流默认值（30/10/120/10）不得为演示而修改；演示放宽只允许通过 `.env` 或进程环境变量覆盖（阶段 9-1 `37a892d` 起 `application.yml` 仅改为 `${RATE_LIMIT_*:默认值}` 占位）。

---

## 附录 C：测试标识、用户文案、错误码

### C.1 测试标识

`app-root`、`map-3d`、`map-2d`、`city-node-{cityId}`、`attraction-node-{attractionId}`、`attraction-view`、`screen-view`、`screen-2d`、`chat-panel`、`chat-input`、`chat-send`、`chat-message-assistant`、`chat-source-item`、`narrator-box`、`narrator-play`、`tts-mode-local`、`tts-mode-subtitle`、`degraded-banner`、`fallback-2d-notice`、`session-rebuilt-toast`、`session-rebuild-failed`、`rate-limit-toast`、`vision-result`、`vision-degraded`、`awaken-video`、`awaken-fallback`、`mic-button`、`mic-disabled`、`plan-card`、`content-error`、`network-error`。

### C.2 用户文案

| 编号 | 场景 | 逐字文案 | 测试标识 |
|---|---|---|---|
| C-01 | 2D 降级 | `当前浏览器不支持 3D，已切换为 2D 地图；AI 问答与语音讲解不受影响。` | `fallback-2d-notice` |
| C-02 | 会话重建成功 | `会话已过期，已自动重建，请继续提问。` | `session-rebuilt-toast` |
| C-03 | 会话重建失败 | `会话重建失败，请刷新页面重试。` | `session-rebuild-failed` |
| C-04 | LLM 降级 | `AI 服务暂时不可用，已切换至离线讲解模式。` | `degraded-banner` |
| C-05 | Vision 降级 | `识景服务暂时不可用，请稍后重试；你仍可查看景点图文介绍或直接向 AI 提问。` | `vision-degraded` |
| C-06 | 本地语音 | `本地语音` | `tts-mode-local` |
| C-07 | 字幕模式 | `语音暂不可用，已切换为字幕模式。` | `tts-mode-subtitle` |
| C-08 | 视频降级 | `视频暂不可用，已为你保留静景。` | `awaken-fallback` |
| C-09 | 语音输入不支持 | `当前浏览器不支持语音输入，请使用键盘输入。` | `mic-disabled` |
| C-10 | 限流 | `请求过于频繁，请稍后再试。` | `rate-limit-toast` |
| C-11 | 内容加载失败 | `内容加载失败，请刷新重试。` | `content-error` |
| C-12 | 网络中断 | `网络连接中断，请检查网络后重试。` | `network-error` |

C-12 为前端本地错误码，服务端 `ErrorEnvelope` 与 `DegradedEnvelope` 不包含该 code。

### C.3 错误码

`AUTH_REQUIRED`、`SESSION_EXPIRED`、`RATE_LIMITED`、`INVALID_ARGUMENT`、`UNKNOWN_ATTRACTION`、`PAYLOAD_TOO_LARGE`、`UNSUPPORTED_MEDIA_TYPE`、`CONTENT_NOT_FOUND`、`LLM_UNAVAILABLE`、`VISION_UNAVAILABLE`、`TTS_UNAVAILABLE`、`INTERNAL_ERROR`。

---

## 附录 D：发布前人工检查清单

| 序号 | 检查项 | 命令或证据 | 判定 |
|---|---|---|---|
| D-01 | `master` 分支保护与 10 个 required checks 生效 | `gh api repos/{owner}/{repo}/branches/master/protection` 输出包含 10 个 check 名称 | YES / NO |
| D-02 | CODEOWNERS 覆盖 10 个受保护路径 | `git show HEAD:.github/CODEOWNERS` 包含 10 个路径 | YES / NO |
| D-03 | 发布构建 6 个必需开关为 `true` | `node scripts/ci/check-feature-boundaries.mjs --release-flags` 输出 `6/6` | YES / NO |
| D-04 | 12 条用户文案逐字一致 | `node scripts/ci/check-boundaries-doc.mjs` 输出 `copy_mismatch=0` | YES / NO |
| D-05 | 7 个演示 E2E 用例全部通过 | Playwright 报告 `7 passed` | YES / NO |
| D-06 | 浏览器无 5xx、无白屏、无未捕获异常 | Playwright 报告中 `5xx=0 white_screen=0 pageerror=0` | YES / NO |
| D-07 | 密钥扫描与 Git 卫生通过 | `gitleaks detect --redact --exit-code 1` 输出 `no leaks found` | YES / NO |
| D-08 | 文件体量与重复率为零违规 | `node scripts/ci/check-size.mjs` 输出 `over_limit=0 clones=0` | YES / NO |

判定规则：8 项全部 YES 才可发布；任一项 NO = 重构失败。
