<template>
  <svg class="map-2d" data-testid="map-2d" :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="xMidYMid meet" :aria-label="ariaLabel">
    <g>
      <path v-for="(feature, index) in features" :key="index" :d="pathOf(feature)" class="district" :class="{ four: !!cityOf(feature) }" @click="onFeatureClick(feature)" />
    </g>
    <g v-if="mode === 'province'">
      <template v-for="node in cityNodes" :key="node.city.id">
        <circle class="city-node" :data-testid="`city-node-${node.city.id}`" :cx="node.x" :cy="node.y" r="22" :fill="node.city.color || '#4a7c8e'" role="button" tabindex="0" :aria-label="`进入${node.city.fullName || node.city.name}`" @click="drill(node.city)" @keydown.enter="drill(node.city)" />
        <text class="city-label" :x="node.x" :y="node.y + 5" text-anchor="middle">{{ node.city.name }}</text>
      </template>
    </g>
    <g v-else>
      <template v-for="node in spotNodes" :key="node.attraction.id">
        <circle class="attraction-node" :data-testid="`attraction-node-${node.attraction.id}`" :cx="node.x" :cy="node.y" r="15" :fill="cityColor" role="button" tabindex="0" :aria-label="`查看${node.attraction.name}`" @click="pick(node.attraction)" @keydown.enter="pick(node.attraction)" />
        <text class="spot-label" :x="node.x" :y="node.labelY" text-anchor="middle">{{ node.attraction.name }}</text>
      </template>
    </g>
    <g class="notice" data-testid="fallback-2d-notice">
      <rect class="notice-bg" x="80" y="8" width="640" height="36" rx="18" />
      <text class="notice-text" x="400" y="32" text-anchor="middle">当前浏览器不支持 3D，已切换为 2D 地图；AI 问答与语音讲解不受影响。</text>
    </g>
    <text v-if="error" class="error-text" :x="W / 2" :y="H / 2" text-anchor="middle">{{ error }}</text>
  </svg>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import { geoArea, geoMercator, geoPath, type GeoPermissibleObjects } from 'd3-geo'
import { useAppStore } from '@/stores/app'
import { getGeoJson } from '@/services/content.service'

type LonLat = [number, number]
type PolyCoords = LonLat[][]
type GeoGeometry = { type: 'Polygon'; coordinates: PolyCoords } | { type: 'MultiPolygon'; coordinates: PolyCoords[] }
interface GeoFeature { properties?: { name?: string; centroid?: LonLat; center?: LonLat } | null; geometry: GeoGeometry | null }
interface GeoData { features: GeoFeature[] }
interface CityInfo { id: string; name: string; fullName?: string; color?: string; coord?: LonLat; attractions?: string[] }
interface AttractionInfo { id: string; name: string; coord?: LonLat }
interface CityNode { city: CityInfo; x: number; y: number }
interface SpotNode { attraction: AttractionInfo; x: number; y: number; labelY: number }

const W = 800
const H = 620
const props = withDefaults(defineProps<{ mode?: 'province' | 'city'; city?: CityInfo | null }>(), { mode: 'province', city: null })
const emit = defineEmits<{ drill: [city: CityInfo]; pick: [attraction: AttractionInfo]; ready: [] }>()
const store = useAppStore()
const geojson = ref<GeoData | null>(null)
const error = ref('')
const ariaLabel = computed(() => (props.mode === 'city' ? `${props.city?.fullName || props.city?.name || ''}2D地图` : '广西2D地图'))

function reverseRings(data: GeoData): GeoData {
  for (const feature of data.features) {
    const geometry = feature.geometry
    if (!geometry || geoArea(feature as unknown as GeoPermissibleObjects) <= Math.PI * 2) continue
    if (geometry.type === 'MultiPolygon') geometry.coordinates = geometry.coordinates.map((poly) => poly.map((ring) => ring.slice().reverse()))
    else geometry.coordinates = geometry.coordinates.map((ring) => ring.slice().reverse())
  }
  return data
}

