<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { init, use } from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

use([LineChart, GridComponent, TooltipComponent, CanvasRenderer])

const props = defineProps({
  rows: { type: Array, required: true },
  columns: { type: Array, required: true },
  timeKey: { type: String, required: true },
  today: { type: String, required: true },
  cumulative: Boolean,
})
const chartElement = ref(null)
const selectedKey = ref('')
const pilePoint = ref('')
const pilePoints = computed(() => [...new Set(props.rows.map(row => row.pilePoint).filter(Boolean))])
const selectedPilePoint = computed(() => pilePoints.value.includes(pilePoint.value) ? pilePoint.value : pilePoints.value[0])
const rowsAtPoint = computed(() => selectedPilePoint.value ? props.rows.filter(row => row.pilePoint === selectedPilePoint.value) : props.rows)
const HOUR = 3_600_000
const DAY = 24 * HOUR
const midnight = computed(() => Date.parse(props.today + 'T00:00:00+08:00'))
const title = computed(() => props.cumulative ? '当日累计变化量趋势' : '当日监测趋势')
function clockText(elapsed, withSeconds = false) {
  const seconds = Math.floor(elapsed / 1000)
  const parts = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60]
  if (withSeconds) parts.push(seconds % 60)
  return parts.map(value => String(value).padStart(2, '0')).join(':')
}
function seriesFor(column) {
  return rowsAtPoint.value.flatMap(row => {
    const text = String(row[column.key] ?? '').trim()
    const value = Number(column.key === 'progress' ? text.replace(/%$/, '') : text)
    const time = Date.parse(String(row[props.timeKey]).replace(' ', 'T') + '+08:00') - midnight.value
    if (!text || !Number.isFinite(value) || !Number.isFinite(time) || time < 0 || time >= DAY) return []
    return [[time, value]]
  }).sort((a, b) => a[0] - b[0])
}
const metrics = computed(() => props.columns.map(column => ({
  ...column, label: column.key === 'progress' ? column.label + '（%）' : column.label, data: seriesFor(column),
})).filter(column => column.data.length))
const metric = computed(() => metrics.value.find(column => column.key === selectedKey.value) || metrics.value[0])
const chartOption = computed(() => ({
  animation: false,
  color: ['#67d6ff'],
  grid: { top: 12, bottom: 8, left: 16, right: 20, containLabel: true },
  tooltip: {
    trigger: 'axis', renderMode: 'richText', confine: true,
    formatter: items => {
      const point = items[0]?.value
      return point ? clockText(point[0], true) + '\n' + metric.value?.label + '  ' + point[1] : ''
    },
  },
  xAxis: { type: 'value', min: 0, max: DAY, interval: 4 * HOUR,
    axisLabel: { color: '#b6d1e3', formatter: value => clockText(value), hideOverlap: true }, splitLine: { show: false } },
  yAxis: { type: 'value', scale: true, axisLabel: { color: '#b6d1e3' }, splitLine: { lineStyle: { color: '#46658075' } } },
  series: [{ type: 'line', data: metric.value?.data || [], showSymbol: true, symbolSize: 6, areaStyle: { opacity: 0.13 } }],
}))
let chart
let resizeObserver

function disposeChart() {
  resizeObserver?.disconnect()
  chart?.dispose()
  resizeObserver = null
  chart = null
}
watch([chartElement, chartOption], ([element, option], [oldElement]) => {
  if (element !== oldElement) {
    disposeChart()
    if (element) {
      chart = init(element, null, { renderer: 'canvas' })
      resizeObserver = new ResizeObserver(() => chart?.resize())
      resizeObserver.observe(element)
    }
  }
  chart?.setOption(option, true)
}, { flush: 'post' })
onBeforeUnmount(disposeChart)
</script>

<template>
  <section class="hd-map-device-trend" aria-labelledby="hd-map-device-trend-title">
    <div class="hd-map-device-section-head">
      <h3 id="hd-map-device-trend-title">{{ title }}</h3>
      <div v-if="pilePoints.length || metrics.length > 1" class="hd-map-device-filters" role="group" aria-label="趋势筛选">
        <select v-if="pilePoints.length" :value="selectedPilePoint" class="hd-button" aria-label="桩点位置" @change="pilePoint = $event.target.value">
          <option v-for="point in pilePoints" :key="point" :value="point">{{ point }}</option>
        </select>
        <label v-if="metrics.length > 1">监测指标
          <select class="hd-button" :value="metric.key" aria-label="监测指标" @change="selectedKey = $event.target.value">
            <option v-for="item in metrics" :key="item.key" :value="item.key">{{ item.label }}</option>
          </select>
        </label>
      </div>
    </div>
    <div v-if="metric" ref="chartElement" class="hd-map-device-trend-chart" role="img" :aria-label="metric.label + '趋势图 · 当日 00:00 至 24:00'" />
    <p v-else class="hd-map-device-empty">当天暂无可绘制的监测数据</p>
  </section>
</template>
