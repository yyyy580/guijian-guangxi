# 桂见广西

> 一座让人隔着屏幕就想动身的广西——3D 地图漫游四城九景，AI 替风景开口说话。

第九届传智杯 · AI Web 网页开发挑战赛参赛作品（大学B组）。

> 最后更新：2026-12-21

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

详细设计见 [docs/技术文档.md](docs/技术文档.md) 与 [docs/开发计划方案-v0.1.md](docs/开发计划方案-v0.1.md)；测试与验收见 [docs/testid-matrix.md](docs/testid-matrix.md) 与 [docs/7c-验收报告.md](docs/7c-验收报告.md)。完整版及 docx/pdf 见赛事材料包；提交历史见 `git log`。

## 运行指南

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

### 前端（端口 5173）

```bash
cd frontend
npm install
npm run dev
```

### 后端（端口 8080）

首选（Windows 双击即可，交互式粘贴 Key）：

```bash
cd backend
./启动后端.bat
```

或 PowerShell 脚本 / 手动方式：

```bash
cd backend
./start-backend.ps1    # 或直接: mvn spring-boot:run
```

### 接入真实 AI（智谱开放平台）

1. 注册 [智谱开放平台](https://open.bigmodel.cn)，控制台「API 密钥」创建 Key（GLM-4-Flash / GLM-4V-Flash 为免费档，演示成本约等于零）
2. 启动后端时按脚本提示粘贴 Key；或手动设置环境变量：

```powershell
$env:LLM_PROVIDER = "zhipu"
$env:LLM_API_KEY  = "你的Key"
mvn spring-boot:run
```

3. **未配置 Key 也能跑**：自动进入 stub 演示模式，问答/讲解以占位内容流式输出，全链路界面照常可演示

环境变量模板见 [.env.example](.env.example)。**真实密钥严禁提交入库**（`.gitignore` 已排除 `.env`，推荐环境变量方式注入）。

## 团队信息

- 团队名：绿水千山
- 团队编号：40996
- 赛道：AI Web 网页开发挑战赛 · 大学B组
- 学校：百色学院

## License

仅供比赛评审与学习交流使用。
