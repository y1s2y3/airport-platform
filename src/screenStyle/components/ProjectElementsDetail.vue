<script setup>
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { ArrowLeft, Close } from '@element-plus/icons-vue'
import ProjectSafetyProfileForm from '../../components/basicData/ProjectSafetyProfileForm.vue'
import { getProjectDetail } from '../../mock/projectBasicInfo.js'
import SafetyPager from './SafetyPager.vue'
import ProjectAlertDetail from './ProjectAlertDetail.vue'
import ProjectAiAlertLedger from './ProjectAiAlertLedger.vue'
import ProjectMachineDeviceLedger from './ProjectMachineDeviceLedger.vue'
import ProjectDeviceMonitorLedger from './ProjectDeviceMonitorLedger.vue'
import ProjectMajorDeviceLedger from './ProjectMajorDeviceLedger.vue'
import ProjectMajorAlertLedger from './ProjectMajorAlertLedger.vue'
import ProjectMonitorAlertLedger from './ProjectMonitorAlertLedger.vue'
import ProjectPersonnelLedger from './ProjectPersonnelLedger.vue'
import ProjectSubcontractDetail from './ProjectSubcontractDetail.vue'
import ProjectSubcontractLedger from './ProjectSubcontractLedger.vue'
import ProjectVideoDeviceLedger from './ProjectVideoDeviceLedger.vue'
import RealNamePersonnelDetailView from '../../views/safety/RealNamePersonnelDetailView.vue'
import {
  hazardTypes, machineLedgerRoute, machineLedgerTabs, machineMetrics, machineTypes, majorLedgerRoute,
  majorLedgerTabs, majorMetrics, metricDisplay, metricValue, peopleMetrics, projectRows, stages,
  videoDetailMetrics, videoLedgerRoute, videoLedgerTabs,
} from '../projectElementsData.js'

const props = defineProps({
  request: { type: Object, required: true },
  projects: { type: Array, required: true },
  today: { type: String, required: true },
  alerts: { type: Array, default: () => [] },
})
const emit = defineEmits(['close'])
const dialog = ref(null)
const backButton = ref(null)
const dialogTitle = ref(null)
const projectId = ref(props.request.projectId || '')
const personId = ref('')
const unitId = ref('')
const alertId = ref(props.request.alertId || '')
const selectedAlert = computed(() => props.alerts.find(row => row.id === alertId.value))
const alertSources = [
  { id: 'major', label: '危大监测预警' },
  { id: 'machine', label: '机械设备预警' },
  { id: 'video', label: 'AI视频预警' },
]
const alertSource = ref(selectedAlert.value?.sourceKey
  || (props.request.section === 'alerts' && alertSources.find(item => props.alerts.some(row => row.sourceKey === item.id))?.id)
  || alertSources[0].id)
const alertRegions = computed(() => props.projects.flatMap(project => project.majorRegions))
const showPendingFilters = props.request.section === 'alerts' && props.request.metric !== 'today'
const pendingMajor = computed(() => showPendingFilters && alertSource.value === 'major')
const majorAlertTypes = [
  { id: 'subway', label: '地铁铁路预警' },
  { id: 'formwork', label: '高支模预警' },
  { id: 'pit', label: '深基坑预警' },
]
const alertProjectFilter = ref('')
const alertTypeFilter = ref('')
const alertProjectOptions = computed(() => props.projects.filter(project => props.alerts.some(row => row.projectId === project.id)))
const projectFilteredAlerts = computed(() => props.alerts.filter(row => !alertProjectFilter.value || row.projectId === alertProjectFilter.value))
const alertCounts = computed(() => Object.fromEntries(alertSources.map(({ id }) => [
  id, projectFilteredAlerts.value.filter(row => row.sourceKey === id).length,
])))
const sourceAlerts = computed(() => projectFilteredAlerts.value.filter(row => row.sourceKey === alertSource.value))
const alertTypeOptions = computed(() => pendingMajor.value ? majorAlertTypes
  : [...new Set(sourceAlerts.value.map(row => row.alertType).filter(Boolean))].map(label => ({ id: label, label })))
