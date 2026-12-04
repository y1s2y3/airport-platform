<script setup>
import DashboardMetricValue from './DashboardMetricValue.vue'
import cameraPedestal from '../assets/figma/video-camera-pedestal.svg'
import cameraGlow from '../assets/figma/video-camera-glow.svg'
import cameraIcon from '../assets/figma/video-camera-icon.svg'
import dividerLeft from '../assets/figma/video-divider-left.svg'
import dividerRight from '../assets/figma/video-divider-right.svg'

defineProps({
  metrics: { type: Array, required: true },
})
defineEmits(['activate'])

const dividers = [dividerLeft, dividerRight]
</script>

<template>
  <div class="hd-project-video-strip" role="group" aria-label="视频监控指标">
    <div class="hd-project-video-art" aria-hidden="true">
      <img :src="cameraPedestal" alt="">
      <img :src="cameraGlow" class="hd-project-video-glow" alt="">
      <img :src="cameraIcon" class="hd-project-video-camera" alt="">
    </div>
    <template v-for="(metric, index) in metrics" :key="metric.id">
      <img v-if="index > 0" :src="dividers[index - 1]" class="hd-project-video-divider" alt="">
      <button class="hd-project-video-metric" :class="{ 'is-amber': metric.id === 'aiWeek' }"
        type="button" :title="metric.title" @click="$emit('activate', metric.id)">
        <span class="hd-project-video-label">{{ metric.label }}</span>
        <span class="hd-project-video-value">
          <strong><DashboardMetricValue :value="metric.value == null ? '—' : metric.value.toLocaleString('zh-CN')" /></strong>
          <small v-if="metric.value != null">{{ metric.unit }}</small>
        </span>
      </button>
    </template>
  </div>
</template>
