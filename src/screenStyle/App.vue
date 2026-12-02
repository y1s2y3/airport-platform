<script setup>
import { SHOW_HAZARD_SAMPLING } from '../config/hazardSamplingVisibility.js'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { Aim } from '@element-plus/icons-vue'
import SafetyPanel from './components/SafetyPanel.vue'
import SafetyBarChart from './components/SafetyBarChart.vue'
import { createDemoDashboard, DEMO_ASSESSMENT, DEMO_DATE } from './mock/dashboardDemo.js'
import SafetyDetailDialog from './components/SafetyDetailDialog.vue'
import { useChartTooltip, vChartTip } from './chartTooltip.js'
import headerImage from './assets/figma/header.png'
import aerialImage from './assets/figma/background.png'
import situationTabs from './assets/figma/nav.png'
import {
  clockText, dayKey, getHazardCategoryGroups, getNewHazards,
  getGeneratedInspectionTasks, getMajorOverview, getMonthlyInspectionProgress, getOpenMajorHazards,
  getSamplingRowsInRange, getWorkGroups, getWorkRows, groupProjects,
  hazardStates, percent, scopeSafetyDashboard,
} from './dashboardData.js'
import './styles/screen-style.css'

const WIDTH = 1920
const HEIGHT = 1080
const REVIEW_BACKLOG_LABEL = '施工全面复查未办结'
const sections = [
  { key: 'quality', label: '质量态势' },
  { key: 'safety', label: '安全态势' },
  { key: 'project', label: '项目要素' },
]
const developmentSections = sections.filter(section => section.key !== 'safety')
const rankViewport = ref(null)
const hazardCategoryViewport = ref(null)
const workChartRef = ref(null)
const sectionOrder = ref(sections)
const activeSection = computed(() => sectionOrder.value[1].key)
const scale = ref(1)
const now = ref(new Date())
const today = computed(() => dayKey(now.value))
const data = scopeSafetyDashboard(createDemoDashboard())
const detail = ref(null)
const {
  chartTooltip, chartTooltipElement, moveChartTooltip, focusChartTooltip,
  blurChartTooltip, scrollChartTooltip, hideChartTooltip,
} = useChartTooltip()
const focusIndex = ref(0)
let focusReturn
let clockTimer
let carouselTimer
let listTimer
let reducedMotion = false

const clock = computed(() => clockText(now.value))
const canvasStyle = computed(() => ({ width: WIDTH + 'px', height: HEIGHT + 'px', transform: 'scale(' + scale.value + ')' }))
const assessmentRows = data.assessment
const assessmentTop = assessmentRows.slice(0, 3)
const assessmentOthers = assessmentRows.slice(3)
const rankLabel = row => String(row.rank).padStart(2, '0')
const assessmentTip = row => ({
  title: row.name,
  rows: [
    { label: '排名', value: '第 ' + row.rank + ' 名' },
    { label: '考核得分', value: row.points.toFixed(1) + ' 分' },
    { label: '考核等级', value: row.grade },
    ...row.modules.filter(module => module.maximum > 0).map(module => ({
      label: module.name, value: module.earned.toFixed(1) + ' / ' + module.maximum + ' 分',
    })),
  ],
})