const activeAlertRows = computed(() => sourceAlerts.value
  .filter(row => !alertTypeFilter.value || (pendingMajor.value ? row.hazardType : row.alertType) === alertTypeFilter.value)
  .map(row => ({ ...row.record, projectName: row.project })))
watch(alertSource, () => { alertTypeFilter.value = '' })
watch(alertTypeOptions, types => {
  if (alertTypeFilter.value && !types.some(type => type.id === alertTypeFilter.value)) alertTypeFilter.value = ''
})

function clearAlertFilters() {
  alertProjectFilter.value = ''
  alertTypeFilter.value = ''
}
const query = ref('')
const listPage = ref(1)
const listPageSize = ref(10)
const section = props.request.section
const metrics = {
  people: peopleMetrics, video: videoDetailMetrics, major: majorMetrics, machine: machineMetrics,
}[section] || []
const metricId = ref(props.request.metric || metrics[0]?.id)
const metric = computed(() => metrics.find(item => item.id === metricId.value))
const sectionTitle = {
  projects: '项目概况', people: '人员实名制', video: 'AI视频预警统计',
  major: '危大工程监测设备', machine: '机械设备监测',
  alerts: props.request.metric === 'today' ? '今日告警' : '当前待处置告警',
}[section]
const typeName = [...hazardTypes, ...machineTypes].find(item => item.id === props.request.type)?.label || props.request.type
const projectStatus = ref(section === 'projects' ? (props.request.stage || '') : '')
const projectManager = ref('')
const statusOptions = stages.map(item => item.id)
const panelProjects = computed(() => section === 'projects' ? props.projects
  : props.projects.filter(project => !props.request.stage || project.stage === props.request.stage))
const selectedProject = computed(() => panelProjects.value.find(project => project.id === projectId.value))
const isPersonnelLedger = computed(() => Boolean(selectedProject.value && section === 'people'))
const isSubcontractLedger = computed(() => section === 'projects' && metricId.value === 'subcontracts')
const title = computed(() => isSubcontractLedger.value ? '分包单位台账' : sectionTitle)
const isVideoLedger = computed(() => Boolean(selectedProject.value && section === 'video'))
const isMachineLedger = computed(() => Boolean(selectedProject.value && section === 'machine'))
const isMajorLedger = computed(() => Boolean(selectedProject.value && section === 'major'))
const videoDevices = computed(() => selectedProject.value?.videoTotal || [])
const videoAlerts = computed(() => selectedProject.value?.aiAll || [])
const videoLedger = ref('devices')
const videoPreset = ref({})
const machineDevices = computed(() => selectedProject.value?.machineDevices || [])
const machineAlerts = computed(() => selectedProject.value?.machineAlerts || [])
const machineLedger = ref('devices')
const machinePreset = ref({})
const monitorDevice = ref(null)
const monitorDeviceLocation = computed(() => {
  const device = monitorDevice.value
  if (!device) return ''
  return (section === 'major'
    ? [device.deviceNo, device.regionName, device.pointName]
    : [device.number, device.location]).filter(Boolean).join(' · ')
})
const majorDevices = computed(() => selectedProject.value?.majorDevices || [])
const majorAlerts = computed(() => selectedProject.value?.majorAlerts || [])
const majorLedger = ref('devices')
const majorPreset = ref({})
const subcontractUnits = computed(() => selectedProject.value?.subcontracts
  || panelProjects.value.flatMap(project => project.subcontracts).sort((a, b) =>
    String(b.submitTime || '').localeCompare(String(a.submitTime || ''))
    || String(a.name || '').localeCompare(String(b.name || ''), 'zh-CN')))
