import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { useAppStore } from '@/stores/app'
import flags from '@/config/feature.flags'

/**
 * 景点页状态与副作用（6g-4a 从 AttractionView.vue 抽离）：
 * store 映射、封面/背景图、唤醒视频状态机与切换逻辑；每组件实例独立。
 */
export function useAttractionState() {
  const store = useAppStore()
  const attraction = computed(() => store.currentAttraction)
  const city = computed(() => store.currentCity)
  const cityColor = computed(() => city.value?.color || 'var(--accent)')
  /** @type {import('vue').Ref<string>} */
  const tab = ref('geo')

  /** @type {import('vue').Ref<boolean>} */
  const coverError = ref(false)
  const cover = computed(() => (coverError.value ? '' : attraction.value?.assets?.cover || ''))
  /** @type {import('vue').Ref<boolean>} */
  const bgLoaded = ref(false) // 大图解码完成后淡入，避免半张图硬切

  // 唤醒风景状态机：idle → loading(视频挂载加载) → playing；可切回静照；出错回退
  /** @type {import('vue').Ref<boolean>} */
  const awakened = ref(false)
  /** @type {import('vue').Ref<boolean>} */
  const videoReady = ref(false)
  /** @type {import('vue').Ref<boolean>} */
  const videoError = ref(false)
  const awakenVideo = computed(() => attraction.value?.assets?.awakenVideo || '')

  watch(
    () => attraction.value?.id,
    () => {
      coverError.value = false
      bgLoaded.value = false
      awakened.value = false
      videoReady.value = false
      videoError.value = false
    }
  )

  function onAwaken() {
    if (!flags.awakenVideo) return
    if (awakened.value) {
      awakened.value = false
      return
    }
    if (!awakenVideo.value) {
      ElMessage.info('该景点的唤醒素材准备中')
      return
    }
    videoReady.value = false
    videoError.value = false // 上次失败过也允许重新尝试
    awakened.value = true // 挂载 <video> 开始懒加载，就绪后淡入
  }

  /** @param {{ target?: HTMLVideoElement }} e */
  function onVideoReady(e) {
    videoReady.value = true
    const v = e?.target
    if (!v) return
    // 尝试带声音播放；浏览器策略拦截时降级为静音播放，保证唤醒永不失败
    v.volume = 1
    v.play().catch(() => {
      v.muted = true
      v.play().catch(() => {})
    })
  }

  function onVideoError() {
    videoError.value = true
    awakened.value = false
    ElMessage.warning('唤醒失败，已回到静照')
  }

  return {
    store, flags, attraction, city, cityColor, tab, coverError, cover, bgLoaded,
    awakened, videoReady, videoError, awakenVideo, onAwaken, onVideoReady, onVideoError,
  }
}
