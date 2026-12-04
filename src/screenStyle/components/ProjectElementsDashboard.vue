<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowRight, OfficeBuilding, Suitcase, Tools } from '@element-plus/icons-vue'
import SafetyPanel from './SafetyPanel.vue'
import SafetyBarChart from './SafetyBarChart.vue'
import DashboardMetricValue from './DashboardMetricValue.vue'
import ProjectMonitorMetricCard from './ProjectMonitorMetricCard.vue'
import ProjectVideoMetricStrip from './ProjectVideoMetricStrip.vue'
import DashboardDistributionRing from './DashboardDistributionRing.vue'
import ProjectElementsDetail from './ProjectElementsDetail.vue'
import alertEmblem from '../assets/figma/project-alerts/emblem.png'
import alertEmblemSymbol from '../assets/figma/project-alerts/emblem-symbol.svg'
import alertPendingMark from '../assets/figma/project-alerts/pending-mark.svg'
import { VIDEO_DEVICE_CHANGE_EVENT } from '../../coc/utils/videoDeviceLedgerStorage.js'
import { vChartTip } from '../chartTooltip.js'
import { dayKey } from '../dashboardData.js'
import { canAnimateDashboard, provideDashboardCountProgress, scrollDashboardList, useDashboardPointRotation } from '../dashboardMotion.js'
import {
  alertLevelTone, getAiDistribution, getProjectAlerts, getProjectElements, hazardTypes, machineTypes, metricDisplay, metricValue,
  peopleMetrics, projectRows,
} from '../projectElementsData.js'
import '../styles/project-elements.css'

const props = defineProps({
  active: Boolean,
  today: { type: String, required: true },
  pinSlots: { type: Array, required: true },
})
const emit = defineEmits(['hide-tooltip'])
const videoRevision = ref(0)
const activePin = ref('')
const projectMap = ref(null)
const detail = ref(null)
let focusReturn

provideDashboardCountProgress(() => props.active && !detail.value)

const projects = computed(() => {
  // Re-read the workbench ledgers when returning to this tab or when the video ledger changes.
  void props.active
  void videoRevision.value
  return getProjectElements(props.today)
})
const projectSummaryRows = computed(() => [...projects.value].sort((a, b) =>
  Number(b.stage === '在建') - Number(a.stage === '在建')))
const projectCards = computed(() => [
  { id: 'total', label: '项目总数', icon: OfficeBuilding, value: projects.value.length, unit: '个' },
  { id: 'inProgress', label: '在建项目数', icon: Tools, value: projects.value.filter(project => project.stage === '在建').length, unit: '个', stage: '在建' },
  { id: 'subcontracts', label: '分包单位数', icon: Suitcase, value: projects.value.reduce((total, project) => total + project.subcontracts.length, 0), unit: '家' },
])
const aiDistribution = computed(() => getAiDistribution(projects.value))
const projectAlerts = computed(() => getProjectAlerts(projects.value))
const todayAlerts = computed(() => projectAlerts.value.filter(row => dayKey(row.time) === props.today))
const pendingAlerts = computed(() => projectAlerts.value.filter(row => row.status === '未处置'))
const pendingPreview = computed(() => {
  const previewTypes = ['塔吊', '升降机', 'formwork', '桩基机械', '烟火预警']
  const rows = pendingAlerts.value
  const highlighted = previewTypes
    .map(type => rows.find(row => (row.type || row.alertType) === type))
    .filter(Boolean)
  return [...highlighted, ...rows.filter(row => !highlighted.includes(row))].slice(0, previewTypes.length)
})
const videoMetrics = computed(() => [
  { id: 'videoTotal', label: '监控点', unit: '路', value: metricValue(projects.value, 'video', 'videoTotal') ?? 0 },
  { id: 'videoOnline', label: '在线', unit: '路', value: metricValue(projects.value, 'video', 'videoOnline') ?? 0 },
  { id: 'aiWeek', label: '本周AI预警', unit: '条', value: metricValue(projects.value, 'video', 'aiWeek'), title: '本周 AI 预警' },
])

function aiDetail(item) {
  openDetail('video', 'aiWeek', { aiLabel: item?.label, aiTypes: item?.types })
}
function openDetail(section, metric, options = {}) {
  emit('hide-tooltip')
  focusReturn = document.activeElement
  detail.value = { section, metric, ...options }
}
function closeDetail() {
  detail.value = null
  holdProjectPoint()
  nextTick(() => focusReturn?.isConnected && focusReturn.focus({ preventScroll: true }))
}
function cardValue(metric) {
  return metricDisplay(metricValue(projects.value, 'people', metric.id), metric.unit === '%' ? '%' : '').replace('%', '')
}

