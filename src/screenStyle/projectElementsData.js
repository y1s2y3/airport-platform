import {
  projectList, displayProjectStatus, displayProjectManagerName, formatConstructionPeriod, formatTotalInvestment,
} from '../mock/projectBasicInfo.js'
import { getProjectPersonnel, personnelByProject } from '../mock/laborRealName.js'
import { isRealNameActive, isRealNamePersonOnSite } from '../constants/laborPersonStatus.js'
import { listApprovedSubcontractors } from '../mock/subcontractorManagement.js'
import { getProjectVideoDevices } from '../coc/utils/videoDeviceLedgerStorage.js'
import { aiAlerts, getDemoAiCameras } from '../mock/aiApp.js'
import { getAllDevices, getAlertRecords, getRegions } from '../mock/majorHazard.js'
import { machineAlerts } from '../mock/machineAlert.js'
import { machineMonitorDevices } from '../mock/machineMonitorDevices.js'
import { dayKey } from './dashboardData.js'
import { processChartColors } from './stackedBarColors.js'

export const stages = [
  { id: '前期', label: '前期', color: '#579cde' },
  { id: '在建', label: '在建', color: '#4ad8e6' },
  { id: '历史', label: '历史', color: '#a6a7d8' },
]
export const hazardTypes = [
  { id: 'pit', label: '深基坑', color: processChartColors.blue },
  { id: 'formwork', label: '高支模', color: processChartColors.mint },
  { id: 'subway', label: '地铁铁路', color: processChartColors.violet },
]
export const majorMetrics = [
  { id: 'configured', label: '设备总数', unit: '台' },
  { id: 'online', label: '在线设备数', unit: '台' },
  { id: 'newAlerts', label: '今日预警数', unit: '条' },
  { id: 'pending', label: '未处置数', unit: '条' },
]
export const majorLedgerTabs = [
  { id: 'devices', label: '设备台账' },
  { id: 'alerts', label: '预警台账' },
]
export function majorLedgerRoute(metric) {
  switch (metric) {
    case 'online':
      return { ledger: 'devices', filter: { status: '在线' } }
    case 'newAlerts':
      return { ledger: 'alerts', filter: {} }
    case 'pending':
      return { ledger: 'alerts', filter: { status: '未处置' } }
    default:
      return { ledger: 'devices', filter: {} }
  }
}
export const machineTypes = [
  { id: '塔吊', label: '塔吊', color: '#66c4f7' },
  { id: '升降机', label: '升降机', color: '#68dfcc' },
  { id: '桩基机械', label: '桩基机械', color: '#83a7fc' },
  { id: '复合地基机械', label: '复合地基', color: '#b3a0ed' },
]
export const peopleMetrics = [
  { id: 'attendance', label: '今日出勤率', unit: '%' },
  { id: 'presentToday', label: '今日出勤人数', unit: '人' },
  { id: 'onSite', label: '在场人数', unit: '人' },
  { id: 'managers', label: '管理人员', unit: '人' },
  { id: 'workers', label: '建筑工人', unit: '人' },
  { id: 'special', label: '特种作业人员', unit: '人' },
]
export const videoDetailMetrics = [
  { id: 'videoTotal', label: '设备总数', unit: '台' },
  { id: 'videoOnline', label: '在线', unit: '台' },
  { id: 'videoOffline', label: '离线', unit: '台' },
  { id: 'videoRate', label: '设备在线率', unit: '%' },
  { id: 'aiWeek', label: '本周 AI 预警', unit: '条' },
  { id: 'aiPending', label: '待处置预警', unit: '条' },
  { id: 'aiRate', label: '本周处置率', unit: '%' },
]
/** 视频监控统计下钻后的两个台账页签（其余指标作为入口卡片，进入后按指标自动筛选） */
export const videoLedgerTabs = [
  { id: 'videoTotal', label: '设备台账', unit: '台' },
  { id: 'aiWeek', label: 'AI预警台账', unit: '条' },
]
/** 指标 → 台账与默认筛选 */
export function videoLedgerRoute(metric) {
  switch (metric) {
    case 'videoOnline':
    case 'videoRate':
      return { ledger: 'devices', filter: { status: '在线' } }
    case 'videoOffline':
      return { ledger: 'devices', filter: { status: '离线' } }
    case 'aiPending':
      return { ledger: 'alerts', filter: { status: '未处置' } }
    case 'aiRate':
      return { ledger: 'alerts', filter: { status: '已处置', period: 'week' } }
    case 'aiWeek':
      return { ledger: 'alerts', filter: { period: 'week' } }
    default:
      return { ledger: 'devices', filter: {} }
  }
}
const videoStates = { videoOnline: '在线', videoOffline: '离线' }
export const monitoringMetrics = [
  { id: 'configured', label: '配置数', unit: '台' },
  { id: 'newAlerts', label: '今日告警', unit: '条' },
  { id: 'pending', label: '未处置', unit: '条' },
]
export const machineMetrics = [
  { id: 'configured', label: '设备数量', unit: '台' },
  { id: 'online', label: '在线设备数', unit: '台' },
  { id: 'newAlerts', label: '今日告警数', unit: '条' },
  { id: 'pending', label: '未处置数', unit: '条' },
]
/** 机械设备监管下钻后的两个台账页签 */
export const machineLedgerTabs = [
  { id: 'devices', label: '设备台账' },
  { id: 'alerts', label: '告警台账' },
]
/** 指标 → 台账与默认筛选 */
export function machineLedgerRoute(metric) {
  switch (metric) {
    case 'online':
      return { ledger: 'devices', filter: { status: '在线' } }
    case 'newAlerts':
      return { ledger: 'alerts', filter: {} }
    case 'pending':
      return { ledger: 'alerts', filter: { status: '未处置' } }
    default:
      return { ledger: 'devices', filter: {} }
  }
}

