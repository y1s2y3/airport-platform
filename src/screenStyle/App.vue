<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { Aim, ArrowRight, Bell, CircleCheck, List, Timer, Tools, Warning } from '@element-plus/icons-vue'
import SafetyPanel from './components/SafetyPanel.vue'
import SafetyHazardGradeCard from './components/SafetyHazardGradeCard.vue'
import DashboardMetricValue from './components/DashboardMetricValue.vue'
import DashboardRingGlint from './components/DashboardRingGlint.vue'
import DashboardDistributionRing from './components/DashboardDistributionRing.vue'
import ProjectElementsDashboard from './components/ProjectElementsDashboard.vue'
import qualityDashboardHtml from './assets/quality-dashboard.html?raw'
import SafetyBarChart from './components/SafetyBarChart.vue'
import { createDemoDashboard, DEMO_ASSESSMENT, DEMO_DATE } from './mock/dashboardDemo.js'
import { SCREEN_WEATHER } from './mock/screenStyleData.js'
import SafetyDetailDialog from './components/SafetyDetailDialog.vue'
import { useChartTooltip, vChartTip } from './chartTooltip.js'
import { canAnimateDashboard, provideDashboardCountProgress, scrollDashboardList, useDashboardPointRotation } from './dashboardMotion.js'
import headerImage from './assets/figma/header.png'
import aerialImage from './assets/figma/background.png'
import situationTabs from './assets/figma/nav.png'
import {
  clockText, dayKey, getHazardCategoryGroups, getNewHazards,
  getGeneratedInspectionTasks, getMajorOverview, getMonthlyInspectionProgress, getOpenMajorHazards,
  getWorkGroups, getWorkRows, groupProjects, hazardStates, isHazardRectificationOverdue, isInspectionTaskOverdue,
  percent, remainingHazardCategories, scopeSafetyDashboard, topHazardCategoryCount,
} from './dashboardData.js'
import './styles/screen-style.css'
import './styles/dashboard-motion.css'

const WIDTH = 1920
const HEIGHT = 1080
const sections = [
  { key: 'quality', label: '质量态势' },
  { key: 'safety', label: '安全态势' },
  { key: 'project', label: '项目要素' },
]
const rankViewport = ref(null)
const majorViewport = ref(null)
const safetyMap = ref(null)
const workChartRef = ref(null)
const sectionOrder = ref(sections)
const activeSection = computed(() => sectionOrder.value[1].key)
const hasOpenedProject = ref(false)
const fullscreenAvailable = document.fullscreenEnabled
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
let listTimer

provideDashboardCountProgress(() => activeSection.value === 'safety' && !detail.value)

