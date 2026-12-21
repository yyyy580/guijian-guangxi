<template>
  <div class="home">
    <!-- 三级视图链：广西省图 → 城市地图 → 景点页，同一镜头感转场。
         !booting 门控：省图 init 需要完整四城清单匹配点击热区/光柱，
         过早挂载会让全部网格 city=null、点击落入"敬请期待"分支。
         坑：CityMap 不能用 v-else 兜底——boot 期间前两分支皆假时它会被
         带 currentCity=null 渲染出 null.id，必须显式 v-else-if 守卫 -->
    <Transition name="drill" mode="out-in">
      <ThreeMapStage
        v-if="!store.currentCity && !dataBoot"
        key="province"
        @drill="onDrill"
      />
      <AttractionView
        v-else-if="store.currentAttraction"
        :key="store.currentAttraction.id"
      />
      <CityMap v-else-if="store.currentCity" :key="store.currentCity.id" :city="store.currentCity" />
    </Transition>

    <!-- 全局知识问答浮窗（不随视图切换销毁，会话保留） -->
    <ChatPanel v-if="flags.ragChat" />

    <!-- 内容加载失败提示（C-11） -->
    <div v-if="contentError" data-testid="content-error" class="content-error">{{ contentError }}</div>

    <!-- 首屏启动遮罩：四城九景数据 + 省图 3D 初始化任一未就绪即盖住空白，
         loading 文案分两阶段（数据装载 → 场景构建），避免地图闪断 -->
    <Transition name="boot-fade">
      <div v-if="booting" class="boot-overlay">
        <i class="ink-paper-texture" aria-hidden="true"></i>
        <div class="boot-ring"></div>
        <p class="boot-text ink-title">{{ dataBoot ? '桂见广西 · 正在唤醒四城九景' : '桂见广西 · 正在构建 3D 地图' }}<i class="ink-boot-dot" aria-hidden="true"></i></p>
      </div>
    </Transition>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import ThreeMapStage from '@/components/ThreeMapStage.vue'
import CityMap from '@/components/CityMap.vue'
import AttractionView from '@/components/AttractionView.vue'
import ChatPanel from '@/components/ChatPanel.vue'
import flags from '@/config/feature.flags'
import { useAppStore } from '@/stores/app'
import type { CityInfo } from '@/stores/app'
import { welcomeOnce } from '@/composables/useVoice'
import { listCities, getAttraction } from '@/services/content.service'

const store = useAppStore()
const contentError = ref('')

/** 四城九景数据就绪信号 */
const dataBoot = computed(() => !store.cities.length || !Object.keys(store.attractions).length)

/** 首屏 loading：数据 + 省图场景（store.provinceReady）任一未就绪即显示（两阶段文案） */
const booting = computed(() => dataBoot.value || (!store.currentCity && !store.provinceReady))

if (import.meta.env.DEV) {
  // 调试入口：无头测试可直接操纵 store 验证视图流转（与 __cityChart 同款约定）
  window.__store = store
}

onMounted(async () => {
  try {
    const cities = await listCities()
    store.setCities(cities)
    // 九景详情并发拉取（经内容 API，会话 token 由 http.ts 注入）
    const ids: string[] = cities.flatMap((c) =>
      Array.isArray(c.attractions)
        ? c.attractions.filter((x: unknown): x is string => typeof x === 'string')
        : [],
    )
    const list = await Promise.all(ids.map((id) => getAttraction(id)))
    store.setAttractions(list)
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : ''
    contentError.value = errMsg || '内容加载失败，请刷新重试。'
  }
})

/** 省图任一入口（光柱/图例/城市区域）选中城市 → 下钻城市视图 */
function onDrill(city: CityInfo): void {
  if (!flags.cityDrilldown) return
  // 进入城市时播欢迎语：点击自带用户手势，语音可正常触发
  setTimeout(() => welcomeOnce(city), 500)
}
</script>

<style scoped>
.home {
  width: 100%;
  height: 100%;
}

/* ---------- 首屏启动遮罩 ---------- */
.boot-overlay {
  position: fixed;
  inset: 0;
  z-index: 300;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 22px;
  background:
    radial-gradient(ellipse at 50% 38%, rgba(20, 52, 84, 0.5) 0%, transparent 62%),
    var(--bg-deep, #07131f);
}

.boot-ring {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  border: 3px solid rgba(125, 211, 252, 0.18);
  border-top-color: var(--accent, #38bdf8);
  animation: boot-spin 0.9s linear infinite;
}

.boot-text {
  font-size: 14px;
  letter-spacing: 4px;
  color: rgba(232, 241, 248, 0.72);
  animation: boot-breathe 2s ease-in-out infinite;
}

@keyframes boot-spin {
  to {
    transform: rotate(360deg);
  }
}

@keyframes boot-breathe {
  0%,
  100% {
    opacity: 0.55;
  }
  50% {
    opacity: 1;
  }
}

.boot-fade-leave-active {
  transition: opacity 0.6s ease;
}

.boot-fade-leave-to {
  opacity: 0;
}

/* 镜头感下钻转场：进入时由近推远 */
.drill-enter-active {
  transition: all 0.65s cubic-bezier(0.22, 0.61, 0.36, 1);
}

.drill-leave-active {
  transition: all 0.4s ease;
}

.drill-enter-from {
  opacity: 0;
  transform: scale(1.08);
}

.drill-leave-to {
  opacity: 0;
  transform: scale(0.96);
}

.content-error{position:fixed;top:20px;left:50%;transform:translateX(-50%);z-index:400;padding:10px 18px;border:1px solid rgba(180,71,47,.45);border-radius:8px;background:rgba(245,240,230,.96);color:#8a2f1f;font-size:13px;pointer-events:none}
/* ---------- inkTheme 水墨风覆盖（原 ink.css §8.6，6g-5c 迁入 scoped） ---------- */
html.ink-theme .boot-overlay{background:var(--ink-bg)}
html.ink-theme .boot-overlay .boot-ring{border-color:var(--ink-line);border-top-color:var(--ink-blue)}
html.ink-theme .boot-overlay .boot-text{color:var(--ink-text-2)}
html.ink-theme .boot-overlay .ink-boot-dot{width:6px;height:6px;margin-left:10px;border-radius:50%;background:var(--ink-seal);vertical-align:middle;animation:ink-boot-breathe 1.6s var(--ink-ease) infinite}
@keyframes ink-boot-breathe{0%,100%{opacity:.35;scale:.85}50%{opacity:1;scale:1.15}}
html.ink-theme .boot-fade-leave-active{transition:opacity 500ms var(--ink-ease),-webkit-mask-size 500ms var(--ink-ease),mask-size 500ms var(--ink-ease);-webkit-mask-image:radial-gradient(circle,transparent 30%,#000 68%);mask-image:radial-gradient(circle,transparent 30%,#000 68%);-webkit-mask-repeat:no-repeat;mask-repeat:no-repeat;-webkit-mask-position:center;mask-position:center;-webkit-mask-size:100% 100%;mask-size:100% 100%}
html.ink-theme .boot-fade-leave-to{opacity:0;-webkit-mask-size:320% 320%;mask-size:320% 320%}
</style>