const dateMs = date => Date.parse(date + 'T00:00:00Z')
const dateText = ms => new Date(ms).toISOString().slice(0, 10)
const DAY_MS = 86400000
const collator = new Intl.Collator('zh-CN')
const sum = values => values.reduce((total, value) => total + value, 0)

// 静态业务样例保留相对发生日期，并以本次演示统计日作为基准。
function shiftTime(value, offset) {
  const date = dayKey(value)
  return date ? dateText(dateMs(date) + offset) + value.slice(10) : ''
}

function dateDemoAlerts(rows, field, today) {
  const newest = rows.reduce((latest, row) => {
    const date = dayKey(row[field])
    return date > latest ? date : latest
  }, '')
  const offset = newest ? dateMs(today) - dateMs(newest) : 0
  return rows.map(row => {
    const original = row[field]
    return {
      ...row,
      dashboardTime: shiftTime(original, offset),
      ...(row.disposedAt ? { dashboardDisposedAt: shiftTime(row.disposedAt, offset) } : {}),
    }
  })
}

function latestApprovedUnits(projectId) {
  const byName = new Map()
  for (const row of listApprovedSubcontractors(projectId)) {
    const name = row.name?.trim()
    if (!name) continue
    const previous = byName.get(name)
    if (!previous || String(row.updatedAt || row.submitTime) > String(previous.updatedAt || previous.submitTime)) {
      byName.set(name, row)
    }
  }
  return [...byName.values()]
}

function normalizeMonitorAlert(row, type, dashboardTime) {
  return {
    id: row.id, deviceId: row.deviceId, type, time: dashboardTime,
    alertType: row.alertType,
    device: row.deviceName, location: [row.region, row.point].filter(Boolean).join(' / '),
    metric: row.indicatorName, current: row.currentValue, threshold: row.threshold, unit: row.unit,
    severity: row.level, status: row.status, result: row.handlingResult || row.result,
    summary: row.content || row.detail,
    content: row.handlingContent || row.remark,
    handler: row.handler,
    handleTime: row.handleTime,
  }
}

const machineTypeByAlert = {
  塔吊预警: '塔吊', 升降机预警: '升降机', 桩基预警: '桩基机械', 复合地基预警: '复合地基机械',
}

