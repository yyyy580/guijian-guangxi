/**
 * 全站功能开关——一眼看清所有功能的启停状态。
 * 演示翻车保险：任何做不完/不稳定的功能，置 false 即从界面消失，作品照样完整。
 * 规则：只增不删；关闭的功能代码保留，不删除。
 */
export default {
  // --- P0 地图 ---
  map3D: true,          // 3D 浮雕地图（Three.js：省图 + 四城地图 + 数据大屏）
  map2DFallback: true,  // 2D SVG 降级地图（答辩无 WebGL 时切换）
  flyTransition: true,      // 景点飞行运镜：贝塞尔曲线相机飞行后再弹卡片（关=点击硬切原逻辑）
  // --- P1 骨肉 ---
  voiceWelcome: true,   // hover/进入城市时欢迎语音"XX欢迎您"（speechSynthesis 本地方案）
  cityDrilldown: true,  // 城市下钻转场动画

  // --- P3 视觉 ---
  inkTheme: true,       // 宣纸青绿主题层：开启加载 ink.css；3D 渲染层为青绿山水基线（关闭仅 UI 回退深色科技风）
  // 首页山水画水面流光：speed=速度倍率(0.1~3)，direction=1 自左向右 / -1 反向，opacity=整体强度(0~1)
  riverFlow: { enabled: true, speed: 1, direction: 1, opacity: 1 },

  // --- P2 智能 ---
  awakenVideo: true,    // "唤醒风景"：静照切 AI 图生视频（九景素材已预生成，点击懒加载+失败回退）
  ragChat: true,        // RAG 知识问答（stub 演示模式可用，配 Key 后走真实大模型）
  ttsNarrator: true,    // AI 讲解员：流式字幕 + 真 TTS 语音（GLM-TTS，失败自动回退本地合成）
  sttInput: true,       // 语音提问：Web Speech API 语音转文字（Chrome/Edge），不支持时按钮置灰优雅降级
}
