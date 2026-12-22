<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Close, OfficeBuilding, Suitcase, Tools, VideoCamera } from '@element-plus/icons-vue'
import SafetyPanel from './SafetyPanel.vue'
import SafetyBarChart from './SafetyBarChart.vue'
import DashboardStackedColumns from './DashboardStackedColumns.vue'
import DashboardMetricValue from './DashboardMetricValue.vue'
import ProjectMonitorMetricCard from './ProjectMonitorMetricCard.vue'
import ProjectVideoMetricStrip from './ProjectVideoMetricStrip.vue'
import DashboardDistributionRing from './DashboardDistributionRing.vue'
import ProjectElementsDetail from './ProjectElementsDetail.vue'
import ProjectMapDevicePopup from './ProjectMapDevicePopup.vue'
import ProjectMapCameraPopup from './ProjectMapCameraPopup.vue'
import ProjectMapAccessPopup from './ProjectMapAccessPopup.vue'
import ProjectMapCallout from './ProjectMapCallout.vue'
import AirportBimScene from './AirportBimScene.vue'
import ProjectBimLayerMenu from './ProjectBimLayerMenu.vue'
import alertEmblem from '../assets/figma/project-alerts/emblem.png'
import alertEmblemSymbol from '../assets/figma/project-alerts/emblem-symbol.svg'
import alertPendingMark from '../assets/figma/project-alerts/pending-mark.svg'
import { VIDEO_DEVICE_CHANGE_EVENT } from '../../coc/utils/videoDeviceLedgerStorage.js'
import { formatTotalInvestment, getProjectDetail } from '../../mock/projectBasicInfo.js'
import { dayKey } from '../dashboardData.js'
import { airportDeviceAnchors, airportEquipmentAnchor, airportHomeView, airportProjectSite, airportProjection, airportViewportFraming, airportViewSize, airportZoom } from '../airportBimModel.js'
import { projectMapLayers } from '../projectMapMonitor.js'
import { getMapAccessDevices } from '../projectMapAccess.js'
import { pitDeviceIndicators } from '../pitDeviceMonitor.js'
import { canAnimateDashboard, provideDashboardCountProgress, scrollDashboardList } from '../dashboardMotion.js'
import {
  alertLevelTone, getAiDistribution, getProjectAlerts, getProjectElements, getProjectMapCameras, hazardTypes, machineTypes, metricDisplay, metricValue,
  peopleMetrics, projectRows,
} from '../projectElementsData.js'
import '../styles/project-elements.css'

const props = defineProps({
  active: Boolean,
  today: { type: String, required: true },
  viewport: { type: Object, required: true },
})
const emit = defineEmits(['hide-tooltip'])
const videoRevision = ref(0)
const modelView = ref({ ...airportHomeView })
const mapMode = ref('')
const selectedPointId = ref('')
const selectedDevicePointId = ref('')
const projectPopupClose = ref(null)
const detail = ref(null)
let focusReturn
let pointTrigger
let viewBeforeSelection
let modelFlight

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
  closeMapPopup(false)
  focusReturn = document.activeElement
  detail.value = { section, metric, ...options }
}
function closeDetail() {
  detail.value = null
  nextTick(() => focusReturn?.isConnected && focusReturn.focus({ preventScroll: true }))
}
function cardValue(metric) {
  return metricDisplay(metricValue(projects.value, 'people', metric.id), metric.unit === '%' ? '%' : '').replace('%', '')
}

