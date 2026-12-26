# 桂见广西

> 一座让人隔着屏幕就想动身的广西——3D 地图漫游四城九景，AI 替风景开口说话。

第九届传智杯 · AI Web 网页开发挑战赛参赛作品（大学B组）。

> 最后更新：2026-12-26（国赛材料同步：技术文档、项目介绍文档、演示视频、提交材料清单）

## 作品简介

**核心体验**：广西 3D 浮雕地图 → 左键点击四色城市光柱（百色红 / 南宁绿 / 北海蓝 / 桂林青）→ 下钻城市地图 → 点击景点光柱 → 沉浸式景点卡片；首页右上「▦ 数据大屏」可切换可视化大屏视图。

**AI 能力与当前实现边界**（按当前 `master` 代码核对，阶段 3~7 合规重构后的简化链路）：

| 能力 | 当前实现 | 模型 / 模式 |
|---|---|---|
| SSE 流式问答 | `/api/chat` 首帧推送 `sources`（九景摘要占位，非向量检索）→ 流式 `delta` → `done`；上游异常返回 `degraded` + `done{degraded:true}`。旧版 RAG、多轮会话与工具调用实现归档于 `backend/src/main/java/com/guijian/guangxi/legacy/`（`@ComponentScan` 排除，未启用） | glm-4-flash（stub 占位回复） |
| 路线规划 | `/api/plan` 按请求天数返回日程骨架 `plan.days`（当前后端 `items` 为空）+ 流式推荐语；旧版 `TravelPlanAgent` 九景白名单实现同归档 legacy，未启用 | glm-4-flash（stub 模板） |
| AI 讲解员 | `/api/narrate` 流式字幕 `delta` + 末尾 `sentence`（≤120 码点）触发语音队列；`/api/tts` 不可用时前端逐句回退浏览器 `speechSynthesis` 本地合成 | glm-4-flash + glm-tts / stub |
| 多模态识景 | `/api/vision` 上传图片；stub 提供商不支持多模态时返回 200 `DegradedEnvelope`，智谱模式走 glm-4v-flash | glm-4v-flash |
| 唤醒风景 | 预生成 mp4 点击懒加载播放，失败回退静照并提示（`awaken-fallback`） | 预生成视频 |

**内容四重叙事**：每个景点含「地理科普 / 民间传说 / 历史人事 / 风物延伸」四个篇章，内容层 JSON 数据驱动——改景点零代码。

**宣纸青绿山水视觉**：全站采用宣纸亮色体系——`#f4f0e6` 宣纸底 + 白色 42% 半透明面板 + 深灰墨线 + 石绿/石青点缀，朱砂只用于印章与少量活跃态；面板四角纯 CSS 回纹、轻微 3px 模糊，按钮白底墨线框、hover 淡青绿水墨晕染；问答/讲解/景点卡片/城市 HUD/大屏/首屏统一楷体，气泡与行程卷轴使用 feTurbulence 宣纸噪点，四城地图配专属竖排落款；景点页城市徽记改透明细线标签（8% 纸底 + 城市色圆点 + 纸白光晕），背景墙透出且文字可读，四城统一；四城城市页各配专属山水背景图（`content/city-bg/{baise,nanning,guilin,beihai}.jpg`：上层 `contain` 完整显示、下层同图 `cover+blur` 补边、叠 42% 米黄雾，透明 3D 画布浮于图上）；首页最底层铺青绿山水画原图 `/shanshui-bg.jpg`（cover 居中 + `rgba(245,240,230,.4)` 宣纸雾化遮罩），其上叠 3 团 20% 白色 `blur(40px)` 椭圆慢雾（120/160/200s 交替漂移）；水面再叠两层程序化无缝流光（Canvas 正弦水纹 data URL、双周期视差、`feature.flags.riverFlow` 可调 enabled/speed/direction/opacity，仅 transform 位移、GPU 合成），3D 画布透明，地图顶面压深并勾细墨顶缘、底部加墨色接触阴影与 3 圈极淡石青涟漪，像从画中水面浮起；左上标题与右上数据入口加 `rgba(255,255,255,.6)+blur(4px)` 宣纸雾面框；移除 Bloom/粒子/科技网格，不改拾取/LOD/合批逻辑。该宣纸青绿主题由 `feature.flags.inkTheme` 控制（默认 true）：开启时 `main.js` 为 `<html>` 挂 `ink-theme` 类并动态加载 `styles/ink.css`；关闭时 UI 完整回退暗色科技基线（`--ink-*` 变量门控 + 146 处 `html.ink-theme` 规则门控），**3D 青绿山水渲染层按既定口径不随开关回退**。