const selectedUnit = computed(() => unitId.value ? subcontractUnits.value.find(row => row.id === unitId.value) : null)
const managerOptions = computed(() => [...new Set(panelProjects.value.map(project => project.manager).filter(Boolean))])
const matchingProjects = computed(() => {
  const search = query.value.trim().toLowerCase()
  return panelProjects.value.filter(project => (
    (!search || [project.name, project.fullName].some(name => name?.toLowerCase().includes(search))) &&
    (!projectStatus.value || project.stage === projectStatus.value) &&
    (!projectManager.value || project.manager === projectManager.value)
  ))
})
const listSize = computed(() => section === 'alerts' ? props.alerts.length : matchingProjects.value.length)
const listPages = computed(() => Math.max(1, Math.ceil(listSize.value / listPageSize.value)))
const pageStart = computed(() => (listPage.value - 1) * listPageSize.value)
const pagedProjects = computed(() => matchingProjects.value.slice(pageStart.value, pageStart.value + listPageSize.value))
watch([query, projectStatus, projectManager], () => { listPage.value = 1 })
watch(listPageSize, () => { listPage.value = 1 })
watch(listPages, count => { listPage.value = Math.min(listPage.value, count) })
const options = computed(() => ({
  today: props.today, type: props.request.type, aiTypes: props.request.aiTypes,
}))
const personnelRows = computed(() => isPersonnelLedger.value
  ? projectRows(selectedProject.value, 'people', metricId.value, options.value)
  : [])
const projectProfile = computed(() => section === 'projects' && selectedProject.value && !isSubcontractLedger.value
  ? getProjectDetail(selectedProject.value.id)
  : null)
const summaryMetrics = computed(() => props.request.aiTypes ? metrics.filter(item => item.id === 'aiWeek') : metrics)
function valueFor(project, item) {
  return metricDisplay(metricValue([project], section, item.id, options.value), item.unit)
}
function attendanceCounts(project) {
  if (!project.hasPersonnel) return '—'
  return project.attendance.filter(row => row.clock_in).length + ' / ' + project.attendance.length + ' 人'
}
const rateCounts = computed(() => {
  const project = selectedProject.value
  if (!project) return ''
  if (metricId.value === 'attendance') return '实到 / 应到 ' + attendanceCounts(project)
  if (metricId.value === 'videoRate') {
    const online = projectRows(project, 'video', 'videoOnline').length
    return '在线 / 总数 ' + online + ' / ' + project.videoTotal.length + ' 台'
  }
  if (metricId.value === 'aiRate') {
    const handled = project.aiWeek.filter(row => row.status === '已处置').length
    return '已处置 / 本周发生 ' + handled + ' / ' + project.aiWeek.length + ' 条'
  }
  return ''
})
const summaryMetric = ref(props.request.projectId && isSubcontractLedger.value ? undefined : metricId.value)
const tabs = computed(() => {
  if (section === 'video') return videoLedgerTabs
  if (section === 'machine') return machineLedgerTabs
  if (section === 'major') return majorLedgerTabs
  return summaryMetrics.value
})
const videoLedgerLabel = computed(() => videoLedger.value === 'devices'
  ? '设备台账 · ' + videoDevices.value.length + ' 台'
  : 'AI预警台账')
const machineLedgerLabel = computed(() => machineLedger.value === 'devices'
  ? '设备台账 · ' + machineDevices.value.length + ' 台'
  : '告警台账')
const majorLedgerLabel = computed(() => majorLedger.value === 'devices'
  ? '设备台账 · ' + majorDevices.value.length + ' 台'
  : '预警台账')