const projectPoints = computed(() => projects.value.map((project, index) => ({
  ...project, modelSite: airportProjectSite(project.id, index),
})))
const isMapFocused = computed(() => Boolean(mapMode.value || selectedPointId.value))
const modelFraming = computed(() => airportViewportFraming(props.viewport))
const modelProjection = computed(() => airportProjection(modelView.value, modelFraming.value))
function mapPosition(anchor) {
  const { x, y } = modelProjection.value(anchor)
  return { x: x / airportViewSize.width * 100, y: y / airportViewSize.height * 100, flipped: x > 1270, below: y < 135 }
}
function deviceMarkerStyle(anchor) {
  const { x, y } = mapPosition(anchor)
  const style = { left: x + '%', top: y + '%', '--device-marker-color': mapLayer.value.color }
  if (mapLayer.value.id === 'pit') style['--device-dot-size'] = Math.min(16, 6 * modelView.value.zoom) + 'px'
  return style
}
function setModelView(view) {
  cancelAnimationFrame(modelFlight)
  modelFlight = null
  modelView.value = view
}
function flyModelTo(view) {
  const start = modelView.value
  setModelView(start)
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !props.active) {
    setModelView(view)
    return
  }
  const startedAt = performance.now()
  const interpolate = (a, b, t) => a + (b - a) * t
  function tick(now) {
    const progress = Math.min((now - startedAt) / 400, 1)
    const t = 1 - (1 - progress) ** 3
    modelView.value = {
      yaw: interpolate(start.yaw, view.yaw, t),
      pitch: interpolate(start.pitch, view.pitch, t),
      zoom: interpolate(start.zoom, view.zoom, t),
      target: start.target.map((coordinate, axis) => interpolate(coordinate, view.target[axis], t)),
    }
    modelFlight = progress < 1 ? requestAnimationFrame(tick) : null
  }
  modelFlight = requestAnimationFrame(tick)
}
function focusModelAt(target, sceneScale) {
  viewBeforeSelection ||= modelView.value
  const zoom = airportZoom(Math.max(modelView.value.zoom, sceneScale / modelFraming.value))
  flyModelTo({ ...modelView.value, target, zoom })
}
function zoomModelWithWheel(event) {
  if (!event.target.closest?.('.airport-bim-canvas, .airport-bim-controls, .hd-map-callout, .hd-project-device-dot')) return
  if (!event.deltaY) return
  event.preventDefault()
  const delta = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1)
  const factor = Math.exp(-Math.max(-160, Math.min(160, delta)) * .002)
  setModelView({ ...modelView.value, zoom: airportZoom(modelView.value.zoom * factor) })
}
const mapLayer = computed(() => projectMapLayers.find(layer => layer.id === mapMode.value) || null)
const projectDeviceAreas = computed(() => {
  const layer = mapLayer.value
  if (!layer?.deviceDots) return []
  return projectPoints.value.flatMap(project => {
    const devices = layer.access ? getMapAccessDevices(project.id, layer.access)
      : (layer.major ? project.majorDevices : project.machineDevices).filter(device => device.type === layer.id &&
        (layer.id !== 'pit' || (device.pointId && pitDeviceIndicators(device).length)))
    if (!devices.length) return []
    const anchors = airportDeviceAnchors(project.modelSite, devices.length)
    const points = devices.map((device, index) => ({
      id: project.id + ':' + device.id, project, device, anchor: anchors[index], name: device.pointName || device.name,
      status: device.status,
      label: [project.name, device.pointName, device.name, device.status].filter(Boolean).join(' · '),
    }))
    return [{ project, points }]
  })
})
const deviceAreas = computed(() => {
  const layer = mapLayer.value
  if (!layer || layer.id === 'overview') return []
  if (layer.deviceDots) return projectDeviceAreas.value
  const spread = layer.major || layer.camera
  const areas = projectPoints.value.flatMap(project => {
    const devices = layer.camera ? getProjectMapCameras(project)
      : (layer.major ? project.majorDevices : project.machineDevices).filter(device => device.type === layer.id)
    if (!devices.length) return []
    const [x, y, z] = airportEquipmentAnchor(project.modelSite, layer.id)
    const displayed = spread ? devices.slice(0, 1) : devices
    const points = displayed.map((device, index) => {
      const name = layer.camera ? device.deviceName : (device.pointName || device.deviceNo || device.name)
      const status = layer.camera ? device.deviceStatus : device.status
      const number = layer.camera ? device.deviceId : device.pointName || device.deviceNo || device.number
      return {
        id: project.id + ':' + device.id, project, device,
        name, status,
        label: [project.name, name, number, status].filter(Boolean).join(' · '),
        anchor: [x, y, z + (index - (displayed.length - 1) / 2) * 22],
      }
    })
    return [{ project, points }]
  })
  // 高支模和 AI 摄像头保留原有的示例点位数量。
  return spread ? areas.slice(0, 5) : areas
})
const devicePoints = computed(() => deviceAreas.value.flatMap(area => area.points))
const selectedDevicePoint = computed(() => devicePoints.value.find(point => point.id === selectedDevicePointId.value))
const modelEquipment = computed(() => devicePoints.value
  .filter(point => !mapLayer.value?.deviceDots || point.id === selectedDevicePointId.value)
  .map(point => ({ type: mapMode.value, anchor: point.anchor, selected: point.id === selectedDevicePointId.value })))
