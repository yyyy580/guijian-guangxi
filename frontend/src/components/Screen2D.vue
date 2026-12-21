<template>
  <div class="screen-2d" data-testid="screen-2d">
    <svg class="screen-svg" :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="xMidYMid meet" aria-label="广西数据大屏 2D 降级地图">
      <g>
        <path v-for="(feature, index) in features" :key="index" :d="pathOf(feature)" class="district" :fill="palette[index % palette.length]" />
      </g>
      <g>
        <line v-for="line in flightLines" :key="line.name" :x1="line.x1" :y1="line.y1" :x2="line.x2" :y2="line.y2" class="flight" />
      </g>
      <g v-for="item in centers" :key="item.name">
        <rect class="bar" :x="item.x - 3" :y="item.barTop" width="6" :height="item.barH" rx="3" />
        <text class="city-label" :x="item.x" :y="item.y + 20" text-anchor="middle">{{ item.short }}</text>
        <text class="city-value" :x="item.x" :y="item.y + 34" text-anchor="middle">{{ item.population }}万</text>
      </g>
      <text v-if="error" class="error-text" :x="W / 2" :y="H / 2" text-anchor="middle">{{ error }}</text>
    </svg>
    <p class="notice" data-testid="fallback-2d-notice">当前浏览器不支持 3D，已切换为 2D 地图；AI 问答与语音讲解不受影响。</p>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { geoArea, geoMercator, geoPath, type GeoPermissibleObjects } from 'd3-geo'
import { getGeoJson } from '@/services/content.service'

type LonLat = [number, number]
type PolyCoords = LonLat[][]
type GeoGeometry = { type: 'Polygon'; coordinates: PolyCoords } | { type: 'MultiPolygon'; coordinates: PolyCoords[] }
interface GeoFeature { properties?: { name?: string; centroid?: LonLat; center?: LonLat } | null; geometry: GeoGeometry | null }
interface GeoData { features: GeoFeature[] }
interface CenterItem { name: string; short: string; x: number; y: number; population: number; barH: number; barTop: number }

const W = 800
const H = 560
const palette = ['#b7d8c5', '#cbe3d6', '#a9cdb8', '#c3ddcf']
const POPULATION: Record<string, number> = {
  南宁市: 874, 玉林市: 580, 桂林市: 493, 贵港市: 432, 柳州市: 416,
  百色市: 357, 河池市: 342, 钦州市: 330, 梧州市: 282, 崇左市: 209,
  来宾市: 207, 贺州市: 201, 北海市: 185, 防城港市: 105,
}
const geojson = ref<GeoData | null>(null)
const error = ref('')

function reverseRings(data: GeoData): GeoData {
  for (const feature of data.features) {
    const geometry = feature.geometry
    if (!geometry || geoArea(feature as unknown as GeoPermissibleObjects) <= Math.PI * 2) continue
    if (geometry.type === 'MultiPolygon') geometry.coordinates = geometry.coordinates.map((poly) => poly.map((ring) => ring.slice().reverse()))
    else geometry.coordinates = geometry.coordinates.map((ring) => ring.slice().reverse())
  }
  return data
}

const features = computed(() => geojson.value?.features ?? [])
const projection = computed(() => (geojson.value ? geoMercator().fitExtent([[60, 80], [W - 60, H - 70]], geojson.value as unknown as GeoPermissibleObjects) : null))
const pathGen = computed(() => (projection.value ? geoPath(projection.value) : null))

function pathOf(feature: GeoFeature): string {
  return pathGen.value?.(feature as unknown as GeoPermissibleObjects) ?? ''
}

const centers = computed<CenterItem[]>(() => {
  if (!projection.value) return []
  return features.value.map((feature) => {
    const name = feature.properties?.name || ''
    const coord = feature.properties?.centroid || feature.properties?.center
    if (!coord) return null
    const point = projection.value?.(coord)
    if (!point) return null
    const population = POPULATION[name] ?? 0
    const barH = 10 + (population / 874) * 110
    return { name, short: name.replace('市', ''), x: point[0], y: point[1], population, barH, barTop: point[1] - barH - 8 }
  }).filter((item): item is CenterItem => item !== null)
})

const flightLines = computed(() => {
  const hub = centers.value.find((item) => item.name === '南宁市')
  if (!hub) return []
  return centers.value.filter((item) => item.name !== '南宁市').map((item) => ({ name: item.name, x1: hub.x, y1: hub.y, x2: item.x, y2: item.y }))
})

onMounted(async () => {
  try {
    const data = (await getGeoJson('guangxi')) as unknown as GeoData
    if (!data.features?.length) throw new Error('features 为空')
    geojson.value = reverseRings(data)
  } catch (err) {
    error.value = `广西地图数据加载失败：${(err as Error)?.message || '请稍后重试'}`
  }
})
</script>

<style scoped>
.screen-2d{position:absolute;inset:0;z-index:1;overflow:hidden}
.screen-svg{position:absolute;inset:0;width:100%;height:100%}
.district{fill-opacity:.92;stroke:#2f4438;stroke-opacity:.32;stroke-width:1.2;vector-effect:non-scaling-stroke}
.flight{stroke:#8a5a44;stroke-width:1.2;stroke-dasharray:5 6;opacity:.45;vector-effect:non-scaling-stroke}
.bar{fill:#4a7c8e;opacity:.82}
.city-label{font-size:13px;font-weight:600;fill:#2f4438;pointer-events:none}
.city-value{font-size:11px;fill:#5a6b61;pointer-events:none}
.notice{position:absolute;top:74px;left:50%;transform:translateX(-50%);margin:0;padding:8px 22px;border:1px solid rgba(47,68,56,.25);border-radius:999px;background:rgba(245,240,230,.94);color:#2f4438;font-size:13px;letter-spacing:1px;pointer-events:none;white-space:nowrap}
.error-text{font-size:16px;fill:#a33}
</style>
