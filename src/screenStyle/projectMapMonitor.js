import { clockText, dayKey } from './dashboardData.js'
import { getMajorDeviceMonitorRecords, getMajorMonitorColumns } from './majorDeviceMonitor.js'
import { getMachineMonitorRecords, getMonitorColumns } from './mock/machineMonitorRecords.js'

export const projectMapLayers = [
  { id: 'overview', label: '综合' },
  { id: '塔吊', label: '塔吊', color: '#66c4f7' },
  { id: '升降机', label: '升降机', color: '#68dfcc' },
  { id: '桩基机械', label: '桩基', color: '#83a7fc', deviceDots: true },
  { id: '复合地基机械', label: '复合地基', color: '#b3a0ed', deviceDots: true },
  { id: 'pit', label: '深基坑', color: '#77bcff', major: true, deviceDots: true },
  { id: 'formwork', label: '高支模', color: '#b3a0ed', major: true },
  { id: 'subway', label: '地铁铁路', color: '#68dfcc', major: true, deviceDots: true },
  { id: 'turnstile', label: '闸机', color: '#79e6bd', access: 'personnel', deviceDots: true },
  { id: 'vehicle-gate', label: '车辆道闸', color: '#ffc576', access: 'vehicle', deviceDots: true },
  { id: 'camera', label: 'AI摄像头', camera: true },
]

export function getMapMonitorSnapshot(device, today, now, major) {
  const asOf = dayKey(now) + ' ' + clockText(now)
  const timeKey = major ? 'collectTime' : 'pushTime'
  const lastOnline = device.lastOnlineTime || ''
  const offlineMachine = !major && device.status === '离线'
  const cutoff = offlineMachine ? (lastOnline <= asOf ? lastOnline : '') : asOf
  const latestDate = dayKey(cutoff)
  const recordsFor = date => {
    if (!date || !cutoff) return []
    const rows = major ? getMajorDeviceMonitorRecords(device, date) : getMachineMonitorRecords(device, date, cutoff)
    return rows.filter(row => row[timeKey] <= cutoff)
  }
  const rows = recordsFor(today)
  let latest = rows
  if (!latest.length && latestDate) {
    // 危大指标按各自采集时间上报，今日尚无采集时回看上一个自然日。
    const priorDay = new Date(Date.parse(today + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10)
    latest = recordsFor(major ? priorDay : latestDate)
  }
  const columns = (major ? getMajorMonitorColumns(device.type) : getMonitorColumns(device.type))
    .filter(column => column.key !== timeKey)
  const readings = columns.map(column => {
    const sample = latest.find(row => row[column.key] != null && row[column.key] !== '')
    return { ...column, value: sample?.[column.key], time: sample?.[timeKey] }
  })
  return { asOf, timeKey, rows, columns, readings, lastOnline }
}

export function getMapDeviceAlert(project, device, major, asOf) {
  const alerts = major ? project.majorAlerts : project.machineAlerts
  const sameMachineName = !major && project.machineDevices.filter(item => item.name === device.name && item.type === device.type).length > 1
  const latest = alerts.filter(row => {
    if (row.type !== device.type || !row.time || row.time > asOf) return false
    if (row.deviceId) return row.deviceId === device.id
    return major ? row.deviceName === device.name && row.regionId === device.regionId && row.point === device.pointName
      : row.device === device.name && (!sameMachineName || row.location === device.location)
  }).sort((a, b) => b.time.localeCompare(a.time))[0]
  if (!latest) return null
  return {
    title: latest.alertType, time: latest.time, status: latest.status, unit: latest.unit, threshold: latest.threshold,
    level: major ? latest.level : latest.severity,
    metric: major ? latest.indicatorName : latest.metric,
    current: major ? latest.currentValue : latest.current,
    description: major ? latest.detail || latest.content : latest.summary,
  }
}