function isTabActive(id) {
  if (section === 'video') return videoLedger.value === (id === 'videoTotal' ? 'devices' : 'alerts')
  if (section === 'machine') return machineLedger.value === id
  if (section === 'major') return majorLedger.value === id
  return metricId.value === id
}
function applyVideoRoute(requestedMetric) {
  if (section !== 'video') return
  const route = videoLedgerRoute(requestedMetric)
  videoLedger.value = route.ledger
  videoPreset.value = { ...route.filter }
  if (route.ledger === 'alerts' && props.request.aiTypes?.length) {
    if (props.request.aiTypes.length === 1) videoPreset.value.alertType = props.request.aiTypes[0]
    else videoPreset.value.alertTypes = props.request.aiTypes
  }
}
function applyMachineRoute(requestedMetric) {
  if (section !== 'machine') return
  const route = machineLedgerRoute(requestedMetric)
  machineLedger.value = route.ledger
  machinePreset.value = { ...route.filter }
  if (requestedMetric === 'newAlerts') machinePreset.value.date = props.today
  if (props.request.type) machinePreset.value.type = props.request.type
  monitorDevice.value = null
}
function applyMajorRoute(requestedMetric) {
  if (section !== 'major') return
  const route = majorLedgerRoute(requestedMetric)
  majorLedger.value = route.ledger
  majorPreset.value = { ...route.filter }
  if (requestedMetric === 'newAlerts') majorPreset.value.date = props.today
  if (props.request.type) majorPreset.value.type = props.request.type
  monitorDevice.value = null
}
function selectTab(id) {
  if (section === 'video') {
    videoLedger.value = id === 'videoTotal' ? 'devices' : 'alerts'
    videoPreset.value = {}
    metricId.value = id
    return
  }
  if (section === 'machine') {
    machineLedger.value = id
    machinePreset.value = {}
    monitorDevice.value = null
    metricId.value = id === 'devices' ? 'configured' : 'newAlerts'
    return
  }
  if (section === 'major') {
    majorLedger.value = id
    majorPreset.value = {}
    monitorDevice.value = null
    metricId.value = id === 'devices' ? 'configured' : 'newAlerts'
    return
  }
  metricId.value = id
}
function openProject(project, requestedMetric = props.request.fullRoster ? 'roster' : metricId.value) {
  summaryMetric.value = metricId.value
  projectId.value = project.id
  unitId.value = ''
  metricId.value = requestedMetric
  applyVideoRoute(requestedMetric)
  applyMachineRoute(requestedMetric)
  applyMajorRoute(requestedMetric)
  nextTick(() => backButton.value?.focus())
}
function openPerson(person) {
  personId.value = person.id
  nextTick(() => backButton.value?.focus())
}
function openUnit(unit) {
  unitId.value = unit.id
  nextTick(() => backButton.value?.focus())
}
function openMonitorDevice(device) {
  monitorDevice.value = device
  nextTick(() => backButton.value?.focus())
}
function openSourceAlert(source, row) {
  alertId.value = source + '-' + row.id
  nextTick(() => backButton.value?.focus())
}
function goBack() {
  if (alertId.value) {
    const previous = selectedAlert.value?.record.id
    alertId.value = ''
    nextTick(() => {
      const target = previous && dialog.value.querySelector(`[data-alert-id="${CSS.escape(previous)}"]`)
      const focusTarget = target || dialogTitle.value
      focusTarget.focus()
    })
    return
  }
  if (personId.value) {
    const previous = personId.value
    personId.value = ''
    nextTick(() => dialog.value.querySelector(`[data-person="${CSS.escape(previous)}"]`)?.focus())
    return
  }
  if (unitId.value) {
    const previous = unitId.value
    unitId.value = ''
    nextTick(() => dialog.value.querySelector(`[data-unit="${CSS.escape(previous)}"]`)?.focus())
    return
  }
  if (monitorDevice.value) {
    const previous = monitorDevice.value.id
    monitorDevice.value = null
    nextTick(() => dialog.value.querySelector(`[data-device="${CSS.escape(previous)}"]`)?.focus())
    return
  }
  const previous = projectId.value
  projectId.value = ''
  unitId.value = ''
  monitorDevice.value = null
  metricId.value = summaryMetric.value
  nextTick(() => dialog.value.querySelector(`[data-project="${CSS.escape(previous)}"]`)?.focus())
}
function close() {
  emit('close')
}
applyVideoRoute(metricId.value)
applyMachineRoute(metricId.value)
applyMajorRoute(metricId.value)
onMounted(() => {
  dialog.value.showModal()
  dialogTitle.value.focus()
})
</script>

