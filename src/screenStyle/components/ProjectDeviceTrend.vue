<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { init, use } from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { TIME_ZONE } from '../dashboardData.js'

use([LineChart, GridComponent, TooltipComponent, CanvasRenderer])

const props = defineProps({
  rows: { type: Array, required: true },
  columns: { type: Array, required: true },
  timeKey: { type: String, required: true },
})
const chartElement = ref(null)
const selectedKey = ref('')
const timeFormatter = new Intl.DateTimeFormat('zh-CN', { timeZone: TIME_ZONE, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' })
const timestamp = row => Date.parse(String(row[props.timeKey]).replace(' ', 'T') + '+08:00')
const seriesFor = column => props.rows.flatMap(row => {
  const value = row[column.key]
  const time = timestamp(row)
  if (value == null || value === '' || !Number.isFinite(Number(value)) || !Number.isFinite(time)) return []
  return [[time, Number(value)]]
}).sort((a, b) => a[0] - b[0])
const metrics = computed(() => props.columns.map(column => ({ ...column, data: seriesFor(column) })).filter(column => column.data.length))
const metric = computed(() => metrics.value.find(column => column.key === selectedKey.value) || metrics.value[0])
const chartOption = computed(() => ({
  animation: false,
  color: ['#67d6ff'],
  grid: { top: 12, bottom: 8, left: 16, right: 20, containLabel: true },
  tooltip: {
    trigger: 'axis', renderMode: 'richText', confine: true,
    formatter: items => {
      const point = items[0]?.value
      return point ? timeFormatter.format(point[0]) + '\n' + metric.value?.label + '  ' + point[1] : ''
    },
  },
  xAxis: { type: 'time', axisLabel: { color: '#b6d1e3', formatter: value => timeFormatter.format(value) } },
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
      <h3 id="hd-map-device-trend-title">当日监测趋势</h3>
      <label v-if="metric">监测指标
        <select class="hd-button" :value="metric.key" aria-label="监测指标" @change="selectedKey = $event.target.value">
          <option v-for="item in metrics" :key="item.key" :value="item.key">{{ item.label }}</option>
        </select>
      </label>
    </div>
    <div v-if="metric" ref="chartElement" class="hd-map-device-trend-chart" role="img" :aria-label="metric.label + '趋势图'" />
    <p v-else class="hd-map-device-empty">当前时段暂无可绘制的监测数据</p>
  </section>
</template>