export function getProjectElements(today) {
  const day = dateMs(today)
  const monday = dateText(day - ((new Date(day).getUTCDay() + 6) % 7) * DAY_MS)
  const ai = dateDemoAlerts(aiAlerts.value, 'occurredAt', today)
  const machineTypeIds = new Set(machineTypes.map(type => type.id))
  const machine = dateDemoAlerts(machineAlerts.value, 'alertTime', today)
  return projectList.filter(project => !project.hidden).map(project => {
    const { id } = project
    const projectAi = ai.filter(row => row.projectId === id && dayKey(row.dashboardTime) <= today)
    const roster = getProjectPersonnel(id)
    const attendance = roster.filter(row => isRealNameActive(row.entry_status))
    const onSite = attendance.filter(isRealNamePersonOnSite)
    const majorRegions = hazardTypes.flatMap(type => getRegions(id, type.id))
    const regionTypes = new Map(majorRegions.map(region => [region.id, region.hazardType]))
    const majorDevices = getAllDevices(id).map(device => ({
      ...device,
      type: regionTypes.get(device.regionId),
      status: device.online ? '在线' : '离线',
    }))
    const projectDevices = machineMonitorDevices.value.filter(device => device.project_id === id)
    const equipment = projectDevices.filter(device => machineTypeIds.has(device.deviceType)).map(device => ({
      id: device.id, name: device.deviceName, number: device.deviceSN,
      type: device.deviceType,
      location: device.region?.startsWith(device.project + '-') ? device.region.slice(device.project.length + 1) : device.region,
      indicators: '', status: device.online ? '在线' : '离线',
      lastOnlineTime: device.lastOnline,
      contact: device.contact || '', contactPhone: device.contactPhone || '',
    }))
    const projectMachineAlerts = machine.filter(row => row.project_id === id).flatMap(row => {
      const type = projectDevices.find(device => device.deviceName === row.deviceName)?.deviceType
        || machineTypeByAlert[row.alertType]
      return machineTypeIds.has(type) ? [normalizeMonitorAlert(row, type, row.dashboardTime)] : []
    })
    return {
      id, name: project.shortName || project.projectName, fullName: project.projectName,
      stage: displayProjectStatus(project.status),
      investment: formatTotalInvestment(project.totalInvestment),
      period: formatConstructionPeriod(project),
      manager: displayProjectManagerName(project),
      hasPersonnel: Object.hasOwn(personnelByProject, id),
      roster, attendance, onSite,
      presentToday: attendance.filter(row => row.clock_in),
      special: onSite.filter(row => row.is_special),
      managers: onSite.filter(row => row.unit?.personnel_category === '管理人员'),
      workers: onSite.filter(row => row.unit?.personnel_category === '建筑工人'),
      subcontracts: latestApprovedUnits(id),
      videoTotal: getProjectVideoDevices(id),
      aiAll: projectAi,
      aiWeek: projectAi.filter(row => dayKey(row.dashboardTime) >= monday),
      aiPending: projectAi.filter(row => row.status === '未处置'),
      majorRegions,
      majorDevices,
      majorAlerts: getAlertRecords(id).map(row => ({ ...row, type: row.hazardType })),
      machineDevices: equipment,
      machineAlerts: projectMachineAlerts,
    }
  })
}

export function getProjectMapCameras(project) {
  const cameras = project.videoTotal.map(device => ({ ...device, alerts: [], weekAlerts: [] }))
  for (const demo of getDemoAiCameras(project.id)) {
    const numbered = cameras.filter(camera => camera.deviceId === demo.deviceId)
    const matches = numbered.length ? numbered : cameras.filter(camera => camera.deviceName === demo.deviceName)
    if (matches.length === 1) {
      matches[0].demoCameraId = demo.deviceId
    } else if (!matches.length) {
      cameras.push({ ...demo, alerts: [], weekAlerts: [] })
    }
  }

  const weekIds = new Set(project.aiWeek.map(row => row.id))
  for (const row of project.aiAll) {
    // 新记录按设备标识关联。旧记录只有名称时，仅在本项目内唯一匹配才挂接。
    const matches = cameras.filter(camera => {
      if (!row.cameraId) return row.camera && camera.deviceName === row.camera
      return [camera.id, camera.deviceId, camera.demoCameraId].includes(row.cameraId)
        && (!row.channelId || camera.channelId === row.channelId)
    })
    if (matches.length !== 1) continue
    matches[0].alerts.push(row)
    if (weekIds.has(row.id)) matches[0].weekAlerts.push(row)
  }
  return cameras.filter(camera => camera.aiEnabled || camera.demoCameraId || camera.alerts.length)
}

export function alertLevelTone(level) {
  return { 重大预警: 'red', 较大预警: 'amber', 一般预警: 'blue' }[level] || 'muted'
}

export function getProjectAlerts(projects) {
  return projects.flatMap(project => [
    ...project.aiAll.map(row => ({
      ...row, id: 'video-' + row.id, projectId: project.id, project: project.name, source: 'AI视频', sourceKey: 'video', record: row,
      device: row.camera, time: row.dashboardTime, level: '未分级',
      summary: row.alertType, description: row.content,
    })),
    ...project.majorAlerts.map(row => ({
      ...row, id: 'major-' + row.id, projectId: project.id, project: project.name, source: '危大工程监测', sourceKey: 'major', record: row,
      device: row.deviceName, location: [row.regionName || row.region, row.pointName || row.point].filter(Boolean).join(' / '),
      summary: monitorAlertSummary(row.indicatorName, row.currentValue, row.threshold, row.unit) || row.alertType,
      description: row.detail || row.content,
    })),
    ...project.machineAlerts.map(row => ({
      ...row, id: 'machine-' + row.id, projectId: project.id, project: project.name, source: '机械设备监测', sourceKey: 'machine', record: row,
      level: row.severity,
      summary: monitorAlertSummary(row.metric, row.current, row.threshold, row.unit) || row.alertType,
      description: row.summary,
    })),
  ]).sort((a, b) => Number(b.level === '重大预警') - Number(a.level === '重大预警')
    || String(b.time || '').localeCompare(String(a.time || '')))
}