const clock = computed(() => clockText(now.value))
const canvasStyle = computed(() => ({ width: WIDTH + 'px', height: HEIGHT + 'px', transform: 'scale(' + scale.value + ')' }))
const qualityStyle = computed(() => ({ width: WIDTH * scale.value + 'px', height: HEIGHT * scale.value + 'px' }))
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
  const overdue = data.tasks.filter(row => isInspectionTaskOverdue(row, DEMO_DATE))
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
  const overdue = data.hazards.filter(isHazardRectificationOverdue)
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
const hazardChart = getHazardCategoryGroups(getNewHazards(data.hazards))
const hazardCategoryColors = ['#2ea9e5', '#39dcec', '#58dfb1', '#ffce74', '#a59ee9']
const hazardCategoryDistribution = hazardChart.groups.slice(0, topHazardCategoryCount).map((row, index) => ({
  id: row.id, label: row.label, count: row.total, color: hazardCategoryColors[index],
}))
if (hazardCategoryDistribution.length) {
  hazardCategoryDistribution.push({
    id: remainingHazardCategories, label: '其他', color: '#94acbf',
    count: hazardChart.groups.slice(topHazardCategoryCount).reduce((total, group) => total + group.total, 0),
  })
}
const hazardGradeDesign = {
  'Ⅰ': { label: 'Ⅰ级 · 重大隐患', tone: 'major' },
  'Ⅱ': { label: 'Ⅱ级 · 重点关注', tone: 'watch' },
  'Ⅲ': { label: 'Ⅲ级 · 一般隐患', tone: 'general' },
}
const hazardGradeCards = hazardChart.levels.flatMap(level => {
  const design = hazardGradeDesign[level.label[0]]
  return design ? [{ ...design, total: level.total, filter: level.label }] : []
})
const workRows = computed(() => getWorkRows(data, DEMO_DATE))
const workChart = computed(() => getWorkGroups(workRows.value, data.projects).groups.map(group => ({
  id: group.id, label: group.name, total: group.total, segments: group.counts,
})))
const workLegend = computed(() => workChart.value[0]?.segments || [])
const major = getMajorOverview(data)
const majorMetrics = [
  { key: 'active', label: '在施危大', icon: Tools, unit: '项', color: '#81cde4', view: 'active' },
  { key: 'superMajor', label: '其中超危', icon: Warning, unit: '项', color: '#dfb578', view: 'active', filter: '超危工程' },
  { key: 'pendingAlerts', label: '待处置异常', icon: Bell, unit: '条', color: '#ea8e97', view: 'alerts' },
]
const pinSlots = [
  { x: 42, y: 39 }, { x: 62, y: 52 }, { x: 44, y: 70 }, { x: 55, y: 33 },
  { x: 59, y: 76 }, { x: 64, y: 39 }, { x: 48, y: 56 },
]
const spotlight = computed(() => {
  const sources = {
    inspection: inspection.value.overdue,
    hazards: hazards.value.overdue,
    work: workRows.value,
    activeMajor: major.active,
    superMajor: major.superMajor,
    openMajorHazards: getOpenMajorHazards(data.hazards),
  }
  const points = new Map()
  for (const [key, rows] of Object.entries(sources)) {
    for (const group of groupProjects(rows, data.projects)) {
      if (!points.has(group.id)) points.set(group.id, { id: group.id, name: group.name, counts: {} })
      points.get(group.id).counts[key] = group.rows.length
    }
  }
  const ranked = [...points.values()].map(point => {
    const { inspection = 0, hazards = 0, superMajor = 0, openMajorHazards = 0 } = point.counts
    const hasOverdue = Boolean(inspection || hazards)
    return {
      ...point, hasOverdue,
      tone: openMajorHazards ? 'red' : hasOverdue || superMajor ? 'gold' : 'blue',
    }
  }).sort((a, b) => (b.counts.openMajorHazards ?? 0) - (a.counts.openMajorHazards ?? 0)
    || Number(b.hasOverdue) - Number(a.hasOverdue)
    || (b.counts.hazards ?? 0) - (a.counts.hazards ?? 0)
    || (b.counts.inspection ?? 0) - (a.counts.inspection ?? 0)
    || (b.counts.work ?? 0) - (a.counts.work ?? 0))
  return ranked.slice(0, pinSlots.length)
})
const activePin = computed(() => spotlight.value[focusIndex.value])

function resize() {
  hideChartTooltip()
  scale.value = Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT)
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch (error) {
    console.warn('数字大屏无法切换全屏', error)
  }
}