const inspection = computed(() => {
  const generated = getGeneratedInspectionTasks(data.tasks, 'month', DEMO_DATE)
  const overdue = data.tasks.filter(row => row.overdue)
  const month = getMonthlyInspectionProgress(data.tasks, DEMO_DATE)
  const projects = groupProjects(overdue, data.projects).sort((a, b) => b.rows.length - a.rows.length)
  return { generated, overdue, month, projects }
})
const overdueChart = computed(() => inspection.value.projects.slice(0, 5).map((group, index) => ({
  id: group.id, label: group.name, rank: index + 1, total: group.rows.length,
  segments: [{ label: '逾期未完成', value: group.rows.length, color: '#74bdff' }],
})))
const hazards = computed(() => {
  const issued = data.hazards.filter(row => row.issuedThisMonth)
  const overdue = data.hazards.filter(row => row.overdue)
  const byState = hazardStates.map(item => ({
    ...item, count: issued.filter(row => row.status === item.label).length,
  }))
  const sum = byState.reduce((total, item) => total + item.count, 0)
  const unclassified = issued.length - sum
  if (unclassified > 0) byState.push({ label: '未归类', count: unclassified, color: '#8596a4', tone: 'muted' })
  const stops = []
  let angle = 0
  for (const item of byState.filter(item => item.count)) {
    const end = angle + item.count * 360 / issued.length
    stops.push(item.color + ' ' + angle + 'deg ' + end + 'deg')
    angle = end
  }
  return {
    issued, overdue, byState,
    fill: stops.length ? 'conic-gradient(' + stops.join(', ') + ')' : '#374e61',
  }
})
const closureTip = computed(() => ({
  title: '本月下发整改单',
  rows: [
    { label: '合计', value: hazards.value.issued.length + ' 条' },
    ...hazards.value.byState.map(closureStateTipRow),
  ],
}))
function closureStateTipRow(state) {
  return {
    label: state.label,
    value: state.count + ' 条 · ' + percent(state.count, hazards.value.issued.length),
    color: state.color,
  }
}
const sampling = computed(() => {
  const monthStart = DEMO_DATE.slice(0, 7) + '-01'
  const coverage = getSamplingRowsInRange(data.coverage, 'registered', monthStart, DEMO_DATE)
  const results = getSamplingRowsInRange(data.results, 'time', monthStart, DEMO_DATE)
  const pending = data.batches.filter(row => !row.complete)
  return {
    covers: coverage.length,
    covered: coverage.filter(row => row.check).length,
    samples: results.length,
    failed: results.filter(row => row.outcome === '不合格').length,
    monitor: pending.filter(row => row.stage === 'supervisor'),
    review: pending.filter(row => row.stage === 'manager'),
  }
})
const hazardChart = getHazardCategoryGroups(getNewHazards(data.hazards))
const hazardColumns = hazardChart.groups.map(row => ({
  ...row,
  segments: row.segments.filter(segment => segment.value > 0),
  tooltip: {
    title: row.label,
    rows: [
      { label: '整改单合计', value: row.total + ' 张' },
      ...row.segments.map(segment => ({
        label: segment.label, value: segment.value + ' 张', color: segment.color,
      })),
    ],
  },
}))
const hazardAxisStep = Math.max(1, Math.ceil(Math.max(0, ...hazardChart.groups.map(group => group.total)) / 3))
const hazardAxisMax = hazardAxisStep * 3
const hazardTicks = [hazardAxisMax, hazardAxisStep * 2, hazardAxisStep, 0]
const gradeLabels = { 'Ⅰ': 'Ⅰ级 · 重大隐患', 'Ⅱ': 'Ⅱ级 · 重点关注', 'Ⅲ': 'Ⅲ级 · 一般隐患' }
const hazardGradeCards = hazardChart.levels.filter(level => gradeLabels[level.label[0]])
const workRows = computed(() => getWorkRows(data, DEMO_DATE))
const workChart = computed(() => getWorkGroups(workRows.value, data.projects).groups.map(group => ({
  id: group.id, label: group.name, total: group.total, segments: group.counts,
})))
const workLegend = computed(() => workChart.value[0]?.segments || [])
const major = getMajorOverview(data)
const majorMetrics = [
  { key: 'active', label: '在施危大', unit: '项', color: '#81cde4', view: 'active' },
  { key: 'superMajor', label: '其中超危', unit: '项', color: '#dfb578', view: 'active', filter: '超危工程' },
  { key: 'pendingAlerts', label: '待处置异常', unit: '条', color: '#ea8e97', view: 'alerts' },
]
const keyTopics = [
  { label: '隐患整改逾期', unit: '条', tone: 'amber', kind: 'hazards', view: 'overdue', filter: '待整改',
    rows: hazards.value.overdue.filter(row => row.status === '待整改') },
  { label: '重大隐患未闭环', unit: '条', tone: 'red', kind: 'majorHazards',
    rows: getOpenMajorHazards(data.hazards) },
  { label: '危大工程超期未验收', unit: '项', tone: 'amber', kind: 'major', view: 'overdue',
    rows: major.overdue },
]