function monitorAlertSummary(metric, current, threshold, unit = '') {
  if (!metric || current == null || current === '' || threshold == null || threshold === '') return ''
  return metric + ' ' + current + ' / 阈值 ' + threshold + (unit ? ' ' + unit : '')
}

export function projectRows(project, section, metric, { today, type, aiTypes } = {}) {
  if (section === 'people') return project[metric] || []
  if (section === 'video') {
    if (videoStates[metric]) return project.videoTotal.filter(row => row.deviceStatus === videoStates[metric])
    if (metric === 'aiWeek' || metric === 'aiRate') return project.aiWeek.filter(row => !aiTypes || aiTypes.includes(row.alertType))
    if (metric === 'aiPending') return project.aiPending
    return project.videoTotal
  }
  const isDevices = metric === 'configured' || metric === 'online'
  const rows = isDevices ? project[section + 'Devices'] : project[section + 'Alerts']
  return rows.filter(row => {
    if (type && type !== row.type) return false
    if (metric === 'online') return row.status === '在线'
    if (metric === 'newAlerts') return dayKey(row.time) === today
    if (metric === 'pending') return row.status === '未处置'
    return true
  })
}

export function metricValue(projects, section, metric, options) {
  if (section === 'people' && !projects.some(project => project.hasPersonnel)) return null
  const rows = projects.map(project => projectRows(project, section, metric, options))
  const count = sum(rows.map(items => items.length))
  if (metric === 'videoRate') return count ? sum(rows.map(items => items.filter(row => row.deviceStatus === '在线').length)) * 100 / count : null
  if (metric === 'aiRate') return count ? sum(rows.map(items => items.filter(row => row.status === '已处置').length)) * 100 / count : null
  if (metric !== 'attendance') return count
  return count ? sum(rows.map(items => items.filter(person => person.clock_in).length)) * 100 / count : null
}

export function metricDisplay(value, unit = '') {
  if (value == null) return '—'
  return (unit === '%' ? value.toFixed(1) : value.toLocaleString('zh-CN')) + unit
}

export function getAiDistribution(projects) {
  const counts = new Map()
  for (const row of projects.flatMap(project => project.aiWeek)) {
    const type = row.alertType || '未分类'
    counts.set(type, (counts.get(type) || 0) + 1)
  }
  const ordered = [...counts].sort((a, b) => b[1] - a[1] || collator.compare(a[0], b[0]))
  // 系统共 8 类预警：榜单保留前 5 类，其余合并为「其他」。
  const colors = ['#5eaaff', '#4ad8e6', '#70debc', '#e9bd75', '#b3a0ed', '#94acc1']
  const leaders = ordered.slice(0, 5).map(([label, count], i) => ({
    id: label, label, count, color: colors[i], types: [label],
  }))
  const rest = ordered.slice(5)
  if (rest.length) leaders.push({
    id: 'other', label: '其他', count: sum(rest.map(item => item[1])), color: colors[5], types: rest.map(item => item[0]),
  })
  return leaders
}

export function formatProjectRecords(section, metric, rows) {
  const reading = (value, unit) => value == null || value === '' ? '—' : String(value) + (unit ? ' ' + unit : '')
  if (section === 'video') {
    if (['aiWeek', 'aiRate', 'aiPending'].includes(metric)) return {
      columns: ['事件编号', '预警类型', '位置', '摄像机', '发生时间', '处置状态', '处置结果', '处置说明'],
      cells: rows.map(row => [row.alertNo, row.alertType, row.location, row.camera, row.dashboardTime, row.status, row.disposition, row.disposalNote]),
    }
    return {
      columns: ['设备名称', '设备编号', '通道', '区域', '设备状态'],
      cells: rows.map(row => [row.deviceName, row.deviceId, row.channelId, row.area, row.deviceStatus]),
    }
  }
  const types = section === 'major' ? hazardTypes : machineTypes
  const typeName = row => types.find(type => type.id === row.type)?.label || row.type
  if (metric === 'configured' || metric === 'online') return {
    columns: ['设备名称', '设备编号', '类型', '区域 / 点位', ...(section === 'major' ? ['测项'] : []), '状态'],
    cells: rows.map(row => [row.name, row.number, typeName(row), row.location,
      ...(section === 'major' ? [row.indicators] : []), row.status]),
  }
  const sorted = [...rows].sort((a, b) => String(b.time).localeCompare(String(a.time)))
  return {
    columns: ['设备', '区域 / 点位', '测项', '实测值', '阈值', '等级', '触发时间', '状态', '处置结果', '处置说明'],
    cells: sorted.map(row => [row.device, row.location, row.metric, reading(row.current, row.unit),
      reading(row.threshold, row.unit), row.severity, row.time, row.status, row.result, row.content]),
  }
}
