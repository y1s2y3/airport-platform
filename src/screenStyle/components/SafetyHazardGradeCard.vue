<script setup>
import DashboardMetricValue from './DashboardMetricValue.vue'

defineProps({
  tone: { type: String, required: true },
  label: { type: String, required: true },
  total: { type: Number, required: true },
})

const assets = import.meta.glob('../assets/figma/hazard-grades/*.svg', {
  eager: true, import: 'default', query: '?url',
})
const layers = ['upper', 'lower', 'cap', 'edge']
</script>

<template>
  <button class="hd-stat hd-metric-card hd-hazard-grade" type="button">
    <span class="hd-hazard-grade-label">{{ label }}</span>
    <span class="hd-hazard-grade-value">
      <span class="hd-hazard-grade-art" aria-hidden="true">
        <img v-for="layer in layers" :key="layer" :class="'hd-hazard-grade-' + layer"
          :src="assets['../assets/figma/hazard-grades/' + tone + '-' + layer + '.svg']" alt="" draggable="false">
      </span>
      <strong><DashboardMetricValue :value="total" /><small>张</small></strong>
    </span>
  </button>
</template>