const spotlight = computed(() => {
  const topics = [
    ...keyTopics,
    ...(SHOW_HAZARD_SAMPLING ? [{ label: REVIEW_BACKLOG_LABEL, unit: '批', tone: 'cyan', kind: 'sampling', view: 'review', rows: sampling.value.review }] : []),
    { label: '当日危险作业', unit: '条', tone: 'cyan', kind: 'work', view: 'danger', rows: workRows.value },
  ]
  const items = new Map()
  for (const topic of topics) {
    const groups = groupProjects(topic.rows, data.projects).sort((a, b) => b.rows.length - a.rows.length)
    for (const group of groups.slice(0, 3)) {
      const entry = { ...topic, count: group.rows.length }
      const point = items.get(group.id)
      if (point) point.metrics.push(entry)
      else items.set(group.id, { id: group.id, name: group.name, metrics: [entry] })
    }
  }
  return [...items.values()].slice(0, 7)
})
const pinSlots = [
  { x: 42, y: 39 }, { x: 62, y: 52 }, { x: 44, y: 70 }, { x: 55, y: 33 },
  { x: 59, y: 76 }, { x: 64, y: 39 }, { x: 48, y: 56 },
]
function pointTone(point) {
  if (point.metrics.some(metric => metric.tone === 'red')) return 'red'
  return point.metrics.some(metric => metric.tone === 'amber') ? 'gold' : 'blue'
}
const activePin = computed(() => spotlight.value[focusIndex.value])
const totals = keyTopics.map(topic => ({ ...topic, count: topic.rows.length }))

function resize() {
  hideChartTooltip()
  scale.value = Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT)
}

function selectSection(index) {
  if (index === 1) return
  hideChartTooltip()
  const order = [...sectionOrder.value]
  const selected = order[index]
  order[index] = order[1]
  order[1] = selected
  sectionOrder.value = order
  nextTick(() => document.getElementById('hd-tab-' + selected.key)?.focus({ preventScroll: true }))
}

function handleSectionKeys(event, index) {
  const count = sectionOrder.value.length
  const targets = {
    ArrowLeft: (index + count - 1) % count,
    ArrowRight: (index + 1) % count,
    Home: 0,
    End: count - 1,
  }
  const target = targets[event.key]
  if (target === undefined) return

  event.preventDefault()
  selectSection(target)
}

function openDetail(kind, view, projectId, filter, category) {
  hideChartTooltip()
  focusReturn = document.activeElement
  detail.value = { kind, view, projectId, filter, category }
}

function openPin(point, metric = point.metrics[0]) {
  openDetail(metric.kind, metric.view, point.id, metric.filter)
}

function closeDetail() {
  detail.value = null
  nextTick(() => focusReturn?.focus())
}

function scrollList(list, itemSelector, direction = 'top') {
  if (!list || list.matches(':hover, :focus-within')) return

  const [first, second] = list.querySelectorAll(itemSelector)
  if (!second) return
  const horizontal = direction === 'left'
  const offset = horizontal ? 'offsetLeft' : 'offsetTop'
  const scrollPosition = horizontal ? 'scrollLeft' : 'scrollTop'
  const step = second[offset] - first[offset]
  const last = horizontal ? list.scrollWidth - list.clientWidth : list.scrollHeight - list.clientHeight
  if (step <= 0 || last <= 0) return
  if (list[scrollPosition] >= last - 1) {
    list[scrollPosition] = 0
    return
  }
  const next = (Math.round(list[scrollPosition] / step) + 1) * step
  list.scrollTo({ [direction]: Math.min(next, last), behavior: 'smooth' })
}

onMounted(() => {
  resize()
  reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.addEventListener('resize', resize)
  clockTimer = window.setInterval(() => { now.value = new Date() }, 1000)
  carouselTimer = window.setInterval(() => {
    if (activeSection.value !== 'safety' || reducedMotion || detail.value || document.hidden) return
    const size = spotlight.value.length
    if (size > 1) focusIndex.value = (focusIndex.value + 1) % size
  }, 12000)
  listTimer = window.setInterval(() => {
    if (activeSection.value !== 'safety' || reducedMotion || detail.value || document.hidden) return
    scrollList(rankViewport.value, 'tbody tr')
    scrollList(hazardCategoryViewport.value, '.hd-hazard-column', 'left')
    scrollList(workChartRef.value?.viewport, '.hd-chart-row')
  }, 3000)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', resize)
  window.clearInterval(clockTimer)
  window.clearInterval(carouselTimer)
  window.clearInterval(listTimer)
})
</script>