const devicePopupId = computed(() => {
  if (mapLayer.value?.camera) return 'hd-project-camera-popup'
  if (mapLayer.value?.access) return 'hd-project-access-popup'
  return 'hd-project-device-popup'
})
const selectedPoint = computed(() => projects.value.find(project => project.id === selectedPointId.value))
const selectedPointProfile = computed(() => selectedPoint.value ? getProjectDetail(selectedPoint.value.id) : null)
const pointFields = computed(() => {
  const project = selectedPointProfile.value
  if (!project) return []
  const investment = formatTotalInvestment(project.totalInvestment)
  const area = project.buildingTotalArea
  return [
    ['项目状态', selectedPoint.value.stage], ['项目编码', project.projectEncode],
    ['施工地点', project.constructionSite], ['施工单位', project.contractorUnit],
    ['监理单位', project.supervisorUnit], ['入场时间', project.entryTime],
    ['计划竣工时间', project.plannedCompletionTime], ['项目总投资', investment === '--' ? '' : investment + ' 万元'],
    ['建筑总面积', area == null || area === '' ? '' : area + ' ㎡'], ['项目类型', project.projectType],
  ]
})

function openProjectPoint(project, trigger) {
  emit('hide-tooltip')
  pointTrigger = trigger
  selectedPointId.value = project.id
  const { anchor, area } = project.modelSite
  const span = area ? Math.max(area[2] - area[0], area[3] - area[1]) : 130
  focusModelAt(anchor, Math.max(1.9, Math.min(3.6, 475 / span)))
  nextTick(() => projectPopupClose.value?.focus({ preventScroll: true }))
}
function selectModelProject(id, trigger) {
  const project = projectPoints.value.find(item => item.id === id)
  if (project) openProjectPoint(project, trigger)
}

function openDevicePoint(point, event) {
  emit('hide-tooltip')
  pointTrigger = event.currentTarget
  selectedDevicePointId.value = point.id
  focusModelAt(point.anchor, mapLayer.value.camera ? 5.6 : mapLayer.value.id === '塔吊' ? 4 : 4.8)
}

function closeMapPopup(restoreFocus = true) {
  const trigger = pointTrigger
  selectedPointId.value = ''
  selectedDevicePointId.value = ''
  pointTrigger = null
  if (viewBeforeSelection) {
    const previous = viewBeforeSelection
    viewBeforeSelection = null
    if (restoreFocus) flyModelTo(previous)
    else setModelView(previous)
  }
  if (restoreFocus) nextTick(() => trigger?.isConnected && trigger.focus({ preventScroll: true }))
}

function selectMapMode(id) {
  closeMapPopup(false)
  mapMode.value = id
}

function exitMapMode() {
  selectMapMode('')
}

