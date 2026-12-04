<script setup>
import { computed } from 'vue'
import DashboardMetricValue from './DashboardMetricValue.vue'
import DashboardRingGlint from './DashboardRingGlint.vue'
import { vChartTip } from '../chartTooltip.js'
import { metricDisplay } from '../projectElementsData.js'

const props = defineProps({
  label: { type: String, required: true },
  items: { type: Array, required: true },
  unit: { type: String, required: true },
  compact: Boolean,
  wide: Boolean,
  emptyText: { type: String, default: '暂无数据' },
  /** 图例右侧的补充信息（默认显示占比） */
  legendExtra: { type: Function, default: null },
})
const emit = defineEmits(['select'])
const dimensions = computed(() => {
  if (props.compact) return { width: 107, height: 70 }
  if (props.wide) return { width: 167, height: 91 }
  return { width: 152, height: 86 }
})
const total = computed(() => props.items.reduce((sum, item) => sum + item.count, 0))
const segments = computed(() => {
  let angle = 0
  return props.items.filter(item => item.count).map(item => {
    const start = angle
    angle += item.count / total.value * 360
    return { ...item, start, end: angle, shape: sectorShape(start, angle) }
  })
})
const fill = computed(() => segments.value.length
  ? 'conic-gradient(' + segments.value.map(item => `${item.color} ${item.start}deg ${item.end}deg`).join(', ') + ')'
  : '#374e61')
const percent = item => total.value ? metricDisplay(item.count * 100 / total.value, '%') : '—'
const itemTip = item => ({ title: item.label, rows: [
  { label: '数量', value: metricDisplay(item.count, props.unit), color: item.color },
  { label: '占比', value: percent(item) },
] })

function sectorShape(start, end) {
  const { width, height } = dimensions.value
  function point(angle, radius) {
    const rad = angle * Math.PI / 180
    const x = Math.sin(rad) * height / (width - 4)
    const y = -Math.cos(rad)
    const length = Math.hypot(x, y)
    return `${50 + 50 * radius * x / length}% ${50 + 50 * radius * y / length}%`
  }
  const steps = Math.max(1, Math.ceil((end - start) / 5))
  const angles = Array.from({ length: steps + 1 }, (_, i) => start + (end - start) * i / steps)
  return 'polygon(' + [...angles.map(angle => point(angle, 1)), ...angles.reverse().map(angle => point(angle, .63))].join(', ') + ')'
}
</script>

<template>
  <div class="hd-ring-row hd-distribution-ring">
    <div class="hd-ring hd-distribution-ring-face" :style="{
      '--ring-fill': fill, width: dimensions.width + 'px', height: dimensions.height + 'px',
    }">
      <DashboardRingGlint v-if="total" />
      <button class="hd-distribution-ring-center" type="button" :aria-label="'查看' + label" @click="$emit('select')">
        <strong><DashboardMetricValue :value="metricDisplay(total)" /><small v-if="wide">{{ unit }}</small></strong>
        <small>{{ label }}</small>
      </button>
      <button v-for="segment in segments" :key="segment.id" v-chart-tip="itemTip(segment)" type="button"
        class="hd-distribution-ring-sector" :style="{ '--sector-shape': segment.shape }"
        :aria-label="segment.label + ' ' + metricDisplay(segment.count, unit)"
        @click="$emit('select', segment)" />
    </div>
    <div v-if="items.length" class="hd-legend">
      <button v-for="item in items" :key="item.id" v-chart-tip="itemTip(item)" type="button"
        @click="$emit('select', item)">
        <i :style="{ '--legend-color': item.color }" aria-hidden="true"></i>
        <span>{{ item.label }}</span><b>{{ metricDisplay(item.count, unit) }}</b><em>{{ legendExtra ? legendExtra(item) : percent(item) }}</em>
      </button>
    </div>
    <span v-else class="hd-distribution-ring-empty">{{ emptyText }}</span>
  </div>
</template>