## 国赛提交材料与演示视频（2026-12-26 同步）

> 官方要求（2026 第九届传智杯 AI Web 网页开发挑战赛国赛）：代码仓库（Public/评审可访问、完整 Git 历史、README 与依赖/环境配置说明）、演示视频（5–8 分钟、MP4、≥1080p、普通话讲解可配字幕）、技术文档（PDF、≤30 页，含项目概述/需求分析/系统架构/AI 技术方案/核心功能实现/测试与部署/总结与展望、AI 选型与优化、技术/应用创新点）、在线演示（可选加分项）。国赛作品提交截止：**2026-12-27**，官网统一提交，提交后不得修改。

| 提交项 | 当前材料 | 状态 |
|---|---|---|
| 代码仓库 | <https://github.com/yyyy580/guijian-guangxi>（完整 Git 历史，最新基线 `bca1caf`） | 提交前需人工确认仓库 Public 且最新文档/演示物料已 commit & push |
| README / 环境配置 | 本 README（项目介绍/技术架构/运行指南/团队信息/依赖清单）+ `.env.example` + `frontend/.env.example` | 已同步（2026-12-26）；仅占位符，无真实密钥 |
| 演示视频 | `桂见广西-国赛演示-2026-12-25.mp4`（别名 `final-demo.mp4`）：**5 分 20.267 秒**、1920×1080、H.264 High L4.1 + AAC 双声道、86.70 MiB；普通话 TTS 解说 + 40 条内嵌中文字幕；覆盖 9 项关键功能 | 已验证（ffprobe / 完整解码 / 字幕校验 / 关键帧目检）；源字幕 `桂见广西-国赛演示-2026-12-25.srt` |
| 技术文档 | [相关文档/技术文档.pdf](相关文档/技术文档.pdf)（源 [docs/技术文档.md](docs/技术文档.md)，同步 `相关文档/技术文档.md` / `.docx`） | 国赛版 v2.0（2026-12-26），实测 **10 页**（≤30 页） |
| 项目介绍文档 | [相关文档/桂见广西（介绍文档）.docx](相关文档/桂见广西（介绍文档）.docx) / `.pdf`（源 [docs/项目介绍文档.md](docs/项目介绍文档.md)） | 国赛版 v2.0（2026-12-26）：10 张当前界面截图 + 新版架构图 |
| 提交材料清单 | [相关文档/提交材料清单.md](相关文档/提交材料清单.md) | 国赛版 v2.0：官方要求对照、文件索引、不要提交项、提交前检查清单 |
| 演示视频分镜脚本 | [相关文档/演示视频分镜脚本.md](相关文档/演示视频分镜脚本.md) / `.docx` | 已同步为成片实际版（5:20.267） |
| 在线演示（可选加分） | 未提供公网地址 | 未部署；本地 `scripts/dev.*` / `demo.*` 可一键复现；公网部署变量与步骤见下文与 `docs/技术文档.md` §6.2 |

