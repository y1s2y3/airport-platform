<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { DataAnalysis, DataLine, Refresh } from '@element-plus/icons-vue'
import * as echarts from 'echarts'
import { useCurrentProject } from '../../composables/useCurrentProject'
import { getPitContext } from '../../mock/majorHazard'
import {
  examplePitRecords, getPitIndicator, listPitAlerts, listPitRecords,
  pitIndicators, pitMeasures, pitSources, pitStatus,
} from '../../mock/deepFoundationPit'

const router = useRouter()
const { laborProjectId: scopeProjectId, projectLabel: scopeProjectLabel } = useCurrentProject()
const filters = ref({ regionName: '', code: 'surface', pointCodes: [], deviceName: '', deviceSN: '', dates: [] })
const page = ref(1)
const pageSize = ref(15)
const revision = ref(0)
const viewMode = ref('table')
const chartMeasure = ref('cumulative')
const chartDepth = ref('extreme')
const chartPointId = ref('')
const tablePoints = ref([])
const chartPoints = ref([])
const chartCounts = ref([])
const chartElement = ref(null)
const detailKey = ref('')
const detailVisible = ref(false)
const detailRange = ref([])
const detailPage = ref(1)
const detailPageSize = ref(10)
const measureColumns = [['cumulative', '累计变化量'], ['delta', '本次变化量'], ['rate', '变化速率']]

watch(scopeProjectId, () => {
  reset()
  detailVisible.value = false
})
watch([filters, pageSize], () => { page.value = 1 }, { deep: true })
watch(viewMode, (mode) => {
  page.value = 1
  if (mode === 'chart') {
    tablePoints.value = filters.value.pointCodes
    filters.value.pointCodes = chartPoints.value.length ? chartPoints.value : tablePoints.value
    selectDefaultPoints()
  } else {
    chartPoints.value = filters.value.pointCodes
    filters.value.pointCodes = tablePoints.value
  }
})

function selectDefaultPoints() {
  if (viewMode.value === 'chart' && !isInclinometer.value && !filters.value.pointCodes.length) {
    filters.value.pointCodes = chartCandidates.value.slice(0, 5).map((row) => row.point.id)
  }
}

function reset(code = 'surface') {
  filters.value = { regionName: '', code, pointCodes: [], deviceName: '', deviceSN: '', dates: [] }
  tablePoints.value = []
  chartPoints.value = []
  chartPointId.value = ''
  chartCounts.value = []
  revision.value++
  if (viewMode.value === 'chart' && isInclinometer.value) syncInclinometerChart()
  selectDefaultPoints()
}

function resetViewFilters() {
  reset(activeIndicatorCode.value)
}

const activeDates = computed({
  get: () => filters.value.dates,
  set: (dates) => { filters.value.dates = dates },
})

const context = computed(() => {
  void revision.value
  return getPitContext(scopeProjectId.value)
})
const points = computed(() => new Map(context.value.points.map((point) => [point.id, point])))
const records = computed(() => {
  void revision.value
  const collected = listPitRecords(scopeProjectId.value)
  const actual = new Set(collected.map((record) => rowKey(record.pointId, record.code)))
  const examples = examplePitRecords(context.value.points)
    .filter((record) => !actual.has(rowKey(record.pointId, record.code)))
  return [...collected, ...examples]
    .sort((a, b) => b.time.localeCompare(a.time))
})
const alerts = computed(() => new Map(listPitAlerts(scopeProjectId.value).map((item) => [item.recordId, item])))

function rowKey(pointId, code) {
  return `${pointId}/${code}`
}