function selectSection(index) {
  if (index === 1) return
  hideChartTooltip()
  const order = [...sectionOrder.value]
  const selected = order[index]
  if (selected.key === 'project') hasOpenedProject.value = true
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

function closeDetail() {
  detail.value = null
  holdSafetyPoint()
  nextTick(() => focusReturn?.focus())
}

function selectSafetyPoint(index) {
  focusIndex.value = index
  holdSafetyPoint()
}

const holdSafetyPoint = useDashboardPointRotation(safetyMap, () => activeSection.value !== 'safety' || detail.value, () => {
  const size = spotlight.value.length
  if (size > 1) focusIndex.value = (focusIndex.value + 1) % size
})

onMounted(() => {
  resize()
  window.addEventListener('resize', resize)
  clockTimer = window.setInterval(() => { now.value = new Date() }, 1000)
  listTimer = window.setInterval(() => {
    if (activeSection.value !== 'safety' || detail.value || !canAnimateDashboard()) return
    scrollDashboardList(rankViewport.value, 'tbody tr')
    scrollDashboardList(workChartRef.value?.viewport, '.hd-chart-row')
    scrollDashboardList(majorViewport.value, 'tbody tr')
  }, 3000)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', resize)
  window.clearInterval(clockTimer)
  window.clearInterval(listTimer)
})
</script>

<template>
  <main class="screen-style-app"
    @pointermove="!detail && moveChartTooltip($event)" @pointerleave="hideChartTooltip"
    @focusin="!detail && focusChartTooltip($event)" @focusout="blurChartTooltip"
    @keydown.esc="hideChartTooltip" @scroll.capture.passive="scrollChartTooltip">
    <div class="hd-viewport">
      <section v-if="activeSection === 'quality'" id="hd-view-quality" class="hd-quality" :style="qualityStyle"
        role="tabpanel" aria-labelledby="hd-tab-quality">
        <iframe :srcdoc="qualityDashboardHtml" title="质量态势大屏" sandbox="allow-scripts"></iframe>
        <button v-if="fullscreenAvailable" class="hd-quality-fullscreen" type="button" title="全屏 / 退出全屏"
          aria-label="切换全屏" @click="toggleFullscreen">⛶</button>
      </section>
      <div class="hd-canvas" :class="{ 'is-quality': activeSection === 'quality' }" :style="canvasStyle">
        <template v-if="activeSection !== 'quality'">
          <img class="hd-background" :src="aerialImage" alt="" draggable="false">
          <div class="hd-map-tint" aria-hidden="true"></div>
          <div class="hd-frame" aria-hidden="true"></div>
          <img class="hd-frame-header" :src="headerImage" alt="" draggable="false">
          <header class="hd-header">
            <div class="hd-weather" role="group" aria-label="天气演示数据" title="天气演示数据">
              <strong>{{ SCREEN_WEATHER.temperature }}</strong>
              <span>{{ SCREEN_WEATHER.text }} · {{ SCREEN_WEATHER.wind }}</span>
            </div>
            <h1>工程建设智慧管控一体化平台</h1>
            <div class="hd-clock"><strong>{{ clock }}</strong><span>{{ today }}<br>北京时间</span></div>
          </header>
        </template>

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
          <div ref="safetyMap" class="hd-map" aria-label="机场航拍和项目示意点位">
            <article v-for="(point, index) in spotlight" :key="point.id" class="hd-map-point"
              :class="{ 'is-active': activePin?.id === point.id, 'is-right': pinSlots[index].x > 53 }"
              :data-tone="point.tone"
              :style="{ left: pinSlots[index].x + '%', top: pinSlots[index].y + '%' }">
              <button type="button" class="hd-pin" :aria-label="'定位' + point.name" :aria-pressed="activePin?.id === point.id"
                @click="selectSafetyPoint(index)"><i></i></button>
              <div v-if="activePin?.id === point.id" class="hd-point-card hd-safety-point-card" :data-tone="point.tone">
                <button type="button" class="hd-point-title" :title="point.name"
                  :aria-label="'查看' + point.name + '的主要风险'"
                  @click="point.counts.openMajorHazards
                    ? openDetail('majorHazards', 'open', point.id)
                    : openDetail('inspection', 'overdue', point.id)">
                  <span>{{ point.name }}</span>
                </button>
                <button type="button" class="hd-point-row" :class="{ 'is-amber': point.counts.inspection }"
                  @click="openDetail('inspection', 'overdue', point.id)">
                  <span>巡检逾期未完成</span><b>{{ point.counts.inspection ?? 0 }} 项</b><ArrowRight aria-hidden="true" />
                </button>
                <div class="hd-point-row hd-safety-point-split">
                  <button type="button" :class="{ 'is-amber': point.counts.hazards }"
                    @click="openDetail('hazards', 'rectificationOverdue', point.id)">
                    <span>隐患整改逾期</span><b>{{ point.counts.hazards ?? 0 }} 条</b><ArrowRight aria-hidden="true" />
                  </button>
                  <button type="button" :class="{ 'is-red': point.counts.openMajorHazards }"
                    @click="openDetail('majorHazards', 'open', point.id)">
                    <span>重大隐患未闭环</span><b>{{ point.counts.openMajorHazards ?? 0 }} 条</b><ArrowRight aria-hidden="true" />
                  </button>
                </div>
                <button type="button" class="hd-point-row" @click="openDetail('work', 'danger', point.id)">
                  <span>当日危险作业</span><b>{{ point.counts.work ?? 0 }} 条</b><ArrowRight aria-hidden="true" />
                </button>
                <div class="hd-point-row hd-safety-point-split">
                  <button type="button" @click="openDetail('major', 'active', point.id)">
                    <span>在施危大</span><b>{{ point.counts.activeMajor ?? 0 }} 项</b><ArrowRight aria-hidden="true" />
                  </button>
                  <button type="button" :class="{ 'is-amber': point.counts.superMajor }"
                    @click="openDetail('major', 'superMajor', point.id)">
                    <span>其中超危</span><b>{{ point.counts.superMajor ?? 0 }} 项</b><ArrowRight aria-hidden="true" />
                  </button>
                </div>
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
                  <strong><DashboardMetricValue :value="row.points.toFixed(1)" /><small>分</small></strong>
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
                <div class="hd-stat hd-stat-with-icon">
                  <span class="hd-stat-icon" aria-hidden="true"><List /></span>
                  <div class="hd-stat-copy">
                    <span>本月巡检任务总数</span>
                    <strong><DashboardMetricValue :value="inspection.generated.length" /><small>项</small></strong>
                  </div>
                </div>
                <div class="hd-stat hd-stat-with-icon is-amber">
                  <span class="hd-stat-icon" aria-hidden="true"><Timer /></span>
                  <div class="hd-stat-copy">
                    <span>逾期未完成</span>
                    <strong><DashboardMetricValue :value="inspection.overdue.length" /><small>项</small></strong>
                  </div>
                </div>
                <div class="hd-stat hd-stat-with-icon">
                  <span class="hd-stat-icon" aria-hidden="true"><CircleCheck /></span>
                  <div class="hd-stat-copy">
                    <span>本月完成率</span>
                    <strong><DashboardMetricValue :value="percent(inspection.month.executed, inspection.month.planned)" /></strong>
                    <em>{{ inspection.month.executed }}/{{ inspection.month.planned }} 项</em>
                  </div>
                </div>
              </div>
              <div class="hd-chart-caption"><b>逾期巡检项目 TOP 5</b></div>
              <SafetyBarChart :rows="overdueChart" unit="项" empty-text="暂无逾期巡检任务"
                @select="row => openDetail('inspection', '', row.id)" />
            </SafetyPanel>

            <SafetyPanel title="巡检隐患闭环" class="hd-closure-panel" @details="openDetail('hazards')">
              <div class="hd-closure-summary">
                <button class="hd-stat is-amber" type="button" @click="openDetail('hazards', 'rectificationOverdue')">
                  <span>隐患整改逾期</span><strong><DashboardMetricValue :value="hazards.overdue.length" /><small>条</small></strong>
                </button>
              </div>
              <div class="hd-ring-row">
                <button v-chart-tip="closureTip" class="hd-ring" type="button" :style="{ '--ring-fill': hazards.fill }"
                  aria-label="查看本月下发整改单" @click="openDetail('hazards')">
                  <DashboardRingGlint v-if="hazards.issued.length" />
                  <span><strong><DashboardMetricValue :value="hazards.issued.length" /></strong><small>本月下发</small></span>
                </button>
                <div class="hd-legend">
                  <button v-for="state in hazards.byState" :key="state.label"
                    v-chart-tip="{ title: '本月下发整改单', rows: [closureStateTipRow(state)] }" type="button"
                    @click="openDetail('hazards')">
                    <i :style="{ '--legend-color': state.color }"></i><span>{{ state.label }}</span>
                    <b>{{ state.count }} 条</b><em>{{ percent(state.count, hazards.issued.length) }}</em>
                  </button>
                </div>
              </div>
            </SafetyPanel>
          </div>

          <div class="hd-column hd-column-right">
            <SafetyPanel title="本月隐患等级与类别分布" class="hd-metrics-panel hd-hazard-category-panel" @details="openDetail('hazardCategories')">
              <div class="hd-metric-cards" aria-label="本月各等级整改单数量">
                <SafetyHazardGradeCard v-for="level in hazardGradeCards" :key="level.filter"
                  :tone="level.tone" :label="level.label" :total="level.total" :title="level.filter"
                  @click="openDetail('hazardCategories', '', '', level.filter)" />
              </div>
              <DashboardDistributionRing label="本月新增" unit="张" :items="hazardCategoryDistribution"
                wide empty-text="本月暂无新增隐患"
                @select="item => openDetail('hazardCategories', '', '', '', item?.id)" />
            </SafetyPanel>

            <SafetyPanel title="各项目当日危险作业" @details="openDetail('work', 'danger')">
              <div v-if="workLegend.length" class="hd-chart-legend hd-stack-legend" aria-label="作业类型">
                <span v-for="item in workLegend" :key="item.label"><i :style="{ '--hd-series': item.color }"></i>{{ item.label.replace(/作业$/, '') }}</span>
              </div>
              <SafetyBarChart ref="workChartRef" :rows="workChart" unit="条" segment-labels total-label="作业合计"
                tabindex="0" aria-label="当日危险作业项目滚动列表"
                empty-text="今日暂无危险作业填报"
                @select="(row, segment) => openDetail('work', 'danger', row.id, segment?.label)" />
            </SafetyPanel>

            <SafetyPanel title="危大工程管控" class="hd-metrics-panel" @details="openDetail('major')">
              <div class="hd-metric-cards" aria-label="危大工程管控汇总">
                <button v-for="metric in majorMetrics" :key="metric.key" type="button" class="hd-stat hd-metric-card hd-stat-with-icon"
                  :style="{ '--hd-metric-color': metric.color }"
                  @click="openDetail('major')">
                  <span class="hd-stat-icon" aria-hidden="true"><component :is="metric.icon" /></span>
                  <span class="hd-stat-copy">
                    <span>{{ metric.label }}</span>
                    <strong><DashboardMetricValue :value="major[metric.key].length" /><small>{{ metric.unit }}</small></strong>
                  </span>
                </button>
              </div>
              <div v-if="major.projects.length" ref="majorViewport" class="hd-striped-table-frame hd-major-table-frame"
                role="region" tabindex="0" aria-label="危大工程项目列表">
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
                      <th scope="row" class="hd-table-name"><button type="button" @click="openDetail('major', '', row.id)">{{ row.name }}</button></th>
                      <td v-for="metric in majorMetrics" :key="metric.key">
                        <button v-if="row[metric.key]" class="hd-table-count" :class="{ 'is-neutral': metric.key === 'active' }" type="button" :style="{ '--hd-series': metric.color }"
                          :aria-label="row.name + ' ' + metric.label + ' ' + row[metric.key] + ' ' + metric.unit"
                          @click="openDetail('major', '', row.id)">{{ row[metric.key] }}</button>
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

        <ProjectElementsDashboard v-if="hasOpenedProject" v-show="activeSection === 'project'"
          :active="activeSection === 'project'" :today="today" :pin-slots="pinSlots" @hide-tooltip="hideChartTooltip" />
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

