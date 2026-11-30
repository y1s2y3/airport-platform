<script setup>
import { SHOW_HAZARD_SAMPLING } from '../config/hazardSamplingVisibility.js'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { Aim, ArrowLeft, ArrowRight, Clock, FullScreen, Location, Refresh, VideoPause, VideoPlay } from '@element-plus/icons-vue'
import SafetyPanel from './components/SafetyPanel.vue'
import SafetyBarChart from './components/SafetyBarChart.vue'
import SafetyDetailDialog from './components/SafetyDetailDialog.vue'
import headerImage from '../coc/assets/hq/header/header-bg.png'
import aerialImage from './assets/airport-aerial.jpg'
import situationTabs from './assets/situation-tabs.png'
import {
  assessmentPeriods, clockText, dayKey, getAssessmentPreview, getHazardCategoryGroups, getNewHazards,
  getGeneratedInspectionTasks, getSamplingRowsInRange, getWorkGroups, getWorkRows, groupProjects,
  hazardStates, loadDashboard, percent,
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
const canvas = ref(null)
const sectionOrder = ref(sections)
const activeSection = computed(() => sectionOrder.value[1].key)
const scale = ref(1)
const now = ref(new Date())
const today = computed(() => dayKey(now.value))
const data = shallowRef(loadDashboard(today.value))
const hazardScope = ref('安全')
const detail = ref(null)
const assessmentPeriod = ref(assessmentPeriods()[0])
const assessmentGroup = ref('top')
let assessmentChangedAt = 0
const paused = ref(false)
const focusIndex = ref(0)
let focusReturn
let clockTimer
let refreshTimer
let carouselTimer

const clock = computed(() => clockText(now.value))
const canvasStyle = computed(() => ({ width: WIDTH + 'px', height: HEIGHT + 'px', transform: 'scale(' + scale.value + ')' }))
const assessmentRows = computed(() => assessmentPeriod.value ? getAssessmentPreview(assessmentPeriod.value.id) : [])
const assessmentAverage = computed(() => {
  const rows = assessmentRows.value
  if (!rows.length) return null
  return Math.round(rows.reduce((sum, row) => sum + row.points, 0) / rows.length * 10) / 10
})
const assessmentRank = computed(() => {
  const ranked = assessmentRows.value.map((row, index) => ({ ...row, rank: index + 1 }))
  return assessmentGroup.value === 'top' ? ranked.slice(0, 3) : ranked.slice(-3).reverse()
})

const inspection = computed(() => {
  const generated = getGeneratedInspectionTasks(data.value.tasks, 'month', today.value)
  const overdue = data.value.tasks.filter(row => row.overdue)
  const due = data.value.tasks.filter(row => row.dueThisMonth)
  const done = due.filter(row => row.completed).length
  const projects = groupProjects(overdue, data.value.projects).sort((a, b) => b.rows.length - a.rows.length)
  return { generated, overdue, due, done, projects }
})
const overdueChart = computed(() => inspection.value.projects.slice(0, 5).map((group, index) => ({
  id: group.id, label: group.name, rank: index + 1, total: group.rows.length,
  segments: [{ label: '逾期未完成', value: group.rows.length, color: '#ffbc78' }],
})))
const assessmentChart = computed(() => assessmentRank.value.map(row => ({
  id: row.id, label: row.name, rank: row.rank, total: row.points,
  segments: [{ label: '专项得分', value: row.points, color: assessmentGroup.value === 'top' ? '#67d6ff' : '#ffbc78' }],
})))
const hazards = computed(() => {
  const issued = data.value.hazards.filter(row => row.issuedThisMonth)
  const overdue = data.value.hazards.filter(row => row.overdue)
  const byState = hazardStates.map(item => ({ ...item, count: issued.filter(row => row.status === item.label).length }))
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
const sampling = computed(() => {
  const monthStart = today.value.slice(0, 7) + '-01'
  const coverage = getSamplingRowsInRange(data.value.coverage, 'registered', monthStart, today.value)
  const results = getSamplingRowsInRange(data.value.results, 'time', monthStart, today.value)
  const pending = data.value.batches.filter(row => !row.complete)
  return {
    covers: coverage.length,
    covered: coverage.filter(row => row.check).length,
    samples: results.length,
    failed: results.filter(row => row.outcome === '不合格').length,
    monitor: pending.filter(row => row.stage === 'supervisor'),
    review: pending.filter(row => row.stage === 'manager'),
  }
})
const hazardScopes = computed(() => [...new Set(['安全', '质量',
  ...data.value.hazards.filter(row => row.newThisMonth).map(row => row.category || '未填写'),
])])
const newHazards = computed(() => getNewHazards(data.value.hazards, hazardScope.value))
const hazardChart = computed(() => getHazardCategoryGroups(newHazards.value, hazardScope.value))
const workRows = computed(() => getWorkRows(data.value, today.value))
const work = computed(() => getWorkGroups(workRows.value, data.value.projects))
const workChart = computed(() => work.value.groups.map(group => ({
  id: group.id, label: group.name, total: group.total,
  segments: group.counts.map(item => ({
    ...item, short: item.label.replace(/作业$/, ''),
  })),
})))
const major = computed(() => ({
  overdue: data.value.engineering.filter(row => row.overdue),
  active: data.value.engineering.filter(row => row.status === '在施'),
}))
const majorLevels = [
  { label: '其余危大工程', color: '#65cdf1' },
  { label: '超危工程', color: '#ffbc78' },
]
const majorChart = computed(() => groupProjects(major.value.active, data.value.projects)
  .map(group => ({
    id: group.id, label: group.name, total: group.rows.length,
    segments: majorLevels.map((level, index) => ({
      ...level, value: group.rows.filter(row => row.superMajor === Boolean(index)).length,
    })),
  })).sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'zh-CN')))

const spotlight = computed(() => {
  const topics = [
    { label: '整改及验收逾期', unit: '条', tone: 'amber', kind: 'hazards', view: 'overdue', rows: hazards.value.overdue },
    ...(SHOW_HAZARD_SAMPLING ? [{ label: REVIEW_BACKLOG_LABEL, unit: '批', tone: 'cyan', kind: 'sampling', view: 'review', rows: sampling.value.review }] : []),
    { label: '危大工程超期未验收', unit: '项', tone: 'red', kind: 'major', view: 'overdue', rows: major.value.overdue },
    { label: '当日危险作业', unit: '项', tone: 'cyan', kind: 'work', view: 'danger',
      rows: workRows.value },
  ]
  const items = new Map()
  for (const topic of topics) {
    const groups = groupProjects(topic.rows, data.value.projects).sort((a, b) => b.rows.length - a.rows.length)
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
const activePin = computed(() => spotlight.value[focusIndex.value])
const totals = computed(() => [
  { label: '整改及验收逾期', count: hazards.value.overdue.length, unit: '条', tone: 'amber', kind: 'hazards', view: 'overdue' },
  ...(SHOW_HAZARD_SAMPLING ? [{ label: REVIEW_BACKLOG_LABEL, count: sampling.value.review.length, unit: '批', tone: 'cyan', kind: 'sampling', view: 'review' }] : []),
  { label: '危大工程超期未验收', count: major.value.overdue.length, unit: '项', tone: 'red', kind: 'major', view: 'overdue' },
])

watch(spotlight, (next, previous) => {
  const currentId = previous?.[focusIndex.value]?.id
  const newIndex = next.findIndex(point => point.id === currentId)
  focusIndex.value = Math.max(0, newIndex)
})
watch(today, () => {
  assessmentPeriod.value = assessmentPeriods()[0]
  reload()
})

function resize() {
  scale.value = Math.min(window.innerWidth / WIDTH, window.innerHeight / HEIGHT)
}

function reload() {
  data.value = loadDashboard(today.value)
}

function stepFocus(step) {
  const size = spotlight.value.length
  if (size) focusIndex.value = (focusIndex.value + step + size) % size
}

function selectSection(index) {
  if (index === 1) return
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

function selectAssessmentGroup(group) {
  assessmentGroup.value = group
  assessmentChangedAt = Date.now()
}

function openDetail(kind, view, projectId, filter, category) {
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

async function toggleFullScreen() {
  if (document.fullscreenElement) await document.exitFullscreen()
  else await canvas.value.closest('.screen-style-app').requestFullscreen?.()
}

function refreshWhenVisible() {
  if (!document.hidden) {
    now.value = new Date()
    reload()
  }
}

onMounted(() => {
  resize()
  paused.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  window.addEventListener('resize', resize)
  window.addEventListener('storage', refreshWhenVisible)
  document.addEventListener('visibilitychange', refreshWhenVisible)
  clockTimer = window.setInterval(() => { now.value = new Date() }, 1000)
  refreshTimer = window.setInterval(refreshWhenVisible, 60000)
  carouselTimer = window.setInterval(() => {
    if (activeSection.value !== 'safety' || paused.value || detail.value || document.hidden) return
    stepFocus(1)
    if (assessmentRows.value.length > 3 && Date.now() - assessmentChangedAt >= 12000) {
      assessmentGroup.value = assessmentGroup.value === 'top' ? 'bottom' : 'top'
    }
  }, 12000)
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', resize)
  window.removeEventListener('storage', refreshWhenVisible)
  document.removeEventListener('visibilitychange', refreshWhenVisible)
  window.clearInterval(clockTimer)
  window.clearInterval(refreshTimer)
  window.clearInterval(carouselTimer)
})
</script>

<template>
  <main class="screen-style-app">
    <div class="hd-viewport">
      <div ref="canvas" class="hd-canvas" :style="canvasStyle">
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
              <div v-if="activePin?.id === point.id" class="hd-point-card">
                <button type="button" class="hd-point-title" @click="openPin(point)"><Location />{{ point.name }}</button>
                <button v-for="metric in point.metrics" :key="metric.label" type="button" class="hd-point-row"
                  :class="'is-' + metric.tone" @click="openPin(point, metric)">
                  <span>{{ metric.label }}</span><b>{{ metric.count }} {{ metric.unit }}</b>
                </button>
              </div>
            </article>
            <div v-if="!spotlight.length" class="hd-map-empty"><Aim />当前暂无重点事项</div>
          </div>

          <div class="hd-column hd-column-left">
            <SafetyPanel title="巡检执行" class="hd-inspection-panel" @details="openDetail('inspection')">
              <div class="hd-stat-grid hd-stat-grid-three">
                <button class="hd-stat" type="button" @click="openDetail('inspection', 'generated')">
                  <span>本月巡检任务总数</span><strong>{{ inspection.generated.length }}<small>项</small></strong>
                </button>
                <button class="hd-stat is-amber" type="button" @click="openDetail('inspection', 'overdue')">
                  <span>逾期未完成</span><strong>{{ inspection.overdue.length }}<small>项</small></strong>
                </button>
                <button class="hd-stat" type="button" @click="openDetail('inspection', 'month')">
                  <span>本月到期完成率</span>
                  <strong>{{ percent(inspection.done, inspection.due.length) }}</strong>
                  <em>{{ inspection.done }}/{{ inspection.due.length }} 项</em>
                </button>
              </div>
              <div class="hd-chart-caption"><b>逾期巡检项目 TOP 5</b><span>截至今日</span></div>
              <SafetyBarChart :rows="overdueChart" unit="项" empty-text="暂无逾期巡检任务"
                @select="row => openDetail('inspection', 'overdue', row.id)" />
            </SafetyPanel>

            <SafetyPanel title="巡检隐患闭环" @details="openDetail('hazards')">
              <div class="hd-closure-summary">
                <button class="hd-stat is-amber" type="button" @click="openDetail('hazards', 'overdue')">
                  <span>整改及验收逾期</span><strong>{{ hazards.overdue.length }}<small>条</small></strong>
                </button>
              </div>
              <div class="hd-ring-row">
                <button class="hd-ring" type="button" :style="{ '--ring-fill': hazards.fill }"
                  aria-label="查看本月下发整改单" @click="openDetail('hazards', 'month')">
                  <span><strong>{{ hazards.issued.length }}</strong><small>本月下发</small></span>
                </button>
                <div class="hd-legend">
                  <button v-for="state in hazards.byState" :key="state.label" type="button"
                    @click="openDetail('hazards', 'month', '', state.label)">
                    <i :style="{ '--legend-color': state.color }"></i><span>{{ state.label }}</span>
                    <b>{{ state.count }} 条</b><em>{{ percent(state.count, hazards.issued.length) }}</em>
                  </button>
                </div>
              </div>
            </SafetyPanel>

            <SafetyPanel title="本月新增隐患分类" @details="openDetail('hazardCategories', hazardScope)">
              <div class="hd-chart-caption">
                <div class="hd-tabs hd-compact-tabs" aria-label="隐患巡检分类">
                  <button v-for="scope in hazardScopes" :key="scope" type="button"
                    :aria-pressed="hazardScope === scope" @click="hazardScope = scope">{{ scope }}</button>
                </div>
                <span>本月登记 <b>{{ newHazards.length }}</b> 条</span>
              </div>
              <div v-if="hazardChart.levels.length" class="hd-chart-legend" aria-label="隐患等级图例">
                <span v-for="level in hazardChart.levels" :key="level.label"><i :style="{ background: level.color }"></i>{{ level.label }}</span>
              </div>
              <SafetyBarChart :key="hazardScope" :rows="hazardChart.groups" :page-size="5" unit="条" empty-text="本月暂无新增隐患"
                @select="(row, segment) => openDetail('hazardCategories', hazardScope, '', segment?.label, row.id)" />
            </SafetyPanel>
          </div>

          <div class="hd-column hd-column-right">
            <SafetyPanel title="各项目当日危险作业" @details="openDetail('work', 'danger')">
              <div class="hd-chart-caption"><b>{{ workRows.length }} 条 · {{ work.groups.length }} 个项目</b><span>{{ today }}</span></div>
              <SafetyBarChart :rows="workChart" :page-size="4" unit="条" counts empty-text="今日暂无危险作业填报"
                @select="(row, segment) => openDetail('work', 'danger', row.id, segment?.label)" />
            </SafetyPanel>

            <SafetyPanel title="危大工程管控" @details="openDetail('major', 'active')">
              <div class="hd-chart-caption"><b>在施危大工程分布</b><span>在施 {{ major.active.length }} 项</span></div>
              <div v-if="majorChart.length" class="hd-chart-legend" aria-label="危大工程图例">
                <span v-for="level in majorLevels" :key="level.label"><i :style="{ background: level.color }"></i>{{ level.label }}</span>
              </div>
              <SafetyBarChart :rows="majorChart" :page-size="5" unit="项" empty-text="暂无在施危大工程"
                @select="(row, segment) => openDetail('major', 'active', row.id, segment?.label)" />
            </SafetyPanel>

            <SafetyPanel title="月度巡检专项考核" @details="openDetail('assessment')">
              <div class="hd-assessment-banner">
                <Clock /><div><strong>{{ assessmentPeriod?.label || '—' }}</strong></div>
                <div class="hd-assessment-status"><span>平均分</span><strong>{{ assessmentAverage ?? '—' }}<small v-if="assessmentAverage !== null"> 分</small></strong></div>
              </div>
              <div class="hd-rank-heading">
                <div class="hd-tabs hd-compact-tabs" aria-label="排名分组">
                  <button type="button" :aria-pressed="assessmentGroup === 'top'" @click="selectAssessmentGroup('top')">前三</button>
                  <button type="button" :aria-pressed="assessmentGroup === 'bottom'" @click="selectAssessmentGroup('bottom')">后三</button>
                </div>
                <span>演示数据 · 百分制</span>
              </div>
              <SafetyBarChart :rows="assessmentChart" :maximum="100" unit="分" empty-text="暂无考核数据"
                @select="row => openDetail('assessment', '', row.id)" />
            </SafetyPanel>
          </div>

          <div class="hd-map-toolbar">
            <span><Location />机场航拍 · 项目点位示意</span>
            <div class="hd-map-controls">
              <button type="button" aria-label="上一个重点项目" :disabled="spotlight.length < 2" @click="stepFocus(-1)"><ArrowLeft /></button>
              <button type="button" :aria-label="paused ? '播放项目轮播' : '暂停项目轮播'"
                :disabled="spotlight.length < 2 && assessmentRows.length <= 3"
                @click="paused = !paused"><component :is="paused ? VideoPlay : VideoPause" /></button>
              <button type="button" aria-label="下一个重点项目" :disabled="spotlight.length < 2" @click="stepFocus(1)"><ArrowRight /></button>
              <button type="button" aria-label="刷新台账" @click="reload"><Refresh /></button>
              <button type="button" aria-label="切换全屏" @click="toggleFullScreen"><FullScreen /></button>
            </div>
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
    <SafetyDetailDialog v-if="detail" :request="detail" :data="data" :today="today"
      @close="closeDetail" />
  </main>
</template>
