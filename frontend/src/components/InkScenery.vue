<template>
  <!-- 纯装饰国风画卷层：远山/云雾/飞鸟/水面/孤舟/卷轴包边
       全部 pointer-events:none，绝不阻挡地图拖拽与光柱点击 -->
  <div class="ink-scenery" aria-hidden="true">
    <!-- 远景：两层水墨群山（位于透明 Canvas 之后） -->
    <InkMountains />

    <!-- 中景/近景：云雾、飞鸟、水色、孤舟、卷轴 -->
    <div class="scenery-front">
      <InkMistLayer />
      <InkBirds />
      <InkWaterBoat />
      <InkScrollFrame />
    </div>
  </div>
</template>

<script setup lang="ts">
import InkMountains from '@/components/InkMountains.vue'
import InkMistLayer from '@/components/InkMistLayer.vue'
import InkBirds from '@/components/InkBirds.vue'
import InkWaterBoat from '@/components/InkWaterBoat.vue'
import InkScrollFrame from '@/components/InkScrollFrame.vue'
</script>

<style scoped>
.ink-scenery {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}

.ink-scenery * {
  pointer-events: none;
}

.scenery-back,
.scenery-front {
  position: absolute;
  inset: 0;
}

.scenery-back { z-index: 0; }
.scenery-front { z-index: 3; }
</style>