watch(() => props.active, active => { if (!active) closeMapPopup(false) })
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
const machineRows = computed(() => projects.value.map(project => {
  const segments = machineTypes.map(type => ({
    ...type, value: projectRows(project, 'machine', 'configured', { type: type.id }).length,
  }))
  const devices = projectRows(project, 'machine', 'configured').length
  const alerts = projectRows(project, 'machine', 'newAlerts', { today: props.today }).length
  const pending = projectRows(project, 'machine', 'pending').length
  return {
    id: project.id, label: project.name, total: devices, segments, pending,
    extraTooltipRows: [{ label: '今日新增 / 未处置', value: alerts + ' / ' + pending + ' 条' }],
  }
}).filter(row => row.total > 0).sort((a, b) => b.pending - a.pending || b.total - a.total))
const machineOnlineCount = computed(() => projects.value.reduce((total, project) =>
  total + project.machineDevices.filter(device => device.status === '在线').length, 0))
const machineDeviceTotal = computed(() => projects.value.reduce((total, project) => total + project.machineDevices.length, 0))
const machineTodayAlerts = computed(() => metricValue(projects.value, 'machine', 'newAlerts', { today: props.today }))
const machinePendingTotal = computed(() => metricValue(projects.value, 'machine', 'pending'))

function refreshVideo() { videoRevision.value++ }
const machineChart = ref(null)
const majorChartRef = ref(null)
const projectsViewport = ref(null)
const alertsViewport = ref(null)
let chartTimer
onMounted(() => {
  window.addEventListener(VIDEO_DEVICE_CHANGE_EVENT, refreshVideo)
  window.addEventListener('storage', refreshVideo)
  chartTimer = setInterval(() => {
    if (!props.active || detail.value || !canAnimateDashboard()) return
    machineChart.value?.scroll()
    scrollDashboardList(majorChartRef.value?.viewport, '.hd-chart-row')
    scrollDashboardList(projectsViewport.value, 'tbody tr')
    scrollDashboardList(alertsViewport.value, '.hd-alert-timeline-item')
  }, 4000)
})
onBeforeUnmount(() => {
  cancelAnimationFrame(modelFlight)
  window.removeEventListener(VIDEO_DEVICE_CHANGE_EVENT, refreshVideo)
  window.removeEventListener('storage', refreshVideo)
  clearInterval(chartTimer)
})
</script>