**演示视频口径说明**：全程 `LLM_PROVIDER=stub`、`TTS_PROVIDER=stub`，AI 回复为固定占位文案；为清晰展示 SSE 流式效果，录制脚本仅对真实 SSE 响应按帧展示性节流（约 420ms/帧），不改变返回内容；`inkTheme=false` 通过 Playwright 路由改写开关后重载实现（未改源码并已恢复）；2D 降级由真实 `WEBGL_lose_context` 触发；原始录屏无系统音轨，TTS 普通话解说为唯一主音轨。复现脚本：`e2e/demo-recorder.spec.js`、`scripts/clip-demo.ps1`、`scripts/clip-demo-content.json`。

## 技术架构

```
guijian-guangxi/
├─ frontend/    Vue3 + Vite + Pinia + Element Plus + Three.js + GSAP
│               ├─ 三级整页下钻：广西浮雕省图 → 城市区县地图（区县凸台/景点光柱）→ 景点详情
│               ├─ 镜头感运镜：点击景点贝塞尔曲线飞行后弹卡（GSAP 1.25s power2.inOut，可一键关闭回退硬切）
│               ├─ 2D SVG 降级：无 WebGL / map3D 关闭 / WebGL 上下文丢失（webglcontextlost）时自动切 Map2D / Screen2D 并显示降级提示（受 feature.flags.map2DFallback 控制，默认 true）
│               ├─ 宣纸青绿主题层：styles/ink.css 仅在 inkTheme 开启时加载（令牌 + 宣纸面板/回纹/噪点/印章/落款）；directives/inkRipple.js 点击墨晕；组件 scoped ink 覆盖规则以 html.ink-theme 前缀门控（146 处 / 13 文件）
│               ├─ 国风画卷层：components/InkScenery.vue 纯 CSS/SVG 三层远山、云雾、淡墨飞鸟、40% 深墨孤舟剪影、卷轴包边（pointer-events:none）
│               ├─ 3D 青绿山水渲染层：透明 Canvas（scene.background=null）+ 山水画底层 + 宣纸青灰雾，Hemisphere/Ambient 白天光照，哑光石绿/石青地形（顶面压深）+ 深绿实心侧壁（隐藏结构线），石青/朱砂光柱 + 灰白飞线，底缘墨色接触阴影 + 3 圈极淡石青水波；已移除 Bloom/粒子/网格（不改拾取/LOD/InstancedMesh 逻辑）；渲染层不随 inkTheme 回退
│               ├─ 3D 公共层：src/three/ 唯一入口 createMapRenderer 工厂 + MapRenderer 接口（dispose 统一销毁）
│               ├─ 数据大屏 /screen（挤出地图 + 人口光柱 + 飞线 + CSS2D 标牌）
│               ├─ SSE 流式问答与讲解（sources 占位 / delta 流式 / sentence 触发语音；TTS 失败回退本地合成）
│               ├─ 语音交互闭环：麦克风语音提问（Web Speech API 本地识别，不支持时按钮置灰）+ TTS 语音回答，自动互斥防回声
│               └─ feature.flags 功能开关（map3D / map2DFallback / inkTheme / riverFlow 等，一键启停）
├─ backend/     Spring Boot 3 + Java 21
│               ├─ 四个全局 Filter：Audit(50) → Auth(100) → RateLimit(200) → InputValidation(300)，除 /api/session、/api/health 外全部鉴权
│               ├─ Controller 仅收参与封装：/api/session /api/chat /api/plan /api/narrate /api/vision /api/tts /api/{cities,foods,attractions/{id},geojson/{name}} /api/health
│               ├─ AI 适配器：LlmAdapter（stub / zhipu 环境变量切换）+ LlmRouter（T1→T2 重试 + 熔断）+ TtsAdapter
│               ├─ SSE 统一 JSON 事件：sources / tool_call（协议保留）/ sentence / plan / delta / degraded / done / error
│               └─ legacy/ 归档旧版 RAG、工具调用、规划 Agent、ChatSessionService（@ComponentScan 排除，未启用）
├─ content/     内容数据层（城市 / 景点 / 美食 / GeoJSON，全部 JSON）
└─ docs/        技术文档 / 开发计划方案 / data-testid 矩阵 / 7c 验收报告
```