const pinnedProjects = computed(() => projects.value.slice(0, props.pinSlots.length))
const activeProject = computed(() =>
  pinnedProjects.value.find(project => project.id === activePin.value) ?? pinnedProjects.value[0])
const pointMetrics = computed(() => {
  const project = activeProject.value
  if (!project) return []

  const machinePending = projectRows(project, 'machine', 'pending')
  const majorPending = projectRows(project, 'major', 'pending')
  return [
    {
      section: 'people', metric: 'onSite', label: '在场人数', unit: '人',
      count: project.onSite.length,
    },
    {
      section: 'video', metric: 'aiWeek', label: '本周 AI 预警', unit: '条',
      count: project.aiWeek.length,
    },
    {
      section: 'machine', metric: 'pending', label: '机械设备未处置预警', unit: '条',
      count: machinePending.length,
      tone: pendingTone(machinePending, 'severity'),
    },
    {
      section: 'major', metric: 'pending', label: '危大工程未处置预警', unit: '条',
      count: majorPending.length,
      tone: pendingTone(majorPending, 'level'),
    },
  ]
})
function pendingTone(rows, levelKey) {
  if (rows.some(row => row[levelKey] === '重大预警')) return 'is-red'
  return rows.length ? 'is-amber' : ''
}
function selectProjectPoint(project) {
  activePin.value = project.id
  holdProjectPoint()
}
const holdProjectPoint = useDashboardPointRotation(projectMap, () => !props.active || detail.value, () => {
  const points = pinnedProjects.value
  if (points.length < 2) return
  const index = points.indexOf(activeProject.value)
  activePin.value = points[(index + 1) % points.length].id
})
const majorDeviceRows = computed(() => projects.value.map(project => {
  const segments = hazardTypes.map(type => ({
    ...type, value: projectRows(project, 'major', 'configured', { type: type.id }).length,
  }))
  return {
    id: project.id, label: project.name, segments,
    total: segments.reduce((total, segment) => total + segment.value, 0),
  }
}).sort((a, b) => b.total - a.total))
const majorDeviceTotal = computed(() => projects.value.reduce((total, project) => total + project.majorDevices.length, 0))
const majorOnlineCount = computed(() => projects.value.reduce(
  (total, project) => total + project.majorDevices.filter(device => device.status === '在线').length, 0))
const majorTodayAlerts = computed(() => projects.value.reduce(
  (total, project) => total + projectRows(project, 'major', 'newAlerts', { today: props.today }).length, 0))
const majorPendingTotal = computed(() => projects.value.reduce(
  (total, project) => total + projectRows(project, 'major', 'pending').length, 0))
const machineRows = computed(() => {
  return projects.value.map(project => {
    const segments = machineTypes.map(type => ({
      ...type, count: projectRows(project, 'machine', 'configured', { type: type.id }).length,
    }))
    const devices = projectRows(project, 'machine', 'configured').length
    const alerts = projectRows(project, 'machine', 'newAlerts', { today: props.today }).length
    const pending = projectRows(project, 'machine', 'pending')
    return { project, segments, devices, alerts, pending: pending.length }
  }).filter(row => row.devices > 0).sort((a, b) => b.pending - a.pending || b.devices - a.devices)
})
const machineOnlineCount = computed(() => projects.value.reduce((total, project) =>
  total + project.machineDevices.filter(device => device.status === '在线').length, 0))
const machineDeviceTotal = computed(() => projects.value.reduce((total, project) => total + project.machineDevices.length, 0))
const machineTodayAlerts = computed(() => metricValue(projects.value, 'machine', 'newAlerts', { today: props.today }))
const machinePendingTotal = computed(() => metricValue(projects.value, 'machine', 'pending'))
const machineAxisStep = computed(() => Math.max(1, Math.ceil(Math.max(0, ...machineRows.value.map(row => row.devices)) / 3)))
const machineAxisMax = computed(() => machineAxisStep.value * 3)
const machineTicks = computed(() => [machineAxisMax.value, machineAxisStep.value * 2, machineAxisStep.value, 0])
const machineCountTip = row => ({
  title: row.project.name,
  rows: [
    { label: '已接入设备配置', value: row.devices + ' 台' },
    ...row.segments.filter(type => type.count).map(type => ({ label: type.label, value: type.count + ' 台', color: type.color })),
    { label: '今日新增 / 未处置', value: row.alerts + ' / ' + row.pending + ' 条' },
  ],
})