<template>
  <main class="screen-style-app"
    @pointermove="!detail && moveChartTooltip($event)" @pointerleave="hideChartTooltip"
    @focusin="!detail && focusChartTooltip($event)" @focusout="blurChartTooltip"
    @keydown.esc="hideChartTooltip" @scroll.capture.passive="scrollChartTooltip">
    <div class="hd-viewport">
      <div class="hd-canvas" :style="canvasStyle">
        <img class="hd-background" :src="aerialImage" alt="" draggable="false">
        <div class="hd-map-tint" aria-hidden="true"></div>
        <div class="hd-frame" aria-hidden="true"></div>
        <img class="hd-frame-header" :src="headerImage" alt="" draggable="false">
        <header class="hd-header">
          <h1>工程建设智慧管控一体化平台</h1>
          <div class="hd-clock"><strong>{{ clock }}</strong><span>{{ today }}<br>北京时间</span></div>
        </header>

        <div class="hd-bottom-nav" role="tablist" aria-label="态势大屏切页">
          <img :src="situationTabs" alt="" draggable="false">
          <button v-for="(section, index) in sectionOrder" :id="'hd-tab-' + section.key" :key="section.key"
            type="button" role="tab" :class="'hd-nav-slot-' + index"
            :aria-selected="index === 1" :aria-controls="'hd-view-' + section.key" :tabindex="index === 1 ? 0 : -1"
            @click="selectSection(index)" @keydown="handleSectionKeys($event, index)">
            {{ section.label }}
          </button>
        </div>

        <section v-show="activeSection === 'safety'" id="hd-view-safety" class="hd-dashboard"
          role="tabpanel" aria-labelledby="hd-tab-safety">
          <div class="hd-summary" aria-label="指挥部重点指标">
            <button v-for="metric in totals" :key="metric.label" type="button" class="hd-summary-card"
              :class="'is-' + metric.tone" @click="openDetail(metric.kind, metric.view, '', metric.filter)">
              <span>{{ metric.label }}</span><strong>{{ metric.count }}<small>{{ metric.unit }}</small></strong>
            </button>
          </div>

          <div class="hd-map" aria-label="机场航拍和项目示意点位">
            <article v-for="(point, index) in spotlight" :key="point.id" class="hd-map-point"
              :class="{ 'is-active': activePin?.id === point.id, 'is-right': pinSlots[index].x > 53 }"
              :style="{ left: pinSlots[index].x + '%', top: pinSlots[index].y + '%' }">
              <button type="button" class="hd-pin" :aria-label="'定位' + point.name" :aria-pressed="activePin?.id === point.id"
                @click="focusIndex = index"><i></i></button>
              <div v-if="activePin?.id === point.id" class="hd-point-card" :data-tone="pointTone(point)">
                <button type="button" class="hd-point-title" @click="openPin(point)"><span>{{ point.name }}</span></button>
                <button v-for="metric in point.metrics" :key="metric.label" type="button" class="hd-point-row"
                  :class="'is-' + metric.tone" @click="openPin(point, metric)">
                  <span>{{ metric.label }}</span><b>{{ metric.count }} {{ metric.unit }}</b>
                </button>
              </div>
            </article>
            <div v-if="!spotlight.length" class="hd-map-empty"><Aim />当前暂无重点事项</div>
          </div>

          <div class="hd-column hd-column-left">
            <SafetyPanel title="安全考核排名" @details="openDetail('assessment')">
              <template #meta>{{ DEMO_ASSESSMENT?.label || '—' }}</template>
              <div v-if="assessmentTop.length" class="hd-podium" aria-label="安全考核前三名">
                <button v-for="row in assessmentTop" :key="row.id" type="button" :class="{ 'hd-podium-first': row.rank === 1 }"
                  v-chart-tip="assessmentTip(row)" :aria-label="'第 ' + row.rank + ' 名，' + row.name + '，' + row.points + ' 分，查看评分明细'"
                  @click="openDetail('assessment', '', row.id)">
                  <span class="hd-podium-medal" aria-hidden="true">{{ rankLabel(row) }}</span>
                  <b>{{ row.name }}</b>
                  <strong>{{ row.points.toFixed(1) }}<small>分</small></strong>
                </button>
              </div>
              <div v-if="assessmentOthers.length" ref="rankViewport" class="hd-safety-rank hd-striped-table-frame" role="region" tabindex="0" aria-label="安全考核排名滚动列表">
                <table class="hd-striped-table" aria-label="其余项目安全考核排名">
                  <thead><tr><th scope="col">名次</th><th scope="col" class="hd-table-name">项目</th><th scope="col">得分</th><th scope="col">等级</th></tr></thead>
                  <tbody>
                    <tr v-for="row in assessmentOthers" :key="row.id" v-chart-tip="assessmentTip(row)" @click="openDetail('assessment', '', row.id)">
                      <td>{{ rankLabel(row) }}</td>
                      <td class="hd-table-name"><button type="button" @click.stop="openDetail('assessment', '', row.id)">{{ row.name }}</button></td>
                      <td>{{ row.points.toFixed(1) }}</td><td>{{ row.grade }}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div v-else-if="!assessmentTop.length" class="hd-chart-empty">暂无考核数据</div>
            </SafetyPanel>

            <SafetyPanel title="巡检执行" class="hd-inspection-panel" @details="openDetail('inspection')">
              <div class="hd-stat-grid hd-stat-grid-three">
                <div class="hd-stat">
                  <span>本月巡检任务总数</span><strong>{{ inspection.generated.length }}<small>项</small></strong>
                </div>
                <div class="hd-stat is-amber">
                  <span>逾期未完成</span><strong>{{ inspection.overdue.length }}<small>项</small></strong>
                </div>
                <div class="hd-stat">
                  <span>本月完成率</span>
                  <strong>{{ percent(inspection.month.executed, inspection.month.planned) }}</strong>
                  <em>{{ inspection.month.executed }}/{{ inspection.month.planned }} 项</em>
                </div>
              </div>
              <div class="hd-chart-caption"><b>逾期巡检项目 TOP 5</b></div>
              <SafetyBarChart :rows="overdueChart" unit="项" empty-text="暂无逾期巡检任务"
                @select="row => openDetail('inspection', '', row.id)" />
            </SafetyPanel>

            <SafetyPanel title="巡检隐患闭环" @details="openDetail('hazards')">
              <div class="hd-closure-summary">
                <button class="hd-stat is-amber" type="button" @click="openDetail('hazards', 'overdue')">
                  <span>整改及验收逾期</span><strong>{{ hazards.overdue.length }}<small>条</small></strong>
                </button>
              </div>
              <div class="hd-ring-row">
                <button v-chart-tip="closureTip" class="hd-ring" type="button" :style="{ '--ring-fill': hazards.fill }"
                  aria-label="查看本月下发整改单" @click="openDetail('hazards', 'month')">
                  <span><strong>{{ hazards.issued.length }}</strong><small>本月下发</small></span>
                </button>
                <div class="hd-legend">
                  <button v-for="state in hazards.byState" :key="state.label"
                    v-chart-tip="{ title: '本月下发整改单', rows: [closureStateTipRow(state)] }" type="button"
                    @click="openDetail('hazards', 'month', '', state.label)">
                    <i :style="{ '--legend-color': state.color }"></i><span>{{ state.label }}</span>
                    <b>{{ state.count }} 条</b><em>{{ percent(state.count, hazards.issued.length) }}</em>
                  </button>
                </div>
              </div>
            </SafetyPanel>
          </div>

          <div class="hd-column hd-column-right">
            <SafetyPanel title="本月新增隐患分类" class="hd-metrics-panel hd-hazard-category-panel" @details="openDetail('hazardCategories')">
              <div class="hd-metric-cards" aria-label="本月各等级整改单数量">
                <button v-for="level in hazardGradeCards" :key="level.label" type="button" class="hd-stat hd-metric-card"
                  :style="{ '--hd-metric-color': level.color }" :title="level.label"
                  @click="openDetail('hazardCategories', '', '', level.label)">
                  <span>{{ gradeLabels[level.label[0]] }}</span>
                  <strong>{{ level.total }}<small>张</small></strong>
                </button>
              </div>
              <div v-if="hazardChart.groups.length" class="hd-hazard-chart">
                <div class="hd-hazard-axis" aria-hidden="true">
                  <span v-for="tick in hazardTicks" :key="tick">{{ tick }}</span>
                </div>
                <div ref="hazardCategoryViewport" class="hd-hazard-column-viewport" role="region" tabindex="0"
                  aria-label="新增隐患分类堆叠柱状图">
                  <div v-for="row in hazardColumns" :key="row.id" v-chart-tip="row.tooltip" class="hd-hazard-column">
                    <div class="hd-hazard-plot">
                      <div class="hd-hazard-stack" :style="{ height: row.total / hazardAxisMax * 100 + '%', '--hd-cap-color': row.segments.at(-1)?.color }">
                        <span class="hd-hazard-stack-total">{{ row.total }}</span>
                        <button v-for="segment in row.segments" :key="segment.label" type="button"
                          class="hd-hazard-segment" :style="{ '--hd-series': segment.color, flexGrow: segment.value }"
                          :aria-label="row.label + ' · ' + segment.label + ' · ' + segment.value + ' 张'"
                          @click="openDetail('hazardCategories', '', '', segment.label, row.id)">
                          <span v-if="segment.value / hazardAxisMax >= 0.15" aria-hidden="true">{{ segment.value }}</span>
                        </button>
                      </div>
                    </div>
                    <button type="button" class="hd-hazard-column-label"
                      @click="openDetail('hazardCategories', '', '', '', row.id)">{{ row.label }}</button>
                  </div>
                </div>
              </div>
              <div v-else class="hd-chart-empty">本月暂无新增隐患</div>
            </SafetyPanel>

            <SafetyPanel title="各项目当日危险作业" class="hd-work-panel" @details="openDetail('work', 'danger')">
              <div v-if="workLegend.length" class="hd-chart-legend" aria-label="作业类型">
                <span v-for="item in workLegend" :key="item.label"><i :style="{ '--hd-series': item.color }"></i>{{ item.label.replace(/作业$/, '') }}</span>
              </div>
              <SafetyBarChart ref="workChartRef" :rows="workChart" unit="条" segment-labels tabindex="0" aria-label="当日危险作业项目滚动列表"
                empty-text="今日暂无危险作业填报"
                @select="(row, segment) => openDetail('work', 'danger', row.id, segment?.label)" />
            </SafetyPanel>

            <SafetyPanel title="危大工程管控" class="hd-metrics-panel" @details="openDetail('major', 'overview')">
              <div class="hd-metric-cards" aria-label="危大工程管控汇总">
                <button v-for="metric in majorMetrics" :key="metric.key" type="button" class="hd-stat hd-metric-card"
                  :style="{ '--hd-metric-color': metric.color }"
                  @click="openDetail('major', metric.view, '', metric.filter)">
                  <span>{{ metric.label }}</span>
                  <strong>{{ major[metric.key].length }}<small>{{ metric.unit }}</small></strong>
                </button>
              </div>
              <div v-if="major.projects.length" class="hd-striped-table-frame hd-major-table-frame" role="region"
                :tabindex="major.projects.length > 6 ? 0 : undefined" aria-label="危大工程项目列表">
                <table class="hd-striped-table hd-major-table" aria-label="各项目危大工程管控明细">
                  <thead><tr>
                    <th scope="col" class="hd-table-name">项目</th>
                    <th v-for="metric in majorMetrics" :key="metric.key" scope="col">{{ metric.label }}</th>
                  </tr></thead>
                  <tbody>
                    <tr v-for="row in major.projects" :key="row.id"
                      v-chart-tip="{ title: row.name, rows: majorMetrics.map(metric => ({
                        label: metric.label, value: row[metric.key] + ' ' + metric.unit, color: metric.color,
                      })) }">
                      <th scope="row" class="hd-table-name"><button type="button" @click="openDetail('major', 'active', row.id)">{{ row.name }}</button></th>
                      <td v-for="metric in majorMetrics" :key="metric.key">
                        <button v-if="row[metric.key]" class="hd-table-count" :class="{ 'is-neutral': metric.key === 'active' }" type="button" :style="{ '--hd-series': metric.color }"
                          :aria-label="row.name + ' ' + metric.label + ' ' + row[metric.key] + ' ' + metric.unit"
                          @click="openDetail('major', metric.view, row.id, metric.filter)">{{ row[metric.key] }}</button>
                        <span v-else class="hd-chart-zero">0</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div v-else class="hd-chart-empty">暂无项目数据</div>
            </SafetyPanel>
          </div>
        </section>

        <section v-for="section in developmentSections" v-show="activeSection === section.key"
          :id="'hd-view-' + section.key" :key="section.key" class="hd-development"
          role="tabpanel" :aria-labelledby="'hd-tab-' + section.key" tabindex="0">
          <div class="hd-development-card">
            <h2>{{ section.label }}</h2>
            <p>正在开发中</p>
          </div>
        </section>
      </div>
    </div>
    <div v-if="chartTooltip" id="hd-chart-tooltip" ref="chartTooltipElement" class="hd-chart-tooltip" role="tooltip">
      <strong>{{ chartTooltip.title }}</strong>
      <dl>
        <div v-for="row in chartTooltip.rows" :key="row.label">
          <dt><i v-if="row.color" :style="{ backgroundColor: row.color }" aria-hidden="true"></i>{{ row.label }}</dt>
          <dd>{{ row.value }}</dd>
        </div>
      </dl>
    </div>
    <SafetyDetailDialog v-if="detail" :request="detail" :data="data" :today="DEMO_DATE"
      @close="closeDetail" />
  </main>
</template>