详细设计见 [docs/技术文档.md](docs/技术文档.md)（国赛版 v2.0，PDF 见 [相关文档/技术文档.pdf](相关文档/技术文档.pdf)）；项目展示见 [docs/项目介绍文档.md](docs/项目介绍文档.md)（DOCX/PDF 见 `相关文档/桂见广西（介绍文档）.*`）；提交核对见 [相关文档/提交材料清单.md](相关文档/提交材料清单.md)。测试与验收见 [docs/testid-matrix.md](docs/testid-matrix.md)、[docs/7c-验收报告.md](docs/7c-验收报告.md)、[docs/阶段9-验收报告.md](docs/阶段9-验收报告.md)、[docs/阶段10-总复盘.md](docs/阶段10-总复盘.md) 与 [docs/P2-backlog.md](docs/P2-backlog.md)。[docs/开发计划方案-v0.1.md](docs/开发计划方案-v0.1.md) 为立项基线（其中 ECharts GL、RAG 全链路等早期规划已被现行实现替代或归档，现行口径以上述文档为准）；提交历史见 `git log`。

## 运行指南

### 环境与依赖清单

| 类别 | 要求 / 版本 |
|---|---|
| 运行时与包管理 | JDK 21+（`backend/pom.xml` 目标 21；CI 使用 JDK 21）、Maven 3.9+、Node.js 20+（实测 Node 22.15.0）、npm 10+ |
| 后端依赖 | Spring Boot `3.4.5`（`spring-boot-starter-web`、`spring-boot-starter-test`）、`io.github.cdimascio:dotenv-java:3.3.0`、Java 内置 `HttpClient`；无数据库 / 外部缓存 / 向量库运行依赖 |
| 前端依赖 | Vue `^3.5.0`、Vite `^6.0.0`、Pinia `^2.3.0`、Vue Router `^4.5.0`、Element Plus `^2.9.0`、Three.js `^0.186.1`、GSAP `^3.15.0`、d3-geo `^3.1.1`、TypeScript `^5.9.3` |
| 测试 / 演示工具 | Playwright `^1.66.1`（E2E 需 `npx playwright install chromium`）；Windows PowerShell 5+ 或 Git Bash；FFmpeg 仅在重新剪辑演示视频时需要（非运行依赖） |
| 浏览器 | 支持 WebGL2 的现代桌面浏览器（推荐 Chrome / Edge；语音输入依赖 Web Speech API，不支持时自动置灰；无 WebGL 自动切换 2D 地图） |
| 环境变量模板 | [.env.example](.env.example)（后端/演示侧 18 个变量，仅占位符/公开默认值）与 [frontend/.env.example](frontend/.env.example)（2 个变量）；`cp .env.example .env` 后即可启动 |

### 快速开始（一键脚本，推荐）

前置：JDK 21+、Maven 3.9+、Node.js 20+（含 npm）。首次启动会自动安装前端依赖（`npm ci`）并由 Maven 下载依赖；E2E 另需 `npx playwright install chromium`。

1. 复制环境变量模板并填写（`.env` 已被 `.gitignore` 排除，严禁提交）：

   ```bash
   cp .env.example .env
   ```

   Windows PowerShell 用 `Copy-Item .env.example .env`。至少填写 `DEMO_TOKEN`；接入真实模型时设 `LLM_PROVIDER=zhipu` 与 `LLM_API_KEY`（留 `stub` 则占位回复；`zhipu` + 无效 Key 会自动走降级链）。
2. 一键启动开发模式（后端 8080 + 前端 5173）：

   ```bash
   bash scripts/dev.sh
   ```

   Windows：`powershell -ExecutionPolicy Bypass -File scripts\dev.ps1`