function refreshVideo() { videoRevision.value++ }
const machineViewport = ref(null)
const majorChartRef = ref(null)
const projectsViewport = ref(null)
const alertsViewport = ref(null)
let chartTimer
/** 横向滑动展示更多项目，悬停或聚焦时暂停。 */
function scrollProjectChart(list) {
  if (!list || list.matches(':hover, :focus-within')) return
  const columns = list.children
  if (columns.length < 2) return
  const step = columns[1].offsetLeft - columns[0].offsetLeft
  const last = list.scrollWidth - list.clientWidth
  if (step <= 0 || last <= 0) return
  if (list.scrollLeft >= last - 1) {
    list.scrollLeft = 0
    return
  }
  const next = (Math.round(list.scrollLeft / step) + 1) * step
  list.scrollTo({ left: Math.min(next, last), behavior: 'smooth' })
}
onMounted(() => {
  window.addEventListener(VIDEO_DEVICE_CHANGE_EVENT, refreshVideo)
  window.addEventListener('storage', refreshVideo)
  chartTimer = setInterval(() => {
    if (!props.active || detail.value || !canAnimateDashboard()) return
    scrollProjectChart(machineViewport.value)
    scrollDashboardList(majorChartRef.value?.viewport, '.hd-chart-row')
    scrollDashboardList(projectsViewport.value, 'tbody tr')
    scrollDashboardList(alertsViewport.value, '.hd-alert-timeline-item')
  }, 4000)
})
onBeforeUnmount(() => {
  window.removeEventListener(VIDEO_DEVICE_CHANGE_EVENT, refreshVideo)
  window.removeEventListener('storage', refreshVideo)
  clearInterval(chartTimer)
})
</script>

