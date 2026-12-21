<script setup lang="ts">
import { useSkeleton } from "../composables/useSkeleton";

const { ping, lastResult } = useSkeleton();
</script>

<template>
  <div data-testid="skeleton-view">骨架视图就绪</div>
  <button type="button" data-testid="skeleton-ping" @click="ping">Ping</button>
  <div data-testid="skeleton-result">{{ lastResult }}</div>
</template>