3. 打开 <http://localhost:5173>；脚本会输出访问地址与脱敏后的演示 Token（仅显示前 4 位与长度）。
4. 生产模式演示（前端 build + 后端 jar + Vite preview 静态托管）：

   ```bash
   bash scripts/demo.sh
   ```

   Windows：`powershell -ExecutionPolicy Bypass -File scripts\demo.ps1`
5. 按 `Ctrl+C` 优雅停止前后端两个进程并释放端口。

> 启动约定：缺少 `.env` 或端口 5173 / 8080 被占用时脚本会提示并退出（不自动 kill 旧进程）；后端启动时自动加载仓库根 `.env`（进程环境变量优先）；`scripts/dev.*` 会把根 `.env` 的 `DEMO_TOKEN` 自动注入为前端 `VITE_DEMO_TOKEN`；前端 `VITE_*` 变量模板见 [frontend/.env.example](frontend/.env.example)。
>
> 演示 Token 说明：**演示 Token 非机密**——`VITE_DEMO_TOKEN` 会进入前端构建产物（`demo.*` 打包的 bundle 中可见），仅用于防止误调用；**生产部署需替换为后端会话鉴权**（`X-Session-Token`，`/api/session` 签发）。请求头 `X-Demo-Token` 与 `.env` 的 `DEMO_TOKEN` 常量时间比对，未配置时后端打印 WARN 并禁用该通道（不会静默放行）。

### 环境变量与鉴权（[.env.example](.env.example)）

| 变量 | 说明 |
|---|---|
| `DEMO_TOKEN` | 演示门禁 Token（请求头 `X-Demo-Token`）；留空则禁用该通道，仅会话鉴权 |
| `LLM_PROVIDER` / `LLM_API_KEY` / `LLM_BASE_URL` / `LLM_MODEL` / `LLM_FALLBACK_MODEL` / `LLM_VISION_MODEL` / `LLM_EMBEDDING_MODEL` | 大模型配置；`stub` 演示模式无需 Key，`zhipu` 走智谱开放平台 |
| `TTS_PROVIDER` / `TTS_API_KEY` / `TTS_BASE_URL` / `TTS_MODEL` / `TTS_VOICE` | TTS 配置（默认跟随 `LLM_PROVIDER`，可单独覆盖） |
| `APP_CORS_ALLOWED_ORIGINS` | 允许的前端来源，逗号分隔，默认 `http://localhost:5173` |
| `RATE_LIMIT_PER_TOKEN_CONTENT` / `RATE_LIMIT_PER_TOKEN_AI` / `RATE_LIMIT_PER_IP` / `RATE_LIMIT_PER_IP_SESSION` | 限流阈值；代码默认值仍为 30 / 10 / 120 / 10（契约脚本依赖默认 429 语义），模板中为演示放宽值 |
| `VITE_API_BASE_URL` | 前端 API 基址，默认 `http://localhost:8080`（[frontend/.env.example](frontend/.env.example)） |
| `VITE_DEMO_TOKEN` | 前端自动携带的 `X-Demo-Token`（非机密，见上） |

### 接入真实 AI（智谱开放平台）