async function load(): Promise<void> {
  error.value = ''
  const prefix = props.mode === 'city' ? (props.city?.fullName || props.city?.name || '') : '广西'
  try {
    const name = props.mode === 'city' && props.city ? props.city.id : 'guangxi'
    const data = (await getGeoJson(name)) as unknown as GeoData
    if (!data.features?.length) throw new Error('features 为空')
    geojson.value = reverseRings(data)
  } catch (err) {
    geojson.value = null
    error.value = `${prefix}地图数据加载失败：${(err as Error)?.message || '请稍后重试'}`
  } finally {
    emit('ready')
  }
}

watch(() => [props.mode, props.city?.id], load)
onMounted(load)

const features = computed(() => geojson.value?.features ?? [])
const projection = computed(() => (geojson.value ? geoMercator().fitExtent([[56, 64], [W - 56, H - 56]], geojson.value as unknown as GeoPermissibleObjects) : null))
const pathGen = computed(() => (projection.value ? geoPath(projection.value) : null))
const cityColor = computed(() => props.city?.color || '#4a7c8e')
const cities = computed(() => (store.cities as CityInfo[] | undefined) ?? [])
const attractions = computed<AttractionInfo[]>(() => {
  const ids = props.city?.attractions
  if (!Array.isArray(ids)) return []
  const map = (store.attractions as Record<string, AttractionInfo> | undefined) ?? {}
  return ids.map((id) => map[id]).filter((item): item is AttractionInfo => Boolean(item))
})

function pathOf(feature: GeoFeature): string {
  return pathGen.value?.(feature as unknown as GeoPermissibleObjects) ?? ''
}
function pointOf(coord: LonLat | undefined): [number, number] | null {
  if (!projection.value || !coord) return null
  const p = projection.value(coord)
  return p ? [p[0], p[1]] : null
}
function cityOf(feature: GeoFeature): CityInfo | undefined {
  if (props.mode !== 'province') return undefined
  const short = (feature.properties?.name || '').replace('市', '')
  return cities.value.find((city) => city.name.replace('市', '') === short)
}

const cityNodes = computed<CityNode[]>(() => {
  if (props.mode !== 'province') return []
  return cities.value.map((city) => {
    const short = city.name.replace('市', '')
    const feature = features.value.find((item) => (item.properties?.name || '').replace('市', '') === short)
    const coord = feature?.properties?.centroid || feature?.properties?.center || city.coord
    const point = pointOf(coord)
    return point ? { city, x: point[0], y: point[1] } : null
  }).filter((node): node is CityNode => node !== null)
})

const spotNodes = computed<SpotNode[]>(() => {
  if (props.mode !== 'city') return []
  return attractions.value.map((attraction, index) => {
    const point = pointOf(attraction.coord)
    return point ? { attraction, x: point[0], y: point[1], labelY: point[1] + (index % 2 === 0 ? 30 : -20) } : null
  }).filter((node): node is SpotNode => node !== null)
})

function drill(city: CityInfo): void { emit('drill', city) }
function pick(attraction: AttractionInfo): void { emit('pick', attraction) }
function onFeatureClick(feature: GeoFeature): void {
  const city = cityOf(feature)
  if (city) drill(city)
}
</script>

<style scoped>
.map-2d{display:block;width:100%;height:100%;user-select:none}
.district{fill:#dce9e0;stroke:#2f4438;stroke-opacity:.3;stroke-width:1;vector-effect:non-scaling-stroke}
.district.four{fill:#b7d3c2;stroke-opacity:.6;cursor:pointer;transition:fill .2s}
.district.four:hover{fill:#a3c8b3}
.city-node,.attraction-node{cursor:pointer;stroke:#fff;stroke-width:2;transition:opacity .2s}
.city-node:hover,.attraction-node:hover{opacity:.82}
.city-label{font-size:14px;font-weight:600;fill:#fff;pointer-events:none;letter-spacing:1px}
.spot-label{font-size:12px;font-weight:600;fill:#20342a;pointer-events:none}
.notice{pointer-events:none}
.notice-bg{fill:rgba(245,240,230,.94);stroke:rgba(47,68,56,.28)}
.notice-text{font-size:15px;fill:#2f4438}
.error-text{font-size:16px;fill:#a33}
</style>
