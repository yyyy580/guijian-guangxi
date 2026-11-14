# 桂见广西

> 一座让人隔着屏幕就想动身的广西——3D 地图漫游四城九景，AI 替风景开口说话。

第九届传智杯 · AI Web 网页开发挑战赛参赛作品（大学B组）。

## 作品简介

**核心体验**：广西 3D 浮雕地图 → 左键点击四色城市光柱（百色红 / 南宁绿 / 北海蓝 / 桂林青）→ 下钻城市地图 → 点击景点光柱 → 沉浸式景点卡片；首页右上「▦ 数据大屏」可切换可视化大屏视图。

**AI 五层能力**：

| 能力 | 说明 | 模型 |
|---|---|---|
| RAG 知识问答（多轮 + 工具调用） | 九景内容自动构建向量知识库，只依据资料回答并附参考来源，拒绝编造；sessionId 会话记忆支持追问与指代消解；支持 function calling——"桂林明天天气怎么样，适合去漓江吗"会自动调用天气工具再作答，调用过程实时可见 | glm-4-flash + embedding-3 |
| 路线规划 Agent | 输入天数/预算/兴趣标签（山水、红色、海滨、美食），输出结构化行程 JSON + 流式口语化推荐语；景点严格限定九景白名单，禁止编造 | glm-4-flash |
| AI 讲解员 | 依据景点全量资料生成口播讲解词，流式字幕 + 逐句语音朗读 | glm-4-flash |
| 多模态识景 | 上传旅行照片，AI 描述风景与氛围并给出旅行建议 | glm-4v-flash |
| 唤醒风景 | 静照无缝切换 AI 图生视频（即梦/可灵生成，前端懒加载+失败回退） | 图生视频 |

**内容四重叙事**：每个景点含「地理科普 / 民间传说 / 历史人事 / 风物延伸」四个篇章，内容层 JSON 数据驱动——改景点零代码，后端启动自动重建 RAG 索引。

**宣纸青绿山水视觉**：全站采用宣纸亮色体系——`#f4f0e6` 宣纸底 + 白色 42% 半透明面板 + 深灰墨线 + 石绿/石青点缀，朱砂只用于印章与少量活跃态；面板四角纯 CSS 回纹、轻微 3px 模糊，按钮白底墨线框、hover 淡青绿水墨晕染；问答/讲解/景点卡片/城市 HUD/大屏/首屏统一楷体，气泡与行程卷轴使用 feTurbulence 宣纸噪点，四城地图配专属竖排落款；3D 渲染层为白天青绿山水——透明 Canvas + 宣纸青灰雾、哑光石绿/石青地形、深绿实心侧壁（隐藏逐面结构线，去白条纹）、石青/朱砂低透明光柱、灰白墨迹飞线、极淡云雾底座，移除 Bloom/粒子/科技网格；首页叠加纯 CSS/SVG 画卷层（三层 20%~30% 透明度柔化远山、云雾、飞鸟、水面孤舟、卷轴包边，全部 pointer-events:none），不改拾取/LOD/合批逻辑。

## 技术架构

```
guijian-guangxi/
├─ frontend/    Vue3 + Vite + Pinia + Element Plus + Three.js + GSAP
│               ├─ 三级整页下钻：广西浮雕省图 → 城市区县地图（区县凸台/景点光柱）→ 景点详情
│               ├─ 镜头感运镜：点击景点贝塞尔曲线飞行后弹卡（GSAP 1.25s power2.inOut，可一键关闭回退硬切）
│               ├─ 宣纸青绿主题层：styles/ink.css 设计令牌 + 白色半透明宣纸面板/回纹/宣纸噪点/印章/文旅落款；components/InkFrame.vue 包装组件；directives/inkRipple.js 点击墨晕；由 inkTheme 开关条件加载
│               ├─ 国风画卷层：components/InkScenery.vue 纯 CSS/SVG 三层远山、云雾、飞鸟、水面孤舟、卷轴包边（pointer-events:none）
│               ├─ 3D 青绿山水渲染层：透明 Canvas + 宣纸青灰雾，Hemisphere/Ambient 白天光照，哑光石绿/石青地形 + 深绿实心侧壁（隐藏结构线），石青/朱砂光柱 + 灰白飞线，极淡云雾底座；移除 Bloom/粒子/网格（不改拾取/LOD/InstancedMesh 逻辑）
│               ├─ 数据大屏 /screen（挤出地图 + 人口光柱 + 飞线 + CSS2D 标牌）
│               ├─ SSE 流式问答与讲解（字幕只增不减，语音逐句投喂）
│               ├─ 讲解员"边说边播"：后端标点切句 sentence 事件 + 前端语音队列预取播放，首句 1 秒开口
│               ├─ 语音交互闭环：麦克风语音提问（Web Speech API 本地识别）+ TTS 语音回答，自动互斥防回声
│               └─ feature.flags 功能开关（任何不稳定功能一键隐藏，作品照样完整）
├─ backend/     Spring Boot 3 + Java 虚拟线程
│               ├─ AI 适配器模式：provider=stub/zhipu 环境变量一键切换，供应商可整体替换
│               ├─ 简化版 RAG：内容 JSON 自动分块，向量检索优先、关键词兜底，当前景点加权
│               ├─ 多轮会话：sessionId + 最近 6 轮历史（内存 Map），指代消解追问
│               ├─ 工具调用（function calling）：天气/景点资料/行程规划/美食 4 工具白名单注册，SSE tool_call 事件全程可视
│               ├─ 路线规划 Agent：结构化行程 JSON + 九景白名单校验 + stub 模板，SSE 先推 plan 再流式讲解
│               └─ SSE 统一 JSON 消息协议（sources / tool_call / plan / delta / done / error）
├─ content/     内容数据层（城市 / 景点 / 美食 / GeoJSON，全部 JSON）
└─ docs/        方案书与架构文档
```

详细设计见 [docs/技术文档.md](docs/技术文档.md) 与 [docs/开发计划方案-v0.1.md](docs/开发计划方案-v0.1.md)。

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
| FPS 面板 | dev-only stats 面板（FPS / draw calls / 三角形数，右上角），生产构建零体积 |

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

1. 注册 [智谱开放平台](https://open.bigmodel.cn)，控制台「API 密钥」创建 Key（GLM-4-Flash / GLM-4V-Flash 为免费档，embedding-3 新用户有赠送额度，演示成本约等于零）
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