const recordCounts = computed(() => {
  const counts = new Map()
  for (const record of records.value) {
    const key = rowKey(record.pointId, record.code)
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  return counts
})

const initialValueMap = computed(() => {
  const map = new Map()
  const sorted = [...records.value].sort((a, b) => a.time.localeCompare(b.time))
  for (const record of sorted) {
    const key = rowKey(record.pointId, record.code)
    if (map.has(key)) continue
    const samples = record.samples || []
    if (!samples.length) {
      map.set(key, { value: record.example ? 0 : null, depth: null })
      continue
    }
    const depth = record.summary?.cumulative?.depth
    const sample = depth != null ? samples.find((item) => item.depth === depth) : samples[0]
    map.set(key, {
      value: sample?.baseline != null ? sample.baseline : (record.example ? 0 : null),
      depth: sample?.depth ?? null,
    })
  }
  return map
})

const recordsInRange = computed(() => {
  const [from, to] = activeDates.value || []
  if (!from || !to) return records.value
  return records.value.filter((record) => {
    const day = record.time.slice(0, 10)
    return day >= from && day <= to
  })
})

const ledger = computed(() => {
  const latest = new Map()
  const [from] = activeDates.value || []
  for (const record of recordsInRange.value) {
    const key = rowKey(record.pointId, record.code)
    if (!latest.has(key)) latest.set(key, record)
  }
  const rows = new Map()
  for (const point of context.value.points) {
    if (point.inactive || from) continue
    for (const { code, source } of point.monitoringItems || []) {
      const key = rowKey(point.id, code)
      rows.set(key, { key, point, code, source, batch: null, status: pitStatus.unknown })
    }
  }
  for (const [key, batch] of latest) {
    const point = points.value.get(batch.pointId)
    if (!point) continue
    const snapshot = {
      ...point,
      deviceName: batch.deviceName ?? point.deviceName,
      deviceSN: batch.deviceSN ?? point.deviceSN,
    }
    rows.set(key, { key, point: snapshot, code: batch.code, source: batch.source, batch, status: batch.status })
  }
  const { regionName, pointCodes, deviceName, deviceSN } = filters.value
  const regionSearch = regionName.trim().toLowerCase()
  const pointSet = new Set(pointCodes)
  const deviceSearch = deviceName.trim().toLowerCase()
  const snSearch = deviceSN.trim().toLowerCase()
  return [...rows.values()]
    .filter((row) =>
      (!regionSearch || (row.point.regionName || '').toLowerCase().includes(regionSearch)) &&
      (!pointSet.size || pointSet.has(row.point.id)) &&
      (!deviceSearch || (row.point.deviceName || '').toLowerCase().includes(deviceSearch)) &&
      (!snSearch || (row.point.deviceSN || '').toLowerCase().includes(snSearch)))
    .sort((a, b) => Number(Boolean(a.point.example)) - Number(Boolean(b.point.example)) ||
      (b.batch?.time || '').localeCompare(a.batch?.time || '') || a.point.name.localeCompare(b.point.name))
})

const matchingRows = computed(() => ledger.value)
const activeIndicatorCode = computed({
  get: () => filters.value.code,
  set: (code) => {
    filters.value.code = code
    page.value = 1
  },
})
const activeIndicator = computed(() => getPitIndicator(activeIndicatorCode.value) || null)
const activeUnit = computed(() => activeIndicator.value?.unit || '')
const isInclinometer = computed(() => activeIndicatorCode.value === 'inclinometer')
const pointOptions = computed(() => context.value.points
  .filter((point) => !point.inactive && point.monitoringItems?.some((item) => item.code === activeIndicatorCode.value))
  .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN', { numeric: true })))
watch(pointOptions, (options) => {
  const valid = new Set(options.map((point) => point.id))
  for (const selection of [tablePoints, chartPoints]) {
    selection.value = selection.value.filter((id) => valid.has(id))
  }
  filters.value.pointCodes = filters.value.pointCodes.filter((id) => valid.has(id))
  selectDefaultPoints()
})
const tableHeaders = computed(() => {
  const unit = activeUnit.value
  if (isInclinometer.value) {
    return {
      cumulative: `最大累计变化量（${unit}）`,
      delta: `最大变化量（${unit}）`,
      rate: `最大变化率（${unit}/d）`,
    }
  }
  return {
    initial: `初始值（${unit}）`,
    cumulative: `累计变化量（${unit}）`,
    delta: `本次变化量（${unit}）`,
    rate: `变化速率（${unit}/d）`,
  }
})
const monitorTree = computed(() => {
  const allPoints = context.value.points.filter((point) => !point.inactive)
  const countFor = (code) => allPoints.filter((point) => point.monitoringItems?.some((item) => item.code === code)).length
  return [{
    code: 'root',
    label: '监测项',
    count: allPoints.length,
    children: pitIndicators.map((item) => ({
      code: item.code,
      label: item.label,
      count: countFor(item.code),
    })),
  }]
})

function selectMonitorItem(node) {
  if (!node?.code || !pitIndicators.some((item) => item.code === node.code)) return
  activeIndicatorCode.value = node.code
  page.value = 1
}

const pitItemColors = {
  surface: '#22c55e', water: '#38bdf8', column: '#a855f7', inclinometer: '#e879f9',
  brace: '#f59e0b', topSettlement: '#22c55e', topHorizontal: '#ef4444',
}

function pitItemColor(code) {
  return pitItemColors[code] || '#94a3b8'
}
const filtered = computed(() => matchingRows.value.filter((row) => !activeIndicatorCode.value || row.code === activeIndicatorCode.value))
const summaryCards = computed(() => {
  const rows = filtered.value.filter((row) => row.batch?.summary)
  const makeCard = (key, label, unit) => {
    let best = null
    for (const row of rows) {
      const value = row.batch.summary?.[key]?.value
      if (!Number.isFinite(value)) continue
      if (!best || Math.abs(value) > best.abs) {
        best = { value, abs: Math.abs(value), point: row.point.name }
      }
    }
    return {
      label, unit,
      value: best ? Number(best.value).toFixed(2) : '—',
      point: best?.point || '暂无数据',
    }
  }
  return [
    makeCard('cumulative', '最大累计变化量', activeUnit.value),
    makeCard('delta', '最大本次变化量', activeUnit.value),
    makeCard('rate', '最大变化速率', `${activeUnit.value}/d`),
  ]
})
const paged = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
const detailRow = computed(() => ledger.value.find((row) => row.key === detailKey.value))
const detailHistory = computed(() => {
  const [from, to] = detailRange.value || []
  return records.value
    .filter((row) => rowKey(row.pointId, row.code) === detailKey.value)
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((row, index) => ({ ...row, seq: index + 1 }))
    .filter((row) => {
      const day = row.time.slice(0, 10)
      return (!from || day >= from) && (!to || day <= to)
    })
    .reverse()
})
const detailPagedHistory = computed(() =>
  detailHistory.value.slice((detailPage.value - 1) * detailPageSize.value, detailPage.value * detailPageSize.value))
const isDetailProfile = computed(() => detailRow.value?.code === 'inclinometer')
const detailUnit = computed(() => getPitIndicator(detailRow.value?.code)?.unit || '')
watch([detailRange, detailPageSize], () => { detailPage.value = 1 })

const chartCandidates = computed(() => filtered.value.filter((row) => row.batch))
const chartIndicator = computed(() => getPitIndicator(activeIndicatorCode.value))
const selectedChartRows = computed(() => {
  const ids = new Set(filters.value.pointCodes)
  return chartCandidates.value.filter((row) => ids.has(row.point.id))
})
watch(activeIndicatorCode, () => { chartDepth.value = 'extreme' })

const chartPointHistory = computed(() => {
  const point = points.value.get(chartPointId.value)
  if (!point) return []
  return records.value
    .filter((row) => row.pointId === point.id && row.code === 'inclinometer')
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((row, index) => ({ ...row, seq: index + 1 }))
    .reverse()
})
const profileSeries = computed(() => {
  const selected = new Set(chartCounts.value)
  return chartPointHistory.value
    .filter((record) => selected.has(record.seq))
    .map((record) => ({
      name: String(record.seq),
      type: 'line',
      data: (record.samples || [])
        .filter((sample) => Number.isFinite(sample.depth) && Number.isFinite(sample.cumulative))
        .sort((a, b) => a.depth - b.depth)
        .map((sample) => [sample.cumulative, sample.depth]),
      symbol: 'circle',
      symbolSize: 3.5,
      connectNulls: false,
      lineStyle: { width: 1.6 },
    }))
})
const profileDepthMax = computed(() => {
  const depths = profileSeries.value.flatMap((series) => series.data.map(([, depth]) => depth))
  return Math.max(10, ...depths)
})

function syncInclinometerChart() {
  const options = pointOptions.value.map((point) => point.id)
  if (!chartPointId.value || !options.includes(chartPointId.value)) {
    chartPointId.value = options[0] || ''
  }
  const history = chartPointHistory.value
  const valid = new Set(history.map((record) => record.seq))
  const kept = chartCounts.value.filter((seq) => valid.has(seq))
  chartCounts.value = kept.length ? kept : history.slice(0, 5).map((record) => record.seq)
}

watch([viewMode, activeIndicatorCode], () => {
  if (viewMode.value === 'chart' && isInclinometer.value) syncInclinometerChart()
})
watch(chartPointId, () => {
  if (!isInclinometer.value) return
  chartCounts.value = chartPointHistory.value.slice(0, 5).map((record) => record.seq)
})
watch(chartPointHistory, (history) => {
  if (!isInclinometer.value) return
  const valid = new Set(history.map((record) => record.seq))
  const kept = chartCounts.value.filter((seq) => valid.has(seq))
  chartCounts.value = kept.length ? kept : history.slice(0, 5).map((record) => record.seq)
})

const chartRecords = computed(() => {
  const histories = new Map(selectedChartRows.value.map((row) => [row.key, []]))
  for (const record of recordsInRange.value) {
    histories.get(rowKey(record.pointId, record.code))?.push(record)
  }
  return histories
})
const chartDepths = computed(() => {
  if (!chartIndicator.value?.profile) return []
  const depths = new Set()
  for (const history of chartRecords.value.values()) {
    for (const record of history) {
      for (const sample of record.samples) if (Number.isFinite(sample.depth)) depths.add(sample.depth)
    }
  }
  return [...depths].sort((a, b) => a - b)
})
const selectedChartDepth = computed({
  get: () => chartDepths.value.includes(chartDepth.value) ? chartDepth.value : 'extreme',
  set: (depth) => { chartDepth.value = depth },
})
const chartLabel = computed(() => measureColumns.find(([key]) => key === chartMeasure.value)?.[1])
const chartUnit = computed(() => {
  const unit = chartIndicator.value?.unit || ''
  return unit && chartMeasure.value === 'rate' ? `${unit}/d` : unit
})
const chartSeries = computed(() => {
  const key = chartMeasure.value
  const depth = selectedChartDepth.value
  const nameCounts = new Map()
  for (const { point } of selectedChartRows.value) nameCounts.set(point.name, (nameCounts.get(point.name) || 0) + 1)
  return selectedChartRows.value.flatMap((row) => {
    const data = chartRecords.value.get(row.key).map((record) => {
      // 采集时间无时区，图中沿用台账显示的时刻和实际时间间隔。
      const time = Date.parse(record.time.replace(' ', 'T') + 'Z')
      const value = depth === 'extreme' ? record.summary?.[key]?.value : record.samples.find((sample) => sample.depth === depth)?.[key]
      return [time, Number.isFinite(value) ? value : null]
    }).filter(([time]) => Number.isFinite(time)).reverse()
    if (!data.some(([, value]) => value != null)) return []
    const { name, regionName } = row.point
    const label = nameCounts.get(name) > 1 ? `${name} · ${regionName}` : name
    return [{
      id: row.key, name: label, type: 'line', data,
      symbol: 'emptyCircle', symbolSize: 5, showSymbol: data.length <= 250, connectNulls: false,
      lineStyle: { width: 1.6 },
    }]
  })
})
const chartDescription = computed(() => `${chartIndicator.value?.label || '监测'} · ${chartLabel.value}趋势 · ${chartSeries.value.length} 条曲线`)

watch(chartElement, (element, _, onCleanup) => {
  if (!element) return
  const chart = echarts.init(element)
  const stop = watch([chartSeries, chartUnit, profileSeries, profileDepthMax, viewMode, isInclinometer],
    ([series, unit, profiles, maxDepth]) => {
      if (viewMode.value === 'chart' && isInclinometer.value) {
        chart.setOption({
          animation: false,
          color: ['#8f0045', '#166bb2', '#079c84', '#8544c2', '#bc7315', '#d54156', '#477932', '#525fbc'],
          legend: { type: 'scroll', top: 8, left: 14, right: 12, itemGap: 15 },
          grid: { left: 67, right: 24, top: 48, bottom: 52 },
          tooltip: { trigger: 'axis', renderMode: 'richText', confine: true },
          xAxis: {
            type: 'value', name: '累计变化量（mm）', nameLocation: 'middle', nameGap: 30, scale: true,
            splitLine: { lineStyle: { type: 'dashed' } },
          },
          yAxis: {
            type: 'value', name: '深度（m）', inverse: true, min: 0, max: maxDepth || 10, interval: 0.5,
            splitLine: { lineStyle: { type: 'dashed' } },
          },
          series: profiles,
        }, true)
        return
      }
      chart.setOption({
        useUTC: true,
        animation: false,
        color: ['#8f0045', '#166bb2', '#079c84', '#8544c2', '#bc7315', '#d54156', '#477932', '#525fbc'],
        legend: { type: 'scroll', top: 8, left: 14, right: 12, itemGap: 15 },
        grid: { left: 67, right: 24, top: 65, bottom: 72 },
        tooltip: { trigger: 'axis', renderMode: 'richText', confine: true, valueFormatter: (value) => value == null || value === '-' ? '—' : `${value} ${unit}` },
        xAxis: {
          type: 'time',
          axisLabel: {
            hideOverlap: true,
            formatter: (value) => {
              const stamp = new Date(value).toISOString()
              return stamp.slice(11, 16) === '00:00' ? stamp.slice(5, 10) : stamp.slice(5, 16).replace('T', ' ')
            },
          },
        },
        yAxis: { type: 'value', name: `单位 ${unit}`, scale: true, splitLine: { lineStyle: { type: 'dashed' } } },
        dataZoom: [
          { type: 'inside', xAxisIndex: 0, filterMode: 'none' },
          { type: 'slider', xAxisIndex: 0, filterMode: 'none', left: 67, right: 24, bottom: 15, height: 29, showDetail: false },
        ],
        series,
      }, true)
    }, { immediate: true })
  const resize = new ResizeObserver(() => chart.resize())
  resize.observe(element)
  onCleanup(() => {
    stop()
    resize.disconnect()
    chart.dispose()
  })
}, { flush: 'post' })

function openDetail(row) {
  detailKey.value = row.key
  detailRange.value = []
  detailPage.value = 1
  detailVisible.value = true
}

function resetDetailFilters() {
  detailRange.value = []
  detailPage.value = 1
}

function formatTableValue(record, key) {
  const result = record?.summary?.[key]
  if (result?.value == null) return '—'
  return `${result.value}${result.depth == null ? '' : `（${result.depth} m）`}`
}

function formatProfileValue(record, key) {
  const value = record?.summary?.[key]?.value
  if (value == null) return '—'
  const numeric = Number(value)
  return Number.isFinite(numeric) ? numeric.toFixed(2) : String(value)
}

function formatInitialValue(row) {
  const initial = initialValueMap.value.get(row.key)
  if (initial?.value == null) return '—'
  return `${initial.value}${initial.depth == null ? '' : `（${initial.depth} m）`}`
}

function openAlert(alert) {
  router.push({ name: 'AlertRecordMajor', query: { pitAlert: alert.id, pitProject: scopeProjectId.value } })
}
</script>

<template>
  <div class="pit-page page-card">
    <div class="page-breadcrumb">危大工程监测 / 深基坑监测台账</div>
    <div class="page-heading">
      <div>
        <h1 class="page-title">深基坑监测台账</h1>
        <div class="project-label">{{ scopeProjectLabel }}</div>
      </div>
      <div class="toolbar">
        <el-radio-group v-model="viewMode" size="small" aria-label="台账视图">
          <el-radio-button value="table"><el-icon><DataAnalysis /></el-icon> 表格视图</el-radio-button>
          <el-radio-button value="chart"><el-icon><DataLine /></el-icon> 图表视图</el-radio-button>
        </el-radio-group>
      </div>
    </div>

    <div class="pit-body">
      <aside class="pit-tree-panel">
        <div class="pit-tree-title">监测项</div>
        <el-tree
          :data="monitorTree"
          node-key="code"
          default-expand-all
          highlight-current
          :current-node-key="activeIndicatorCode"
          :expand-on-click-node="false"
          class="pit-tree"
          aria-label="监测项台账树"
          @node-click="selectMonitorItem"
        >
          <template #default="{ data }">
            <span class="pit-tree-item">
              <span v-if="data.code !== 'root'" class="pit-tree-dot" :style="{ background: pitItemColor(data.code) }"></span>
              <span class="pit-tree-label">{{ data.label }}</span>
              <span v-if="data.count" class="pit-tree-count">{{ data.count }}</span>
            </span>
          </template>
        </el-tree>
      </aside>

      <div class="pit-content">
    <div class="toolbar filters">
      <template v-if="viewMode === 'table' || !isInclinometer">
        <el-input v-model="filters.regionName" clearable placeholder="监测区域" aria-label="监测区域" style="width: 170px" />
        <el-input v-model="filters.deviceName" clearable placeholder="设备名称" aria-label="设备名称" style="width: 150px" />
        <el-input v-model="filters.deviceSN" clearable placeholder="设备SN" aria-label="设备SN" style="width: 140px" />
      </template>
      <el-select v-if="viewMode === 'chart' && isInclinometer" v-model="chartPointId" filterable
        placeholder="测点编号" aria-label="测点编号" style="width: 150px" no-data-text="暂无测点">
        <el-option v-for="point in pointOptions" :key="point.id" :label="point.name" :value="point.id" />
      </el-select>
      <el-select v-else v-model="filters.pointCodes" multiple filterable collapse-tags collapse-tags-tooltip clearable
        placeholder="测点编号" aria-label="测点编号" style="width: 190px" no-data-text="暂无测点">
        <el-option v-for="point in pointOptions" :key="point.id" :label="point.name" :value="point.id" />
      </el-select>
      <el-select v-if="viewMode === 'chart' && isInclinometer" v-model="chartCounts" multiple filterable
        collapse-tags collapse-tags-tooltip placeholder="监测次数" aria-label="监测次数" style="width: 220px" no-data-text="暂无监测次数">
        <el-option v-for="record in chartPointHistory" :key="record.seq" :label="record.seq" :value="record.seq" />
      </el-select>
      <el-date-picker v-if="!(viewMode === 'chart' && isInclinometer)" v-model="activeDates" type="daterange" value-format="YYYY-MM-DD" range-separator="至"
        start-placeholder="开始日期" end-placeholder="结束日期" style="width: 240px" />
      <el-button :icon="Refresh" @click="resetViewFilters">重置</el-button>
    </div>
    <div v-if="viewMode === 'table'" class="monitor-cards">
      <div v-for="card in summaryCards" :key="card.label" class="monitor-card">
        <div class="monitor-card-label">{{ card.label }}</div>
        <div class="monitor-card-value"><span class="monitor-card-point">{{ card.point }}：</span>{{ card.value }}<span class="monitor-card-unit">{{ card.unit }}</span></div>
      </div>
    </div>
    <el-table v-if="viewMode === 'table' && isInclinometer" :data="paged" row-key="key" border stripe class="ap-table" max-height="420" empty-text="暂无匹配的监测成果">

      <el-table-column label="监测区域" min-width="140" show-overflow-tooltip>
        <template #default="{ row }">{{ row.point.regionName === '未分配区域' ? '--' : row.point.regionName || '--' }}</template>
      </el-table-column>
      <el-table-column label="测点编号" min-width="100">
        <template #default="{ row }">
          <el-button link type="primary" @click="openDetail(row)">{{ row.point.name }}</el-button>
          <span v-if="row.point.inactive" class="muted">（停用）</span>
        </template>
      </el-table-column>
      <el-table-column label="设备名称" min-width="132" show-overflow-tooltip>
        <template #default="{ row }">{{ row.point.deviceName || '—' }}</template>
      </el-table-column>
      <el-table-column label="设备SN" min-width="108" show-overflow-tooltip>
        <template #default="{ row }">{{ row.point.deviceSN || '—' }}</template>
      </el-table-column>
      <el-table-column :label="tableHeaders.cumulative" min-width="160" align="right">
        <template #default="{ row }">{{ formatProfileValue(row.batch, 'cumulative') }}</template>
      </el-table-column>
      <el-table-column :label="tableHeaders.delta" min-width="140" align="right">
        <template #default="{ row }">{{ formatProfileValue(row.batch, 'delta') }}</template>
      </el-table-column>
      <el-table-column :label="tableHeaders.rate" min-width="150" align="right">
        <template #default="{ row }">{{ formatProfileValue(row.batch, 'rate') }}</template>
      </el-table-column>
      <el-table-column label="监测次数" width="90" align="center">
        <template #default="{ row }">{{ recordCounts.get(row.key) || 0 }}</template>
      </el-table-column>
      <el-table-column label="采集时间" min-width="150">
        <template #default="{ row }">{{ row.batch?.time || '—' }}</template>
      </el-table-column>
    </el-table>
    <el-table v-if="viewMode === 'table' && !isInclinometer" :data="paged" row-key="key" border stripe class="ap-table" max-height="420" empty-text="暂无匹配的监测成果">

      <el-table-column label="监测区域" min-width="140" show-overflow-tooltip>
        <template #default="{ row }">{{ row.point.regionName === '未分配区域' ? '--' : row.point.regionName || '--' }}</template>
      </el-table-column>
      <el-table-column label="测点编号" min-width="100">
        <template #default="{ row }">
          <el-button link type="primary" @click="openDetail(row)">{{ row.point.name }}</el-button>
          <span v-if="row.point.inactive" class="muted">（停用）</span>
        </template>
      </el-table-column>
      <el-table-column label="设备名称" min-width="132" show-overflow-tooltip>
        <template #default="{ row }">{{ row.point.deviceName || '—' }}</template>
      </el-table-column>
      <el-table-column label="设备SN" min-width="108" show-overflow-tooltip>
        <template #default="{ row }">{{ row.point.deviceSN || '—' }}</template>
      </el-table-column>
      <el-table-column :label="tableHeaders.initial" min-width="120" align="right">
        <template #default="{ row }">{{ formatInitialValue(row) }}</template>
      </el-table-column>
      <el-table-column :label="tableHeaders.cumulative" min-width="140" align="right">
        <template #default="{ row }">{{ formatTableValue(row.batch, 'cumulative') }}</template>
      </el-table-column>
      <el-table-column :label="tableHeaders.delta" min-width="130" align="right">
        <template #default="{ row }">{{ formatTableValue(row.batch, 'delta') }}</template>
      </el-table-column>
      <el-table-column :label="tableHeaders.rate" min-width="145" align="right">
        <template #default="{ row }">{{ formatTableValue(row.batch, 'rate') }}</template>
      </el-table-column>
      <el-table-column label="监测次数" width="90" align="center">
        <template #default="{ row }">{{ recordCounts.get(row.key) || 0 }}</template>
      </el-table-column>
      <el-table-column label="采集时间" min-width="150">
        <template #default="{ row }">{{ row.batch?.time || '—' }}</template>
      </el-table-column>
    </el-table>
    <div v-if="viewMode === 'table'" class="pagination">
      <el-pagination v-model:current-page="page" v-model:page-size="pageSize" :total="filtered.length"
        :page-sizes="[15, 30, 50]" layout="total, sizes, prev, pager, next" small background />
    </div>
    <section v-if="viewMode === 'chart'" class="chart-panel" aria-label="监测趋势">
      <div class="toolbar chart-toolbar">
        <span v-if="isInclinometer" class="chart-selection" aria-live="polite">测点 {{ points.get(chartPointId)?.name || '—' }} · 已选 {{ chartCounts.length }} 个监测次数</span>
        <span v-else class="chart-selection" aria-live="polite">已选 {{ selectedChartRows.length }} 个测点</span>
        <el-select v-if="!isInclinometer && chartIndicator?.profile" v-model="selectedChartDepth" aria-label="监测深度" style="width: 145px">
          <el-option label="各批次极值" value="extreme" />
          <el-option v-for="depth in chartDepths" :key="depth" :label="depth + ' m'" :value="depth" />
        </el-select>
      </div>
      <div v-if="chartSeries.length || (isInclinometer && profileSeries.length)" ref="chartElement" class="chart-canvas" role="img" :aria-label="chartDescription"></div>
      <el-empty v-else :description="'当前条件下暂无趋势数据'" />
    </section>
      </div>
    </div>

    <el-drawer v-model="detailVisible" :title="isDetailProfile ? (detailRow?.point.name || '测点详情') : (detailRow ? `${detailRow.point.name} · ${getPitIndicator(detailRow.code)?.label}` : '测点详情')" :size="isDetailProfile ? 'min(1000px, 96vw)' : 'min(900px, 95vw)'">
      <template v-if="detailRow">
        <template v-if="isDetailProfile">
          <div class="toolbar detail-filters">
            <el-date-picker v-model="detailRange" type="daterange" value-format="YYYY-MM-DD" range-separator="至"
              start-placeholder="开始日期" end-placeholder="结束日期" style="width: 240px" aria-label="监测时间段" />
            <el-button type="primary" @click="detailPage = 1">查询</el-button>
            <el-button @click="resetDetailFilters">重置</el-button>
          </div>
          <el-table :data="detailPagedHistory" border size="small" max-height="520" empty-text="该测点暂无成果">
            <el-table-column type="expand" width="40">
              <template #default="{ row }">
                <el-table :data="row.samples" border size="small" class="profile-depth-table" style="width: 100%">
                  <el-table-column prop="depth" label="深度（m）" width="100" />
                  <el-table-column label="累计变化量（mm）" align="right">
                    <template #default="scope">{{ scope.row.cumulative ?? '—' }}</template>
                  </el-table-column>
                  <el-table-column label="本次变化量（mm）" align="right">
                    <template #default="scope">{{ scope.row.delta ?? '—' }}</template>
                  </el-table-column>
                  <el-table-column label="本次变化率（mm/d）" align="right">
                    <template #default="scope">{{ scope.row.rate ?? '—' }}</template>
                  </el-table-column>
                </el-table>
              </template>
            </el-table-column>
            <el-table-column label="测点名称" width="90">
              <template #default>{{ detailRow.point.name }}</template>
            </el-table-column>
            <el-table-column prop="seq" label="监测次数" width="82" align="center" />
            <el-table-column prop="time" label="监测时间" min-width="145" />
            <el-table-column label="最大累计变化量（mm）" min-width="150" align="right">
              <template #default="{ row }">{{ formatProfileValue(row, 'cumulative') }}</template>
            </el-table-column>
            <el-table-column label="最大变化量（mm）" min-width="150" align="right">
              <template #default="{ row }">{{ formatProfileValue(row, 'delta') }}</template>
            </el-table-column>
            <el-table-column label="最大变化率（mm/d）" min-width="160" align="right">
              <template #default="{ row }">{{ formatProfileValue(row, 'rate') }}</template>
            </el-table-column>
          </el-table>
          <div class="pagination">
            <el-pagination v-model:current-page="detailPage" v-model:page-size="detailPageSize"
              :total="detailHistory.length" :page-sizes="[10, 20, 50]"
              layout="total, sizes, prev, pager, next" small background />
          </div>
        </template>
        <template v-else>
          <h3>历史监测记录</h3>
          <div class="toolbar detail-filters">
            <el-date-picker v-model="detailRange" type="daterange" value-format="YYYY-MM-DD" range-separator="至"
              start-placeholder="开始日期" end-placeholder="结束日期" style="width:260px" aria-label="监测时间段" />
          </div>
          <el-table :data="detailPagedHistory" border size="small" max-height="255" empty-text="该测点暂无成果">
            <el-table-column prop="seq" label="监测次数" width="90" align="center" />
            <el-table-column :label="'累计变化量（' + detailUnit + '）'" min-width="130" align="right">
              <template #default="{ row }">{{ formatTableValue(row, 'cumulative') }}</template>
            </el-table-column>
            <el-table-column :label="'单次变化量（' + detailUnit + '）'" min-width="130" align="right">
              <template #default="{ row }">{{ formatTableValue(row, 'delta') }}</template>
            </el-table-column>
            <el-table-column :label="'单次变化速率（' + detailUnit + '/d）'" min-width="150" align="right">
              <template #default="{ row }">{{ formatTableValue(row, 'rate') }}</template>
            </el-table-column>
            <el-table-column prop="time" label="监测时间" min-width="154" />
          </el-table>
          <div class="pagination">
            <el-pagination v-model:current-page="detailPage" v-model:page-size="detailPageSize"
              :total="detailHistory.length" :page-sizes="[10, 20, 50]"
              layout="total, sizes, prev, pager, next" small background />
          </div>
        </template>
      </template>
    </el-drawer>
  </div>
</template>

<style scoped>
.pit-page { padding: 20px 24px 32px; }
.pit-body { display: grid; grid-template-columns: 220px minmax(0, 1fr); gap: 16px; align-items: start; }
.pit-tree-panel { border: 1px solid var(--ap-border, #ddd); border-radius: 6px; background: #fff; padding: 12px; }
.pit-tree-title { font-size: 14px; font-weight: 600; margin-bottom: 8px; }
.pit-tree :deep(.el-tree-node__content) { height: 34px; border-radius: 4px; }
.pit-tree :deep(.el-tree-node.is-current > .el-tree-node__content) { background: #fceef4; color: var(--ap-primary); font-weight: 600; }
.pit-tree-item { display: flex; align-items: center; justify-content: space-between; width: 100%; gap: 8px; padding-right: 6px; }
.pit-tree-dot { width: 8px; height: 8px; border-radius: 50%; flex: none; margin-right: 2px; }
.pit-tree-count { font-size: 12px; color: var(--ap-text-muted); }
.pit-content { min-width: 0; }
.monitor-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; margin-bottom: 12px; }
.monitor-card { border: 1px solid var(--ap-border, #e5e7eb); border-radius: 6px; background: #fff; padding: 14px 16px; }
.monitor-card-label { font-size: 13px; color: var(--ap-text-secondary, #666); }
.monitor-card-value { margin-top: 8px; font-size: 26px; font-weight: 600; color: var(--ap-primary); line-height: 1.2; white-space: nowrap; }
.monitor-card-point { margin-right: 4px; font-size: inherit; font-weight: inherit; color: inherit; }
.monitor-card-unit { margin-left: 4px; font-size: 12px; font-weight: 400; color: var(--ap-text-secondary, #666); }
.page-breadcrumb, .project-label, .muted { color: var(--ap-text-secondary, #666); font-size: 13px; }
.page-heading { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; margin: 12px 0 18px; }
.page-title { margin: 0 0 6px; font-size: 22px; font-weight: 600; }
.toolbar, .detail-meta { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.filters { margin-bottom: 12px; }
.pagination { display: flex; justify-content: flex-end; margin-top: 14px; }
.detail-filters { margin-bottom: 10px; }
.chart-panel { margin-top: 14px; border: 1px solid var(--ap-border, #ddd); border-radius: 6px; padding: 14px; }
.chart-toolbar { padding-bottom: 12px; border-bottom: 1px solid var(--ap-border, #ddd); }
.chart-selection { margin-right: auto; color: var(--ap-text-secondary, #666); font-size: 13px; }
.chart-canvas { width: 100%; min-height: 335px; height: min(45vh, 475px); }
.profile-depth-table { width: 100%; margin: 4px 0; }
.profile-depth-table :deep(.el-table__body-wrapper) { overflow-x: hidden; }
.profile-depth-table :deep(.el-table__header-wrapper table),
.profile-depth-table :deep(.el-table__body-wrapper table) { width: 100% !important; table-layout: fixed; }
.detail-meta { color: var(--ap-text-secondary, #666); }
h3 { font-size: 15px; margin: 18px 0 10px; }
.criteria { margin: 8px 0; padding-left: 20px; }
.alert-summary { margin-top: 14px; }
.alert-summary > span { margin-right: 8px; }
</style>
