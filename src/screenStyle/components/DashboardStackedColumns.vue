<script setup>
import { computed, ref } from 'vue'
import { vChartTip } from '../chartTooltip.js'

const props = defineProps({
  rows: { type: Array, required: true },
  legend: { type: Array, required: true },
  label: { type: String, required: true },
  legendLabel: { type: String, required: true },
  axisLabel: { type: String, required: true },
  totalLabel: { type: String, required: true },
  unit: { type: String, required: true },
  emptyText: { type: String, required: true },
  columns: { type: Number, default: 4 },
})
const emit = defineEmits(['select'])
const viewport = ref(null)
const chartRows = computed(() => props.rows.map(row => ({ ...row, segments: row.segments.filter(segment => segment.value > 0) })))
const step = computed(() => Math.max(1, Math.ceil(Math.max(0, ...props.rows.map(row => row.total)) / 3)))
const axisMax = computed(() => 3 * step.value)
const ticks = computed(() => [axisMax.value, step.value * 2, step.value, 0])

function tooltip(row) {
  return {
    title: row.label,
    rows: [
      { label: props.totalLabel, value: row.total + ' ' + props.unit },
      ...row.segments.map(segment => ({ label: segment.label, value: segment.value + ' ' + props.unit, color: segment.color })),
      ...(row.extraTooltipRows || []),
    ],
  }
}

function scroll() {
  const list = viewport.value
  if (!list || list.matches(':hover, :focus-within') || list.children.length < 2) return
  const step = list.children[1].offsetLeft - list.children[0].offsetLeft
  const last = list.scrollWidth - list.clientWidth
  if (step <= 0 || last <= 0) return
  if (list.scrollLeft >= last - 1) {
    list.scrollLeft = 0
    return
  }
  const next = (Math.round(list.scrollLeft / step) + 1) * step
  list.scrollTo({ left: Math.min(next, last), behavior: 'smooth' })
}
defineExpose({ scroll })
</script>

<template>
  <div v-if="legend.length" class="hd-column-chart-legend" role="group" :aria-label="legendLabel">
    <button v-for="item in legend" :key="item.id" type="button" :aria-label="item.id" @click="emit('select', null, item)">
      <i :style="{ background: item.color }" aria-hidden="true"></i>{{ item.label }}
    </button>
  </div>
  <div v-if="rows.length" class="hd-column-chart" role="group" :aria-label="label">
    <span class="hd-column-chart-unit" aria-hidden="true">{{ axisLabel }}</span>
    <div class="hd-column-chart-axis" aria-hidden="true">
      <span v-for="tick in ticks" :key="tick">{{ tick }}</span>
    </div>
    <div ref="viewport" class="hd-column-chart-viewport" role="region" tabindex="0" :aria-label="label + '滚动列表'"
      :style="{ '--hd-column-chart-cols': Math.min(props.columns, rows.length) }">
      <div v-for="row in chartRows" :key="row.id" class="hd-hazard-column" v-chart-tip="tooltip(row)">
        <div class="hd-hazard-plot">
          <div class="hd-hazard-stack" :style="{ height: row.total / axisMax * 100 + '%', '--hd-cap-color': row.segments.at(-1)?.color }">
            <button class="hd-hazard-stack-total hd-column-chart-total" type="button"
              :aria-label="row.label + ' ' + totalLabel + ' ' + row.total + ' ' + unit"
              @click="emit('select', row)">{{ row.total }}</button>
            <button v-for="segment in row.segments" :key="segment.id" class="hd-hazard-segment" type="button"
              :aria-label="row.label + ' ' + segment.label + ' ' + segment.value + ' ' + unit"
              :style="{ '--hd-series': segment.color, flexGrow: segment.value }" @click="emit('select', row, segment)"></button>
          </div>
        </div>
        <button class="hd-hazard-column-label" type="button" :title="row.label" @click="emit('select', row)">{{ row.label }}</button>
      </div>
    </div>
  </div>
  <div v-else class="hd-chart-empty">{{ emptyText }}</div>
</template>
