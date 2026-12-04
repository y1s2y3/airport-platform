<script setup>
import { computed } from 'vue'
import DashboardMetricValue from './DashboardMetricValue.vue'
import cardBorder from '../assets/figma/card-border.svg'

const props = defineProps({
  variant: { type: String, required: true },
  label: { type: String, required: true },
  value: { type: [Number, String], required: true },
  suffix: { type: String, required: true },
  pending: Boolean,
})
defineEmits(['activate'])

const assets = import.meta.glob('../assets/figma/monitor-cards/*.{svg,png}', {
  eager: true, import: 'default', query: '?url',
})

// Figma layers in paint order, positioned relative to the card's outer border.
const layers = {
  'crane': [
    ['crane-face.svg', 0, 0],
    ['crane-end-corner.svg', 125.7, 59.35],
    ['crane-bottom-edge.svg', 56.6, 62.22],
    ['../card-border.svg', 0, 0],
    ['crane-glow.svg', 0, 0],
    ['crane-icon-tile.svg', 8.24, 13.5],
    ['crane-start-corner.svg', 0, 0],
    ['crane-icon.svg', 13.48, 13.23],
  ],
  'crane-alert': [
    ['crane-alert-face.svg', 0, 0],
    ['crane-end-corner.svg', 125.7, 39.66],
    ['crane-alert-bottom-edge.svg', 56.6, 62.22],
    ['../card-border.svg', 0, 0],
    ['crane-alert-glow.svg', 0, 0],
    ['crane-alert-icon-tile.svg', 8.24, 13.5],
    ['crane-start-corner.svg', 0, 0],
    ['crane-alert-icon.svg', 16.21, 13.6],
  ],
  'monitor': [
    ['monitor-face.png', 0, 0],
    ['monitor-end-corner.svg', 125.7, 59.35],
    ['monitor-bottom-edge.svg', 56.6, 62.22],
    ['monitor-border.svg', 0, 0],
    ['monitor-glow.png', 0, 0],
    ['monitor-icon-tile.svg', 8.24, 13.5],
    ['monitor-start-corner.svg', 0, 0],
    ['monitor-icon.svg', 13.73, 13.67],
  ],
  'monitor-alert': [
    ['monitor-alert-face.png', 0, 0],
    ['monitor-end-corner.svg', 125.7, 29.35],
    ['monitor-alert-bottom-edge.svg', 56.6, 62.22],
    ['monitor-alert-border.svg', 0, 0],
    ['monitor-alert-glow.png', 0, 0],
    ['monitor-alert-icon-tile.svg', 8.24, 13.5],
    ['monitor-start-corner.svg', 0, 0],
    ['monitor-alert-icon.svg', 16.36, 13.67],
  ],
}
const artwork = computed(() => layers[props.variant].map(([name, left, top]) => ({
  src: name === '../card-border.svg' ? cardBorder : assets['../assets/figma/monitor-cards/' + name],
  style: { left: left + 'px', top: top + 'px' },
})))
</script>

<template>
  <button type="button" class="hd-monitor-metric" :class="['is-' + variant, { 'is-pending': pending }]"
    @click="$emit('activate')">
    <img v-for="layer in artwork" :key="layer.src" class="hd-monitor-metric-art" :src="layer.src"
      :style="layer.style" alt="" aria-hidden="true" draggable="false">
    <span class="hd-monitor-metric-copy">
      <span class="hd-monitor-metric-label">{{ label }}</span>
      <span class="hd-monitor-metric-value"><strong><DashboardMetricValue :value="value" /></strong><small>{{ suffix }}</small></span>
    </span>
  </button>
</template>
