import { createApp } from 'vue'
import { createPinia } from 'pinia'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import App from './App.vue'
import router from './router'
import flags from './config/feature.flags'
import { installInkRipple } from './directives/inkRipple'
import './styles/main.css'
import './styles/base.css'
import { bootstrapSkeleton } from './app/skeleton-entry'
bootstrapSkeleton();

// 暗墨留白主题层：仅在 inkTheme 开启时加载；关闭则 ink.css 完全不参与渲染，
// 视觉完全回退到改造前的深色科技风（无需改动任何业务组件）
if (flags.inkTheme) {
  document.documentElement.classList.add('ink-theme')
  import('./styles/ink.css')
  installInkRipple()
}

const app = createApp(App)
const pinia = createPinia()
app.use(pinia).use(router).use(ElementPlus).mount('#app')

// 开发/测试辅助：无头浏览器拾取不了 3D 地图点击，把 store 状态挂到 window，
// E2E 直接改视图状态绕过 3D 交互。生产构建自动剔除。
if (import.meta.env.DEV) {
  window.__gxStore = pinia.state.value
}