<template>
  <dialog ref="dialog" class="hd-dialog hd-project-dialog" aria-labelledby="hd-project-dialog-title"
    @cancel.prevent="close" @click.self="close">
    <div class="hd-dialog-inner">
      <header class="hd-dialog-head">
        <div>
          <p>{{ selectedAlert ? selectedAlert.source : selectedProject ? '项目明细' : '工程指挥部' }} · {{ today }} · 演示数据</p>
          <h2 id="hd-project-dialog-title" ref="dialogTitle" tabindex="-1">{{ title }}</h2>
        </div>
        <button class="hd-icon-button" type="button" aria-label="关闭明细" @click="close"><Close /></button>
      </header>
      <div v-if="!isSubcontractLedger || selectedProject || selectedUnit" class="hd-dialog-controls">
        <div v-if="!selectedProject && section !== 'alerts' && !isSubcontractLedger" class="hd-filters">
          <input v-model="query" class="hd-button" type="search" placeholder="搜索项目" aria-label="搜索项目">
          <template v-if="section === 'projects'">
            <select v-model="projectStatus" class="hd-button" aria-label="项目状态">
              <option value="">全部状态</option>
              <option v-for="item in statusOptions" :key="item">{{ item }}</option>
            </select>
            <select v-model="projectManager" class="hd-button" aria-label="项目经理">
              <option value="">全部项目经理</option>
              <option v-for="item in managerOptions" :key="item">{{ item }}</option>
            </select>
          </template>
        </div>
        <div class="hd-dialog-caption">
          <button v-if="selectedProject || selectedAlert || selectedUnit" ref="backButton" type="button" class="hd-back-button" @click="goBack">
            <ArrowLeft /> 返回
          </button>
          <strong v-if="selectedAlert">{{ selectedAlert.project }} · {{ selectedAlert.alertType }}</strong>
          <template v-else-if="monitorDevice">
            <strong>{{ monitorDevice.name }}</strong>
            <span class="hd-sub-unit-project">{{ monitorDeviceLocation }}</span>
          </template>
          <template v-else-if="selectedUnit">
            <strong>{{ selectedUnit.name }}</strong>
            <span class="hd-sub-unit-project">{{ selectedUnit.projectName || selectedProject?.fullName }}</span>
          </template>
          <template v-else>
            <strong v-if="selectedProject">{{ selectedProject.name }}</strong>
            <strong v-if="typeName">{{ typeName }}</strong>
            <strong v-if="request.aiLabel && section !== 'video'">{{ request.aiLabel }}</strong>
            <strong v-else-if="section === 'video' && selectedProject">{{ videoLedgerLabel }}</strong>
            <strong v-else-if="section === 'machine' && selectedProject">{{ machineLedgerLabel }}</strong>
            <strong v-else-if="section === 'major' && selectedProject">{{ majorLedgerLabel }}</strong>
            <strong v-else-if="selectedProject && metric && !isPersonnelLedger && !isSubcontractLedger">{{ metric.label }} · {{ valueFor(selectedProject, metric) }}</strong>
            <span v-if="rateCounts && !personId && section !== 'video' && section !== 'machine' && section !== 'major'">{{ rateCounts }}</span>
          </template>
        </div>
      </div>
      <p v-if="!selectedProject && !selectedAlert && !isSubcontractLedger" class="hd-dialog-caption hd-project-list-count">共 {{ listSize }} {{ section === 'alerts' ? '条告警' : '个项目' }}</p>
      <div v-if="selectedProject && tabs.length > 1 && section !== 'people' && section !== 'projects'" class="hd-tabs" role="group" aria-label="明细指标">
        <button v-for="item in tabs" :key="item.id" type="button"
          :aria-pressed="isTabActive(item.id)" :class="{ 'is-active': isTabActive(item.id) }"
          @click="selectTab(item.id)">{{ item.label }}</button>
      </div>
      <ProjectAlertDetail v-if="selectedAlert" :key="selectedAlert.id" :alert="selectedAlert" />
      <div v-else-if="projectProfile" class="hd-project-basic-detail" role="region" tabindex="0" aria-label="项目基础信息">
        <ProjectSafetyProfileForm :model="projectProfile" readonly basic-only />
      </div>
      <template v-else-if="isSubcontractLedger">
        <ProjectSubcontractLedger v-show="!selectedUnit" :rows="subcontractUnits" :show-project="!selectedProject" @unit="openUnit" />
        <ProjectSubcontractDetail v-if="selectedUnit" :unit="selectedUnit" />
      </template>
      <template v-else-if="isPersonnelLedger">
        <ProjectPersonnelLedger v-show="!personId" :key="selectedProject.id + metricId" :rows="personnelRows"
          :has-personnel="selectedProject.hasPersonnel" @person="openPerson" />
        <div v-if="personId" class="hd-project-person-detail">
          <RealNamePersonnelDetailView :key="personId" :personnel-id="personId" :project-name="selectedProject.name" embedded />
        </div>
      </template>
      <template v-else-if="isVideoLedger">
        <ProjectVideoDeviceLedger v-if="videoLedger === 'devices'"
          :key="'devices-' + selectedProject.id + '-' + (videoPreset.status || '')"
          :rows="videoDevices" :preset="videoPreset" />
        <ProjectAiAlertLedger v-else
          :key="'alerts-' + selectedProject.id + JSON.stringify(videoPreset)"
          :rows="videoAlerts" :week-rows="selectedProject.aiWeek" :preset="videoPreset"
          @select="openSourceAlert('video', $event)" />
      </template>
      <template v-else-if="isMachineLedger">
        <template v-if="machineLedger === 'devices'">
          <ProjectMachineDeviceLedger v-if="!monitorDevice"
            :key="'md-' + selectedProject.id + JSON.stringify(machinePreset)"
            :rows="machineDevices" :preset="machinePreset" @device="openMonitorDevice" />
          <ProjectDeviceMonitorLedger v-else :key="monitorDevice.id"
            :device="monitorDevice" :today="today" />
        </template>
        <ProjectMonitorAlertLedger v-else
          :key="'ma-' + selectedProject.id + JSON.stringify(machinePreset)"
          :rows="machineAlerts" :preset="machinePreset" @select="openSourceAlert('machine', $event)" />
      </template>
      <template v-else-if="isMajorLedger">
        <template v-if="majorLedger === 'devices'">
          <ProjectMajorDeviceLedger v-show="!monitorDevice"
            :key="'mjd-' + selectedProject.id + JSON.stringify(majorPreset)"
            :rows="majorDevices" :preset="majorPreset" @device="openMonitorDevice" />
          <ProjectDeviceMonitorLedger v-if="monitorDevice" :key="monitorDevice.id"
            :device="monitorDevice" :today="today" major />
        </template>
        <ProjectMajorAlertLedger v-else
          :key="'mja-' + selectedProject.id + JSON.stringify(majorPreset)"
          :rows="majorAlerts" :regions="selectedProject.majorRegions" :preset="majorPreset"
          @select="openSourceAlert('major', $event)" />
      </template>
      <template v-else-if="section !== 'alerts'">
        <div class="hd-table-wrap" role="region" tabindex="0" aria-label="项目台账">
          <table v-if="pagedProjects.length" :class="{ 'hd-project-ledger-table': section === 'projects' }">
            <thead><tr>
              <th scope="col">{{ section === 'projects' || section === 'machine' ? '项目名称' : '项目' }}</th>
              <template v-if="section === 'projects'">
                <th scope="col">项目简称</th>
                <th scope="col">项目状态</th>
                <th scope="col" class="hd-num">项目总投资(万元)</th>
                <th scope="col">建设期</th>
                <th scope="col">项目经理</th>
                <th scope="col">分包单位数</th>
              </template>
              <template v-else>
                <th v-for="item in summaryMetrics" :key="item.id" scope="col" :class="{ 'hd-project-active-th': metricId === item.id }">{{ item.label }}</th>
                <th v-if="metricId === 'attendance'" scope="col">实到 / 应到</th>
              </template>
            </tr></thead>
            <tbody><tr v-for="project in pagedProjects" :key="project.id">
              <td>
                <button v-if="section === 'projects'" :data-project="project.id" class="hd-text-button" type="button"
                  @click="openProject(project, '')">{{ project.fullName }}</button>
                <button v-else :data-project="project.id" class="hd-text-button" type="button"
                  @click="openProject(project)">{{ project.name }}</button>
              </td>
              <template v-if="section === 'projects'">
                <td>{{ project.name || '—' }}</td>
                <td>{{ project.stage || '—' }}</td>
                <td class="hd-num">{{ project.investment || '—' }}</td>
                <td>{{ project.period || '—' }}</td>
                <td>{{ project.manager || '—' }}</td>
                <td><button class="hd-text-button" type="button" :aria-label="project.name + '分包单位数'"
                  @click="openProject(project, 'subcontracts')">{{ project.subcontracts.length }}</button></td>
              </template>
              <template v-else>
                <td v-for="item in summaryMetrics" :key="item.id">
                  <button class="hd-text-button" :aria-label="project.name + ' ' + item.label" type="button"
                    @click="openProject(project, item.id)">{{ valueFor(project, item) }}</button>
                </td>
                <td v-if="metricId === 'attendance'">{{ attendanceCounts(project) }}</td>
              </template>
            </tr></tbody>
          </table>
          <div v-else class="hd-dialog-empty">当前条件下暂无项目</div>
        </div>
        <SafetyPager v-if="matchingProjects.length" label="项目汇总分页"
          :total="matchingProjects.length" :page="listPage" :page-size="listPageSize" :sizes="[5, 10, 20]"
          @update:page="listPage = $event" @update:page-size="listPageSize = $event" />
      </template>
      <div v-if="section === 'alerts'" v-show="!selectedAlert" class="hd-source-alert-ledgers">
        <div class="hd-tabs" role="group" aria-label="告警来源">
          <button v-for="item in alertSources" :key="item.id" type="button"
            :class="{ 'is-active': alertSource === item.id }" :aria-pressed="alertSource === item.id"
            @click="alertSource = item.id">{{ item.label }}（{{ alertCounts[item.id] }}）</button>
        </div>
        <div v-if="showPendingFilters" class="hd-filters" role="group" aria-label="待处置预警筛选">
          <label class="hd-filter-field">预警项目
            <select v-model="alertProjectFilter" class="hd-button" aria-label="预警项目">
              <option value="">全部项目</option>
              <option v-for="project in alertProjectOptions" :key="project.id" :value="project.id">{{ project.name }}</option>
            </select>
          </label>
          <label class="hd-filter-field">预警类型
            <select v-model="alertTypeFilter" class="hd-button" aria-label="预警类型">
              <option value="">全部类型</option>
              <option v-for="type in alertTypeOptions" :key="type.id" :value="type.id">{{ type.label }}</option>
            </select>
          </label>
          <button type="button" class="hd-button" @click="clearAlertFilters">清除筛选</button>
        </div>
        <ProjectMajorAlertLedger v-if="alertSource === 'major'" show-project :compact-filters="pendingMajor"
          :rows="activeAlertRows" :regions="alertRegions" @select="openSourceAlert('major', $event)" />
        <ProjectMonitorAlertLedger v-else-if="alertSource === 'machine'" show-project :hide-alert-type="showPendingFilters"
          :rows="activeAlertRows" @select="openSourceAlert('machine', $event)" />
        <ProjectAiAlertLedger v-else show-project :hide-alert-type="showPendingFilters"
          :rows="activeAlertRows" @select="openSourceAlert('video', $event)" />
      </div>
      <footer class="hd-dialog-foot">
        <button class="hd-button" type="button" @click="close">关闭</button>
      </footer>
    </div>
  </dialog>