<template>
  <section id="hd-view-project" class="hd-dashboard" role="tabpanel" aria-labelledby="hd-tab-project" @wheel="zoomModelWithWheel">
    <AirportBimScene :view="modelView" :framing="modelFraming" :viewport="viewport"
      :active="active" :focused="isMapFocused" :pickable="!mapMode || mapMode === 'overview'"
      @update:view="setModelView"
      :selected="selectedPointId" :equipment="modelEquipment" @select-project="selectModelProject" />
    <div class="hd-map hd-project-map" :class="{ 'is-focused': isMapFocused, 'has-selection': selectedPointId || selectedDevicePoint }" role="group"
      :aria-label="mapMode === 'overview' ? '机场项目点位' : (mapLayer ? mapLayer.label + '点位图' : '机场项目地图')">
      <ProjectBimLayerMenu :layers="projectMapLayers" :active-layer="mapMode"
        @select="selectMapMode" @back="exitMapMode" />
      <template v-if="mapMode === 'overview'">
        <ProjectMapCallout v-for="project in projectPoints" :key="project.id" class="hd-project-map-marker"
          :position="mapPosition(project.modelSite.anchor)" :data-project="project.id" :name="project.name" :label="project.name" theme="project"
          :title="project.fullName || project.name" aria-haspopup="dialog" :aria-expanded="selectedPointId === project.id"
          :aria-controls="selectedPointId === project.id ? 'hd-project-map-popup' : undefined"
          @activate="openProjectPoint(project, $event.currentTarget)" />
      </template>
      <template v-else-if="mapLayer?.deviceDots">
        <button v-for="point in devicePoints" :key="point.id" type="button" class="hd-map-device-marker hd-project-device-dot"
          :class="{ 'is-dense': mapMode === 'pit' }"
          :data-device="point.device.id" :data-project="point.project.id" :data-status="point.status"
          :style="deviceMarkerStyle(point.anchor)"
          :aria-label="point.label" aria-haspopup="dialog" :aria-expanded="selectedDevicePointId === point.id"
          :aria-controls="selectedDevicePointId === point.id ? devicePopupId : undefined" @click="openDevicePoint(point, $event)">
          <span aria-hidden="true">{{ point.name }}</span>
        </button>
        <div v-if="!devicePoints.length" class="hd-map-empty">暂无{{ mapLayer.label }}设备点位</div>
      </template>
      <template v-else-if="mapMode">
        <template v-for="{ project, points } in deviceAreas" :key="project.id">
          <ProjectMapCallout v-for="point in points" :key="point.id" class="hd-map-device-marker"
            :data-device="point.device.id" :data-project="project.id" :data-status="point.status"
            :position="mapPosition(point.anchor)"
            :name="point.name" :subtitle="project.name"
            :icon="mapLayer?.camera ? VideoCamera : null" :theme="point.status === '在线' ? 'device' : 'offline'" :label="point.label"
            aria-haspopup="dialog" :aria-expanded="selectedDevicePointId === point.id"
            :aria-controls="selectedDevicePointId === point.id ? devicePopupId : undefined"
            @activate="openDevicePoint(point, $event)" />
        </template>
        <div v-if="!deviceAreas.length" class="hd-map-empty">暂无{{ mapLayer?.label }}设备点位</div>
      </template>
      <section v-if="selectedPointProfile" id="hd-project-map-popup" class="hd-project-map-popup"
        role="dialog" aria-labelledby="hd-project-map-title" @keydown.esc.stop.prevent="closeMapPopup()">
        <header>
          <h2 id="hd-project-map-title">{{ selectedPoint.fullName || selectedPoint.name }}</h2>
          <button ref="projectPopupClose" type="button" class="hd-icon-button" aria-label="关闭项目弹窗" @click="closeMapPopup()">
            <Close aria-hidden="true" />
          </button>
        </header>
        <dl>
          <div v-for="[label, value] in pointFields" :key="label"><dt>{{ label }}</dt><dd>{{ value || '—' }}</dd></div>
        </dl>
      </section>
      <ProjectMapCameraPopup v-if="selectedDevicePoint && mapLayer?.camera" :key="'camera:' + selectedDevicePoint.id"
        :device="selectedDevicePoint.device" :project="selectedDevicePoint.project" @close="closeMapPopup()" />
      <ProjectMapAccessPopup v-else-if="selectedDevicePoint && mapLayer?.access" :key="selectedDevicePoint.id"
        :device="selectedDevicePoint.device" :project="selectedDevicePoint.project" :kind="mapLayer.access" :today="today"
        @close="closeMapPopup()" />
      <ProjectMapDevicePopup v-else-if="selectedDevicePoint" :key="selectedDevicePoint.id"
        :device="selectedDevicePoint.device" :project="selectedDevicePoint.project"
        :today="today" :major="mapLayer?.major" @close="closeMapPopup()" />
    </div>

    <div v-if="!mapMode && !selectedPointId" class="hd-column hd-column-left">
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

    <div v-if="!mapMode && !selectedPointId" class="hd-column hd-column-right">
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
        <DashboardStackedColumns ref="machineChart" :rows="machineRows" :legend="machineTypes"
          label="各项目设备配置" legend-label="设备类型" axis-label="配置/台" total-label="已接入设备配置"
          unit="台" empty-text="暂无项目设备配置"
          @select="(row, segment) => openDetail('machine', 'configured', { projectId: row?.id, type: segment?.id })" />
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