1. 注册 [智谱开放平台](https://open.bigmodel.cn)，控制台「API 密钥」创建 Key（GLM-4-Flash / GLM-4V-Flash 为免费档，演示成本约等于零）
2. 在 `.env` 中设 `LLM_PROVIDER=zhipu`、`LLM_API_KEY=<你的 Key>`，重新运行一键脚本；也可用进程环境变量覆盖 `.env`
3. **未配置 Key 也能跑**：`LLM_PROVIDER=stub`（默认）自动进入占位回复模式；`zhipu` + 无效 Key 时问答/讲解自动降级为「AI 服务暂时不可用，已切换至离线讲解模式。」，全链路界面照常可演示

**真实密钥严禁提交入库**：`.env`、`backend/.env`、`frontend/.env` / `.env.development` / `.env.production` 均已被 `.gitignore` 排除；启动日志只打印脱敏 Token 与 `.env` 路径/条目数（不打印值）。

### 公网部署（可选）

- 后端：`cd backend && mvn -B -ntp -DskipTests package` 后以 `java -jar target/guijian-guangxi-backend-0.1.0.jar` 启动（工作目录 `backend/`，内容目录默认 `../content`；建议 HTTPS 反向代理）。
- 前端：`cd frontend && npm run build`，将 `dist/` 交给任意静态服务器（SPA 回退到 `index.html`）；构建时按需注入 `VITE_API_BASE_URL`（指向公网后端地址）。
- 必须设置的环境变量（不写具体值，按部署环境填写）：
  - `LLM_API_KEY`（及 `LLM_PROVIDER=zhipu`）：真实模型密钥；
  - `DEMO_TOKEN`：演示门禁 Token（公网建议使用高强度随机串，或不设 `VITE_DEMO_TOKEN` 仅走会话鉴权）；
  - `APP_CORS_ALLOWED_ORIGINS`：实际前端域名（多个用逗号分隔）；
  - `RATE_LIMIT_PER_TOKEN_CONTENT` / `RATE_LIMIT_PER_TOKEN_AI` / `RATE_LIMIT_PER_IP` / `RATE_LIMIT_PER_IP_SESSION`：按预期并发调整，勿沿用演示放宽值。
- 注意：前端 bundle 中的 `VITE_DEMO_TOKEN` 对所有访问者可见，公网部署应视为公开标识而非机密，并依赖后端会话鉴权限制实际调用。

### 性能优化（3D 场景，低端机流畅）

| 手段 | 说明 |
|---|---|
| 几何合批 | 省图普通 10 市顶面/侧壁合并（2 draw call）、城市图区县凸台顶面+侧壁合并（vertex colors 保留明度错落）、描边全省合并为 1 条 LineSegments |
| 光柱 InstancedMesh | 城市图景点光柱 + 拾取球实例化合批，N 根光柱 → 1 draw call |
| 几何去重 | 挤出几何 `mergeVertices` 顶点合并（实测 41916 → 21030，省 50%） |
| LOD | 省图四城高台两档：远距 130 单位切环坐标抽稀几何（顶点约 -50%） |
| 纹理/DPR | 程序化纹理 512→384；DPR 上限 2→1.75（低端核数 ≤4 压 1.25） |
| 首屏 loading | 两阶段占位（数据装载 → 3D 场景构建），省图 ready 信号经 Pinia 撤销 |
| FPS 面板 | dev-only stats 面板（FPS / draw calls / 三角形数，顶部居中），生产构建零体积 |
| 生产构建体积（实测 2026-12-21） | `npm run build`：`index` 1,059.54 kB（gzip 348.99 kB）、`webgl` 728.15 kB（gzip 199.64 kB）；存在 2 个 >500kB chunk 告警（Vite 提示，不阻断，阶段 8 优化项） |

**draw calls 实测**（`renderer.info`，headless Chrome + SwiftShader；带 stats 面板与 `[GX 性能]` console 指标，可复现）：

| 视图 | 优化前（按对象数核算） | 优化后（实测） |
|---|---|---|
| 广西省图 | ≈62 | **44**（顶点另省 50%，LOD 远档更省） |
| 城市地图 | ≈52 | **33** |

> 说明：本项目 3D 纹理全部为 Canvas 程序化生成（零外部图片资源），无需 webp/ktx2 压缩流程；实拍照片走景点页懒加载链路。FPS 与真机 GPU 强相关——软渲染环境 FPS 仅作链路验证，真机（含核显）可由 dev stats 面板现场读数，draw call 削减在任意设备均等生效。

## 团队信息

- 团队名：绿水千山
- 团队编号：40996
- 赛道：AI Web 网页开发挑战赛 · 大学B组
- 学校：百色学院

## License

仅供比赛评审与学习交流使用。