</template>

<style scoped>
.hd-project-basic-detail {
  min-height: 0;
  overflow: auto;
  border: 1px solid #3f6380;
  border-radius: 4px;
  scrollbar-width: thin;
  scrollbar-color: #72a1c27a transparent;
  --el-text-color-regular: #eaf5ff;
  --el-text-color-placeholder: #a8bfd2;
  --el-disabled-text-color: #eaf5ff;
}

.hd-project-basic-detail :deep(.safety-profile-sheet) {
  border: 0;
  background: #12283d;
}

.hd-project-basic-detail :deep(.profile-table) {
  min-width: 730px;
  font-size: 13px;
}

.hd-project-basic-detail :deep(:is(.cell-label, .section-row)) {
  color: #d5e9f7;
  background: #254259;
  border-color: #41617b;
}

.hd-project-basic-detail :deep(.section-row) {
  font-size: 15px;
}

.hd-project-basic-detail :deep(.cell-value) {
  color: #eaf5ff;
  background: #152c41;
  border-color: #41617b;
  overflow-wrap: anywhere;
}

.hd-project-basic-detail :deep(:is(.inline-readonly, .site-name, .profile-person-contact-readonly, .readonly-empty)) {
  color: #eaf5ff;
}

.hd-project-basic-detail :deep(.site-coords) {
  color: #aac2d5;
}
</style>
