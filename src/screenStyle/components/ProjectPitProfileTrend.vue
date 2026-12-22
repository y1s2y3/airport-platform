<script setup>
import { computed, ref, watch } from 'vue'
import { init, use } from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, LegendScrollComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { getPitProfileAxes, getPitProfileSeries } from '../../utils/pitProfileChart.js'

use([LineChart, GridComponent, LegendScrollComponent, TooltipComponent, CanvasRenderer])

const props = defineProps({ batches: { type: Array, required: true } })
const chartElement = ref(null)
const selectedCounts = ref([])
const series = computed(() => getPitProfileSeries(props.batches, selectedCounts.value))
const hasData = computed(() => series.value.some(line => line.data.length))

watch(() => props.batches.map(batch => batch.seq).join(','), () => {
  const available = new Set(props.batches.map(batch => batch.seq))
  const kept = selectedCounts.value.filter(seq => available.has(seq))
  selectedCounts.value = kept.length ? kept : props.batches.slice(0, 5).map(batch => batch.seq)
}, { immediate: true })

const options = computed(() => {
  const { xAxis, yAxis } = getPitProfileAxes(series.value)
  const axisLabel = { color: '#b6d1e3', hideOverlap: true }
  const nameTextStyle = { color: '#e7f5ff' }
  const splitLine = { lineStyle: { type: 'dashed', color: '#46658075' } }
  return {
    animation: false,
    color: ['#67d6ff', '#ffbf73', '#76e6b8', '#b9a4fd', '#f798af', '#87a9ff'],
    legend: { type: 'scroll', top: 6, left: 10, right: 10, textStyle: { color: '#e7f5ff' }, selectedMode: false,
      formatter: name => `第 ${name} 次` },
    grid: { left: 59, right: 22, top: 61, bottom: 52 },
    tooltip: { trigger: 'axis', renderMode: 'richText', confine: true },
    xAxis: { ...xAxis, axisLabel, nameTextStyle, splitLine },
    yAxis: { ...yAxis, axisLabel, nameTextStyle, splitLine },
    series: series.value,
  }
})

watch(chartElement, (element, _, onCleanup) => {
  if (!element) return
  const chart = init(element)
  const stop = watch(options, value => chart.setOption(value, true), { immediate: true })
  const observer = new ResizeObserver(() => chart.resize())
  observer.observe(element)
  onCleanup(() => {
    stop()
    observer.disconnect()
    chart.dispose()
  })
}, { flush: 'post' })
</script>

<template>
  <section class="hd-map-device-trend" aria-labelledby="hd-pit-profile-title">
    <div class="hd-map-device-section-head">
      <h3 id="hd-pit-profile-title">深层水平位移剖面</h3>
      <span v-if="batches.length" class="profile-count" aria-live="polite">已选 {{ selectedCounts.length }} / {{ batches.length }} 个批次</span>
    </div>
    <details v-if="batches.length" class="profile-batches">
      <summary>选择监测批次</summary>
      <div class="profile-batch-options" role="group" aria-label="监测批次">
        <label v-for="batch in batches" :key="batch.id">
          <input v-model="selectedCounts" type="checkbox" :value="batch.seq">
          第 {{ batch.seq }} 次 · {{ batch.time.slice(11) }}
        </label>
      </div>
    </details>
    <div v-if="hasData" ref="chartElement" class="profile-chart" role="img"
      :aria-label="`深层水平位移剖面，横轴累计变化量（mm），纵轴深度（m），${series.length} 条批次曲线`" />
    <p v-else class="hd-map-device-empty">{{ batches.length ? '请选取有分层成果的监测批次' : '该测点当天暂无深层水平位移成果' }}</p>
  </section>
</template>

<style scoped>
.profile-count, .profile-batches { color: #b6d1e3; font-size: 13px; }
.profile-batches { margin-top: 8px; }
.profile-batches summary { cursor: pointer; }
.profile-batch-options { display: flex; flex-wrap: wrap; gap: 5px 15px; max-height: 106px; overflow: auto; padding: 6px 0; }
.profile-chart { width: 100%; height: 410px; }
</style>
