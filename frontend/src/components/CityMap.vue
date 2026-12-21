<template>
  <div class="city-map" :class="`ink-city-${city.id}`">
    <!-- 城市背景图：底层模糊 cover 补边 + 上层 contain 完整原图（无拉伸），再蒙宣纸雾 -->
    <CityBackdrop :city-id="city.id" />

    <!-- 2D SVG 降级地图（无 WebGL / map3D 关闭 / map2DFallback 开启） -->
    <Map2D v-if="use2D" mode="city" :city="city" @pick="pickAttraction" @ready="emit('ready')" />
    <!-- Three.js 画布容器：区县挤出浮雕 + 景点光柱 + 氛围件（视觉与首页省图一致） -->
    <div v-else-if="use3D" ref="stageRef" class="map-canvas" :aria-label="`${city.name}3D地图`"></div>

    <!-- 景点 hover 跟随提示 -->
    <CitySpotTooltip :tooltip="tooltip" />

    <!-- 景点清单：信息展示 + 100% 可靠的卡片入口（不依赖 3D 拾取） -->
    <CitySpotList :city="city" :attractions="store.cityAttractions" :use3d="use3D" @pick="pickAttraction" />

    <CityHeader :city="city" @back="store.backToProvince()" />

    <!-- 装饰性竖排短句：按城市由 ink.css 注入，pointer-events 穿透不挡交互 -->
    <p class="ink-city-poem ink-title" aria-hidden="true"></p>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onBeforeUnmount } from 'vue'
import { ElMessage } from 'element-plus'
import { useAppStore } from '@/stores/app'
import { useCityMap3d } from '@/composables/useCityMap3d'
import type { CityMap3dApi } from '@/composables/useCityMap3d'
import flags from '@/config/feature.flags'
import { isWebGLAvailable, useWebGLLost } from '@/utils/webgl'
import Map2D from '@/components/Map2D.vue'
import CityBackdrop from '@/components/CityBackdrop.vue'
import CitySpotTooltip from '@/components/CitySpotTooltip.vue'
import CitySpotList from '@/components/CitySpotList.vue'
import CityHeader from '@/components/CityHeader.vue'
import type { CityInfo } from '@/stores/app'

/** 景点拾取载荷（与 Map2D 本地 AttractionInfo / store AttractionInfo 的最小公共结构对齐） */
type CitySpotPick = { id: string; name: string; coord?: [number, number] }

const props = defineProps<{ city: CityInfo }>()
const emit = defineEmits(['ready'])

const store = useAppStore()
const stageRef = ref<HTMLElement | null>(null)
let api: CityMap3dApi | null = null
const use2D = computed(() => ((!isWebGLAvailable() || !flags.map3D) && flags.map2DFallback) || useWebGLLost().value)
const use3D = computed(() => flags.map3D && isWebGLAvailable() && !useWebGLLost().value)
const tooltip = reactive({ show: false, name: '', summary: '', x: 0, y: 0 })

/** 点击景点：flyTransition 开 → 贝塞尔飞抵光柱上方再弹卡片；关 → 硬切原逻辑 */
function pickAttraction(a: CitySpotPick): void {
  if (flags.flyTransition && api) {
    api.flyTo(a.id, { onArrive: () => store.openAttraction(a) })
  } else {
    store.openAttraction(a)
  }
}

onMounted(async () => {
  if (!use3D.value) {
    emit('ready')
    return
  }
  const container = stageRef.value
  if (!container) return
  const instance = useCityMap3d()
  api = instance
  try {
    await instance.init(container, {
      city: props.city,
      attractions: store.cityAttractions,
      onPick: pickAttraction,
      onHoverSpot: (info) => {
        tooltip.show = !!info
        if (info) {
          tooltip.name = info.attraction.name
          tooltip.summary = (info.attraction.summary ?? '').slice(0, 42) + '…'
          tooltip.x = info.x
          tooltip.y = info.y
        }
      },
    })
  } catch (err) {
    console.error('城市地图加载失败', err)
    const errMsg = err instanceof Error ? err.message : ''
    ElMessage.error(errMsg || `${props.city.fullName}地图加载失败`)
  }
})

onBeforeUnmount(() => {
  if (stageRef.value) api?.dispose(stageRef.value)
  api = null
})
</script>

<style scoped>
.city-map {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  isolation: isolate;
  background: radial-gradient(ellipse at 50% 30%, #0c2136 0%, var(--bg-deep) 70%);
}

.map-canvas {
  position: relative;
  z-index: 1;
  width: 100%;
  height: 100%;
  cursor: grab;
}

.map-canvas:active {
  cursor: grabbing;
}

/* ---------- inkTheme 水墨风覆盖（原 ink.css §8.4/§8.8，6g-5c 迁入 scoped） ---------- */
html.ink-theme .city-map{background:var(--ink-bg)}
html.ink-theme .ink-city-poem{position:absolute;top:50%;right:34px;transform:translateY(-50%);writing-mode:vertical-rl;font-size:18px;letter-spacing:.3em;color:var(--ink-text);opacity:.3;pointer-events:none;user-select:none;z-index:5}
html.ink-theme .ink-city-guilin .ink-city-poem::after{content:'江作青罗带，山如碧玉篸'}
html.ink-theme .ink-city-nanning .ink-city-poem::after{content:'绿城半入云，邕水绕青山'}
html.ink-theme .ink-city-baise .ink-city-poem::after{content:'千峰赤壁立，一水绕边城'}
html.ink-theme .ink-city-beihai .ink-city-poem::after{content:'潮平两岸阔，银滩接天光'}
</style>