<template>
  <section id="hd-view-project" class="hd-dashboard" role="tabpanel" aria-labelledby="hd-tab-project">
    <div ref="projectMap" class="hd-map" aria-label="机场航拍和项目示意点位">
      <article v-for="(project, index) in pinnedProjects" :key="project.id" class="hd-map-point"
        :class="{ 'is-active': activeProject?.id === project.id, 'is-right': pinSlots[index].x > 53 }"
        :style="{ left: pinSlots[index].x + '%', top: pinSlots[index].y + '%' }">
        <button class="hd-pin" type="button" :aria-label="'定位' + project.name" :aria-pressed="activeProject?.id === project.id"
          @click="selectProjectPoint(project)"><i></i></button>
        <div v-if="activeProject?.id === project.id" class="hd-point-card hd-project-point-card" data-tone="blue">
          <button class="hd-point-title" type="button" :title="project.name + ' · ' + project.stage"
            :aria-label="'查看' + project.name + '项目概况，阶段：' + project.stage"
            @click="openDetail('projects', '', { projectId: project.id })">
            <span class="hd-project-point-name">{{ project.name }}</span>
            <span class="hd-project-point-stage">{{ project.stage }}</span>
          </button>
          <button v-for="item in pointMetrics" :key="item.section" class="hd-point-row" :class="item.tone" type="button"
            @click="openDetail(item.section, item.metric, { projectId: project.id })">
            <span>{{ item.label }}</span>
            <b>{{ metricDisplay(item.count, item.unit) }}</b>
            <ArrowRight aria-hidden="true" />
          </button>
        </div>
      </article>
    </div>

    <div class="hd-column hd-column-left">
      <SafetyPanel title="项目概况" class="hd-project-summary-panel" @details="openDetail('projects')">
        <div class="hd-stat-grid hd-stat-grid-three hd-project-summary-cards" role="group" aria-label="项目概况指标">
          <button v-for="item in projectCards" :key="item.id" class="hd-stat" type="button"
            @click="openDetail('projects', item.id, { stage: item.stage })">
            <span class="hd-project-summary-icon" aria-hidden="true"><component :is="item.icon" /></span>
            <span class="hd-project-summary-copy">
              <span>{{ item.label }}</span>
              <strong><DashboardMetricValue :value="item.value" /><small>{{ item.unit }}</small></strong>
            </span>
          </button>
        </div>
        <div v-if="projectSummaryRows.length" ref="projectsViewport" class="hd-project-list-viewport"
          role="region" tabindex="0" aria-label="项目概况滚动列表">
          <table class="hd-project-screen-table hd-project-summary-table" aria-label="项目概况">
            <thead><tr>
              <th scope="col">项目简称</th><th scope="col">状态</th><th scope="col">总投资（万元）</th>
              <th scope="col">项目经理</th><th scope="col">分包单位数</th>
            </tr></thead>
            <tbody>
              <tr v-for="project in projectSummaryRows" :key="project.id">
                <td><button class="hd-text-button" type="button" :title="project.fullName"
                  @click="openDetail('projects', '', { projectId: project.id })">{{ project.name }}</button></td>
                <td><span class="hd-project-stage-cell" :class="{ 'is-current': project.stage === '在建' }">{{ project.stage }}</span></td>
                <td class="hd-project-summary-amount">{{ project.investment }}</td>
                <td :title="project.manager">{{ project.manager || '—' }}</td>
                <td><button class="hd-text-button" type="button" :aria-label="project.name + '分包单位数'"
                  @click="openDetail('projects', 'subcontracts', { projectId: project.id })">{{ project.subcontracts.length }}</button></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-else class="hd-chart-empty">暂无项目数据</div>
      </SafetyPanel>
      <SafetyPanel title="人员实名制" class="hd-project-people" @details="openDetail('people', 'attendance', { fullRoster: true })">
        <div class="hd-stat-grid hd-stat-grid-three hd-project-people-cards">
          <button v-for="(metric, index) in peopleMetrics" :key="metric.id" class="hd-stat"
            :class="{ 'is-amber': index > 2 }" type="button" @click="openDetail('people', metric.id)">
            <span>{{ metric.label }}</span>
            <strong><DashboardMetricValue :value="cardValue(metric)" /><small v-if="cardValue(metric) !== '—'">{{ metric.unit }}</small></strong>
          </button>
        </div>
      </SafetyPanel>
      <SafetyPanel title="AI视频预警统计" class="hd-project-video" @details="openDetail('video', 'videoTotal')">
        <ProjectVideoMetricStrip :metrics="videoMetrics" @activate="openDetail('video', $event)" />
        <DashboardDistributionRing label="本周预警" unit="条" :items="aiDistribution" empty-text="本周暂无预警" @select="aiDetail" />
      </SafetyPanel>
    </div>

    <div class="hd-column hd-column-right">
      <SafetyPanel title="危大工程监测设备" class="hd-project-major" @details="openDetail('major', 'configured')">
        <div class="hd-monitor-metric-row" role="group" aria-label="危大工程监测设备指标">
          <ProjectMonitorMetricCard variant="monitor" label="在线数 / 总数" :value="majorOnlineCount"
            :suffix="'/ ' + majorDeviceTotal + ' 台'" @activate="openDetail('major', 'online')" />
          <ProjectMonitorMetricCard variant="monitor-alert" label="今日预警数" :value="majorTodayAlerts"
            suffix="条" @activate="openDetail('major', 'newAlerts')" />
          <ProjectMonitorMetricCard variant="monitor-alert" label="待处置预警" :value="majorPendingTotal"
            suffix="条" pending @activate="openDetail('major', 'pending')" />
        </div>
        <div class="hd-chart-legend hd-stack-legend" aria-label="危大监测设备类型">
          <button v-for="type in hazardTypes" :key="type.id" type="button"
            @click="openDetail('major', 'configured', { type: type.id })">
            <i :style="{ '--hd-series': type.color }" aria-hidden="true"></i>{{ type.label }}
          </button>
        </div>
        <SafetyBarChart ref="majorChartRef" :rows="majorDeviceRows" unit="台" segment-labels total-label="设备配置合计"
          show-zero-counts role="region" tabindex="0" aria-label="各项目危大工程监测设备配置"
          empty-text="暂无项目设备配置"
          @select="(row, segment) => openDetail('major', 'configured', { projectId: row.id, type: segment?.id })" />
      </SafetyPanel>
      <SafetyPanel title="机械设备监测" class="hd-project-machine" @details="openDetail('machine', 'configured')">
        <div class="hd-monitor-metric-row" role="group" aria-label="机械设备指标">
          <ProjectMonitorMetricCard variant="crane" label="在线数 / 总数" :value="machineOnlineCount"
            :suffix="'/ ' + machineDeviceTotal + ' 台'" @activate="openDetail('machine', 'online')" />
          <ProjectMonitorMetricCard variant="crane-alert" label="今日预警数" :value="machineTodayAlerts"
            suffix="条" @activate="openDetail('machine', 'newAlerts')" />
          <ProjectMonitorMetricCard variant="crane-alert" label="待处置预警" :value="machinePendingTotal"
            suffix="条" pending @activate="openDetail('machine', 'pending')" />
        </div>
        <div class="hd-project-machine-legend" aria-label="设备类型">
          <button v-for="type in machineTypes" :key="type.id" type="button"
            :aria-label="type.id"
            @click="openDetail('machine', 'configured', { type: type.id })">
            <i :style="{ background: type.color }" aria-hidden="true"></i>{{ type.label }}
          </button>
        </div>
        <div v-if="machineRows.length" class="hd-project-machine-chart" aria-label="各项目设备配置与告警">
          <div class="hd-project-machine-axis" aria-hidden="true">
            <span v-for="tick in machineTicks" :key="tick">{{ tick }}</span>
          </div>
          <div ref="machineViewport" class="hd-project-machine-viewport" role="region" tabindex="0" aria-label="各项目设备配置滚动列表"
            :style="{ '--hd-machine-cols': Math.min(4, Math.max(1, machineRows.length)) }">
            <div v-for="row in machineRows" :key="row.project.id" class="hd-hazard-column hd-project-machine-column">
              <div v-chart-tip="machineCountTip(row)" class="hd-hazard-plot">
                <div class="hd-hazard-stack"
                  :style="{ height: row.devices / machineAxisMax * 100 + '%', '--hd-cap-color': row.segments.filter(item => item.count).at(-1)?.color }">
                  <button class="hd-hazard-stack-total hd-project-count-button" type="button"
                    :aria-label="row.project.name + ' 设备配置 ' + row.devices + ' 台'"
                    @click="openDetail('machine', 'configured', { projectId: row.project.id })">{{ row.devices }}</button>
                  <button v-for="segment in row.segments.filter(item => item.count)" :key="segment.label"
                    class="hd-hazard-segment" type="button"
                    :aria-label="row.project.name + ' ' + segment.label + ' ' + segment.count + ' 台'"
                    :style="{ '--hd-series': segment.color, flexGrow: segment.count }"
                    @click="openDetail('machine', 'configured', { projectId: row.project.id, type: segment.id })"></button>
                </div>
              </div>
              <button class="hd-hazard-column-label" type="button" :title="row.project.name"
                @click="openDetail('machine', 'configured', { projectId: row.project.id })">{{ row.project.name }}</button>
            </div>
          </div>
        </div>
        <div v-else class="hd-chart-empty">暂无项目设备配置</div>
      </SafetyPanel>
      <SafetyPanel title="告警信息" class="hd-project-pending" @details="openDetail('alerts')">
        <div class="hd-alert-summary" role="group" aria-label="告警统计">
          <div class="hd-alert-emblem" aria-hidden="true">
            <img :src="alertEmblem" alt="">
            <img class="hd-alert-emblem-symbol" :src="alertEmblemSymbol" alt="">
          </div>
          <button class="hd-alert-counter" type="button" @click="openDetail('alerts', 'today')">
            <span>今日告警</span>
            <strong><DashboardMetricValue :value="todayAlerts.length" /><small>条</small></strong>
          </button>
          <button class="hd-alert-counter is-pending" type="button" @click="openDetail('alerts')">
            <span>当前待处置告警</span>
            <strong><DashboardMetricValue :value="pendingAlerts.length" /><small>条</small></strong>
          </button>
        </div>
        <div v-if="pendingPreview.length" ref="alertsViewport" class="hd-project-list-viewport hd-alert-timeline" role="region"
          tabindex="0" aria-label="当前待处置告警时间线">
          <ol>
            <li v-for="row in pendingPreview" :key="row.id" class="hd-alert-timeline-item" :data-alert-type="row.alertType">
              <time :datetime="row.time?.replace(' ', 'T')">{{ row.time?.replace(/^(\d{4})-(\d{2})-(\d{2})/, '$1年$2月$3日') || '时间未记录' }}</time>
              <button type="button" class="hd-alert-entry" :class="'is-' + alertLevelTone(row.level)"
                :title="[row.project, row.device, row.description || row.summary, row.level].filter(Boolean).join(' · ')"
                @click="openDetail('alerts', '', { alertId: row.id })">
                <span class="hd-alert-entry-head">
                  <span class="hd-alert-entry-device"><img :src="alertPendingMark" alt=""><b>{{ row.device || '设备未登记' }}</b></span>
                  <span class="hd-project-alert-level" :class="'is-' + alertLevelTone(row.level)">{{ row.level || '未分级' }}</span>
                </span>
                <span class="hd-alert-entry-content">
                  <span class="hd-alert-entry-project">{{ row.project }}</span>
                  <span class="hd-alert-entry-summary">{{ row.summary }}</span>
                </span>
              </button>
            </li>
          </ol>
        </div>
        <div v-else class="hd-chart-empty">暂无待处置告警</div>
      </SafetyPanel>
    </div>
    <ProjectElementsDetail v-if="detail" :request="detail" :projects="projects"
      :alerts="detail.section !== 'alerts' ? projectAlerts : detail.metric === 'today' ? todayAlerts : pendingAlerts"
      :today="today" @close="closeDetail" />
  </section>
</template>
