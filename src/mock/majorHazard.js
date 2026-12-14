import { projectTree, getProjectLabel } from './laborRealName.js'
import { findProjectById, getProjectSelectOptions } from './projectBasicInfo.js'
import { nowStr } from '../utils/datetime.js'
import { notifyBizAlertDisposed } from './warningCenterBizHook.js'
import {
  findPitAlert, getPitIndicator, getPitSite, listPitAlerts, listPitRecords, makePitId, savedPitDevices,
  savePitSite, updatePitAlert,
} from './deepFoundationPit.js'

export { projectTree, getProjectLabel }

export const pitDeviceType = '深基坑监测设备'
export const bindingDeviceTypes = [pitDeviceType, '地铁铁路安全监管监测设备', '高支模监测设备']

// ==================== 数据模型 ====================
// 监测区域 → 监测点 → 设备 → 监测指标 → 监测数据
// 告警规则 → 告警记录

// ----- 监测区域 -----
const regionTemplates = {
  pit: ['T2航站区深基坑A区', 'T2航站区深基坑B区', '三跑道深基坑C区', '综合配套区深基坑D区', '捷运线深基坑E区'],
  subway: ['地铁12号线保护区-左线', '地铁12号线保护区-右线', '广深港高铁保护区-上行', '广深港高铁保护区-下行', '穗莞深城际保护区'],
  formwork: ['T2航站区大厅高支模', 'T2航站区指廊高支模', '综合交通中心高支模', '捷运线站厅高支模'],
}

// ----- 监测指标 -----
export const indicatorDefs = {
  pit: [
    { name: '水平位移', unit: 'mm', warnPct: 0.8, alertThreshold: 15 },
    { name: '竖向位移', unit: 'mm', warnPct: 0.8, alertThreshold: 10 },
    { name: '水位', unit: 'mm', warnPct: 0.8, alertThreshold: 25 },
    { name: '支撑轴力', unit: 'kN', warnPct: 0.8, alertThreshold: 500 },
  ],
  subway: [
    { name: '沉降', unit: 'mm', warnPct: 0.8, alertThreshold: 8 },
    { name: '水平位移', unit: 'mm', warnPct: 0.8, alertThreshold: 6 },
    { name: '振动', unit: 'mm/s', warnPct: 0.8, alertThreshold: 1.0 },
  ],
  formwork: [
    { name: '沉降', unit: 'mm', warnPct: 0.8, alertThreshold: 5 },
    { name: '位移', unit: 'mm', warnPct: 0.8, alertThreshold: 8 },
    { name: '倾斜', unit: '°', warnPct: 0.8, alertThreshold: 2.0 },
  ],
}

// ----- 缓存容器 -----
const DB = {
  regions: [],   // { id, projectId, hazardType, name }
  points: [],    // { id, regionId, name }
  devices: [],   // { id, name, deviceNo, deviceType, regionId, pointId, online, remark }
  indicators: [], // { id, deviceId, name, unit, warningThreshold, alertThreshold }
  monitorData: [], // { id, deviceId, indicatorId, pointId, regionId, projectId, value, collectTime }
  alertRules: [],  // { id, name, hazardType, deviceIds[], indicatorIds[], handler, pushChannel, thresholdCondition, pushRule, enabled }
  alertRecords: [], // { id, ruleId, hazardType, deviceName, region, point, indicatorName, currentValue, threshold, level, detail, time, status, handler, handlingResult, handlingContent, handlingTime, handlingAttachments }
}
const seededAlertRecordProjects = new Set()

let seq = 0
function uid(prefix) { return `${prefix}-${++seq}` }

// ----- 种子数据生成 -----
function seedProject(projectId) {
  const seed = Number(projectId.replace(/\D/g, '')) || 0
  const types = ['pit', 'subway', 'formwork']
  const typeLabels = { pit: '深基坑', subway: '地铁铁路', formwork: '高支模' }
  const newDeviceTypes = { pit: pitDeviceType, subway: '地铁铁路安全监管监测设备', formwork: '高支模监测设备' }
  const deviceStatusOpts = ['已进场', '已安装', '使用中', '已拆除', '已退场']
  const projectName = (findProjectById(projectId)?.shortName || getProjectLabel(projectId) || '当前项目').replace(/工程$/, '')

  types.forEach((hazardType) => {
    const regions = projectId === 'p-000' ? regionTemplates[hazardType] : {
      pit: ['A', 'B', 'C', 'D', 'E'].map((area) => `${projectName}深基坑${area}区`),
      subway: ['左线', '右线', '上行', '下行', '联络通道'].map((area) => `${projectName}轨道交通保护区-${area}`),
      formwork: ['A', 'B', 'C', 'D', 'E'].map((area) => `${projectName}高支模${area}区`),
    }[hazardType]
    const indicators = indicatorDefs[hazardType]
    const regionCount = 2 + (seed % 3)

    for (let ri = 0; ri < regionCount; ri++) {
      const regionId = hazardType === 'pit' ? `reg-pit-${projectId}-${ri}` : uid('reg')
      const regionName = regions[ri % regions.length]
      DB.regions.push({ id: regionId, projectId, hazardType, name: regionName })

      const pointCount = 2 + (seed % 2)
      for (let pi = 0; pi < pointCount; pi++) {
        const pointId = hazardType === 'pit' ? `pt-pit-${projectId}-${ri}-${pi}` : uid('pt')
        const pointPrefixes = { pit: 'SJK', subway: 'DTBH', formwork: 'GZM' }
        const pointName = `${pointPrefixes[hazardType]}${String(ri + 1).padStart(2, '0')}${String(pi + 1).padStart(2, '0')}`
        DB.points.push({ id: pointId, regionId, name: pointName })

        // 每个测点绑定1台设备（多指标集成）
        const deviceId = hazardType === 'pit' ? `dev-pit-${projectId}-${ri}-${pi}` : uid('dev')
        const deviceName = `${typeLabels[hazardType]}${regionName.slice(-2)}监测设备-${String(pi + 1).padStart(2, '0')}`
        const online = (seed + ri + pi) % 4 !== 0
        const today = new Date()
        const bindDate = new Date(today)
        bindDate.setDate(bindDate.getDate() - (30 + seed + ri + pi))
        const lastOnline = new Date(today)
        lastOnline.setHours(lastOnline.getHours() - (seed + ri + pi))
        const statusSeed = (seed + ri + pi) % 5
        const devStatus = deviceStatusOpts[statusSeed]
        DB.devices.push({
          id: deviceId, name: deviceName,
          deviceNo: `${hazardType.toUpperCase().slice(0, 3)}-${String(ri + 1).padStart(2, '0')}-${String(pi + 1).padStart(2, '0')}`,
          deviceType: newDeviceTypes[hazardType],
          regionId, pointId, projectId, online,
          deviceStatus: devStatus,
          bindTime: bindDate.toISOString().slice(0, 10),
          lastOnlineTime: online ? lastOnline.toISOString().slice(0, 19).replace('T', ' ') : '',
          remark: '',
        })

        // 设备采集多个指标
        indicators.forEach((ind) => {
          const indicatorId = uid('ind')
          const warningThreshold = +(ind.alertThreshold * ind.warnPct).toFixed(1)
          DB.indicators.push({
            id: indicatorId, deviceId, hazardType,
            name: ind.name, unit: ind.unit,
            warningThreshold,
            alertThreshold: ind.alertThreshold,
          })

          // 生成近30天的历史监测数据
          const now = new Date()
          for (let d = 29; d >= 0; d--) {
            const date = new Date(now)
            date.setDate(date.getDate() - d)
            for (let h = 8; h < 18; h += 2) {
              const baseVal = ind.alertThreshold * 0.5
              const val = +(baseVal + Math.random() * ind.alertThreshold * 0.7).toFixed(1)
              const collectTime = `${date.toISOString().slice(0, 10)} ${String(h).padStart(2, '0')}:${String(Math.floor(Math.random() * 60)).padStart(2, '0')}:00`
              DB.monitorData.push({
                id: uid('md'), deviceId, indicatorId, pointId, regionId, projectId, hazardType,
                value: val, collectTime,
              })
            }
          }
        })
      }
    }
  })

  const saved = getPitSite(projectId)
  if (saved) {
    const previousRegions = new Set(DB.regions.filter((region) => region.projectId === projectId && region.hazardType === 'pit').map((region) => region.id))
    DB.regions = [...DB.regions.filter((region) => !previousRegions.has(region.id)), ...structuredClone(saved.regions)]
    // 过滤旧版重复的无设备示例测点，保留有采集记录的点。
    const recordedPoints = new Set(listPitRecords(projectId).map((record) => record.pointId))
    const restoredPoints = saved.points.filter((point) =>
      !point.example || !point.id.startsWith('pit-example-') || recordedPoints.has(point.id))
    DB.points = [...DB.points.filter((point) => !previousRegions.has(point.regionId)), ...structuredClone(restoredPoints)]
    DB.devices = DB.devices.filter((device) =>
      device.projectId !== projectId || !previousRegions.has(device.regionId) || saved.bindings[device.id])
    for (const device of DB.devices.filter((item) => item.projectId === projectId && previousRegions.has(item.regionId))) {
      Object.assign(device, structuredClone(saved.bindings[device.id]))
    }
    // 演示设备的随机 ID 无法通过原始种子重建，按保存的绑定恢复。
    const known = new Set(DB.devices.map((device) => device.id))
    for (const device of Object.values(saved.bindings)) {
      if (!known.has(device.id)) DB.devices.push(structuredClone(device))
    }
    for (const device of structuredClone(saved.extraDevices || [])) {
      const index = DB.devices.findIndex((item) => item.projectId === projectId &&
        (item.id === device.id || (device.originalDevice && item.deviceNo === device.originalDevice.deviceNo && item.deviceType === device.originalDevice.deviceType)))
      if (index === -1) DB.devices.push(device)
      else DB.devices[index] = device
    }
  }
}

// ----- 公共 API -----
export function ensureSeeded(projectId) {
  const exists = DB.regions.some(r => r.projectId === projectId)
  if (!exists) seedProject(projectId)
}

export function getRegions(projectId, hazardType) {
  ensureSeeded(projectId)
  return DB.regions.filter(r => r.projectId === projectId && r.hazardType === hazardType && !r.inactive)
}

export function getPoints(projectId, hazardType) {
  ensureSeeded(projectId)
  const regionIds = getRegions(projectId, hazardType).map(r => r.id)
  return DB.points.filter(p => regionIds.includes(p.regionId) && !p.inactive && !p.example)
}

export function getDevices(projectId, hazardType) {
  ensureSeeded(projectId)
  const pointIds = getPoints(projectId, hazardType).map(p => p.id)
  return DB.devices.filter(d => d.projectId === projectId && pointIds.includes(d.pointId))
}

export function getIndicatorsByDevice(deviceId) {
  return DB.indicators.filter(i => i.deviceId === deviceId)
}

export function getMonitorData(projectId, hazardType, { pointId, deviceId, indicatorId, startTime, endTime } = {}) {
  ensureSeeded(projectId)
  const regionIds = DB.regions.filter(r => r.projectId === projectId && r.hazardType === hazardType).map(r => r.id)
  const pointIds = DB.points.filter(p => regionIds.includes(p.regionId)).map(p => p.id)
  let data = DB.monitorData.filter(m => m.projectId === projectId && pointIds.includes(m.pointId))
  if (pointId) data = data.filter(m => m.pointId === pointId)
  if (deviceId) data = data.filter(m => m.deviceId === deviceId)
  if (indicatorId) data = data.filter(m => m.indicatorId === indicatorId)
  if (startTime) data = data.filter(m => m.collectTime >= startTime)
  if (endTime) data = data.filter(m => m.collectTime <= endTime)
  return data.sort((a, b) => b.collectTime.localeCompare(a.collectTime))
}

export function enrichMonitorData(data) {
  return data.map(m => {
    const point = DB.points.find(p => p.id === m.pointId)
    const device = DB.devices.find(d => d.id === m.deviceId)
    const indicator = DB.indicators.find(i => i.id === m.indicatorId)
    const region = DB.regions.find(r => r.id === m.regionId)
    return {
      ...m,
      regionName: region?.name || '',
      pointName: point?.name || '',
      deviceName: device?.name || '',
      indicatorName: indicator?.name || '',
      unit: indicator?.unit || '',
      warningThreshold: indicator?.warningThreshold || 0,
      alertThreshold: indicator?.alertThreshold || 0,
    }
  })
}

// ----- 设备管理（跨类型） -----
export function getAllDevices(projectId) {
  ensureSeeded(projectId)
  ensurePitDemoPoints(projectId)
  let list = DB.devices.filter(d => d.projectId === projectId)
  // 构建关联信息
  return list.map((d, index) => {
    const point = DB.points.find(p => p.id === d.pointId)
    const region = DB.regions.find(r => r.id === d.regionId)
    const regionName = region?.name || ''
    const hazardType = region?.hazardType || ''
    const hazardLabels = { pit: '深基坑', subway: '地铁铁路', formwork: '高支模' }
    const indicators = DB.indicators.filter(i => i.deviceId === d.id)
    const rawItems = point?.monitoringItems?.filter((item) => item.source === 'device') || []
    const monitoringItems = rawItems
    // 台账兜底：历史种子/旧数据没有联系人和最后在线时间，补齐展示数据
    const person = responsiblePersonOptions[index % responsiblePersonOptions.length]
    const lastOnlineFallback = formatSampleTime(new Date(Date.now() -
      (d.online ? (index + 1) * 3600 * 1000 : (index + 2) * 86400000)))
    return {
      ...d,
      regionName: d.regionName || regionName,
      hazardTypeLabel: hazardLabels[hazardType] || '',
      pointName: point?.name || '',
      contact: d.contact || person.label,
      contactPhone: d.contactPhone || person.phone,
      lastOnlineTime: d.lastOnlineTime || lastOnlineFallback,
      monitoringCode: monitoringItems.length === 1 ? monitoringItems[0].code : '',
      monitoringItems,
      indicators: indicators.map(i => ({ id: i.id, name: i.name, unit: i.unit, warningThreshold: i.warningThreshold, alertThreshold: i.alertThreshold })),
    }
  })
}

export const monitorDeviceTypeOptions = ['深基坑监测设备', '地铁保护监测设备', '高支模监测设备']
export const deviceStatusTagClass = { 在线: 'is-success', 离线: 'is-warning', 故障: 'is-danger' }
export const responsiblePersonOptions = [
  { label: '张伟', phone: '13800001111' },
  { label: '李强', phone: '13800002222' },
  { label: '王磊', phone: '13800003333' },
  { label: '陈明', phone: '13800004444' },
]

export function emptyMonitorDeviceForm(source = {}) {
  return {
    deviceNo: source.deviceNo || '',
    name: source.name || '',
    deviceType: source.deviceType || '深基坑监测设备',
    location: source.location || source.regionName || '',
    monitorPoint: source.monitorPoint || source.pointName || '',
    remark: source.remark || '',
    monitorIndicator: source.monitorIndicator || '',
    warningThreshold: source.warningThreshold || '',
    alertThreshold: source.alertThreshold || '',
    pushTargets: source.pushTargets ? [...source.pushTargets] : [],
    pushInterval: source.pushInterval || 30,
    supervisionDeadline: source.supervisionDeadline || 24,
    status: source.status || '在线',
  }
}

export function getProjectMonitorDevices(projectId) {
  return getAllDevices(projectId).map((d) => ({
    id: d.id,
    name: d.name,
    deviceNo: d.deviceNo,
    deviceType: d.deviceType,
    location: d.regionName || '',
    monitorPoint: d.pointName || '',
    status: d.online ? '在线' : '离线',
    lastMaintainDate: d.lastMaintainDate || '2026-07-01',
    nextMaintainDate: d.nextMaintainDate || '2026-10-01',
    updatedAt: d.updatedAt || '2026-07-20 11:24:56',
    remark: d.remark || '',
  }))
}

export function getMonitorDeviceStats(projectId) {
  const list = getProjectMonitorDevices(projectId)
  return {
    total: list.length,
    online: list.filter((d) => d.status === '在线').length,
    offline: list.filter((d) => d.status === '离线').length,
    fault: list.filter((d) => d.status === '故障').length,
  }
}

export function emptyDeviceForm(source = {}) {
  return {
    name: source.name || '',
    deviceNo: source.deviceNo || '',
    deviceType: source.deviceType || '',
    regionName: source.regionName || '',
    contact: source.contact || '',
    contactPhone: source.contactPhone || '',
    remark: source.remark || '',
  }
}

const deviceKey = (value) => String(value ?? '').trim().toLowerCase()

function isStoredExtraDevice(device) {
  return device.id.startsWith('dev-custom-pit-') || device.id.startsWith('dev-import-') || Boolean(device.originalDevice)
}

export function saveDevice(data, isEdit, binding) {
  return saveDeviceRecord(data, isEdit, binding)
}

function saveDeviceRecord(data, isEdit, binding, importing = false) {
  const index = isEdit ? DB.devices.findIndex((item) => item.id === data.id && item.projectId === data.projectId) : -1
  const previous = DB.devices[index]
  if (isEdit && !previous) throw new Error('设备已不存在，请刷新后重试')
  const isPit = data.deviceType === pitDeviceType
  const deviceNo = isPit ? (previous?.deviceNo ?? '') : String(data.deviceNo ?? '').trim()
  if (!isPit && !deviceNo) throw new Error('请输入设备SN')
  if (isPit || previous?.deviceType === pitDeviceType) {
    if (!deviceKey(data.name)) throw new Error('请输入设备名称')
    const others = [...DB.devices, ...savedPitDevices()].filter((item) => item.id !== previous?.id)
    if (deviceKey(previous?.name) !== deviceKey(data.name) && others.some((item) => item.projectId === data.projectId && deviceKey(item.name) === deviceKey(data.name))) {
      throw new Error('当前项目已有同名设备')
    }
    if (!isPit && deviceKey(previous?.deviceNo) !== deviceKey(deviceNo) && others.some((item) => deviceKey(item.deviceNo) === deviceKey(deviceNo))) {
      throw new Error('设备SN已存在')
    }
  }
  const device = {
    online: true, bindTime: new Date().toISOString().slice(0, 10), lastOnlineTime: '', pointId: '',
    ...previous, ...data, deviceNo,
    id: previous?.id || (importing ? 'dev-import-' + makePitId() : isPit ? 'dev-custom-pit-' + makePitId() : uid('dev')),
  }
  if (isPit) return savePitDevice(device, index, binding, !importing)
  if (previous?.deviceType === pitDeviceType) {
    device.pointId = ''
    device.regionId = ''
  }
  return storeMonitorDevice(device, index, !importing && (previous?.deviceType === pitDeviceType || isStoredExtraDevice(device)))
}

export function importMonitorDevices(projectId, deviceType, rows) {
  if (!projectId || !bindingDeviceTypes.includes(deviceType) || !rows.length) {
    throw new Error('请选择项目和设备类型，并提供待导入的设备')
  }
  ensurePitDemoPoints(projectId)
  const existing = [...DB.devices, ...savedPitDevices()]
  const names = new Set(existing.filter((device) => device.projectId === projectId).map((device) => deviceKey(device.name)))
  const serials = new Set(existing.map((device) => deviceKey(device.deviceNo)))
  const previous = { devices: DB.devices.slice(), regions: DB.regions.slice(), points: structuredClone(DB.points) }
  try {
    for (const { rowNo, name, deviceNo, regionName, pointName, code, contact, contactPhone, remark } of rows) {
      try {
        const nameKey = deviceKey(name)
        const serialKey = deviceKey(deviceNo)
        if (!nameKey) throw new Error('设备名称必填')
        if (names.has(nameKey)) throw new Error('设备名称重复')
        if (deviceType !== pitDeviceType && !serialKey) throw new Error('设备SN必填')
        if (deviceType !== pitDeviceType && serials.has(serialKey)) throw new Error('设备SN重复')
        saveDeviceRecord(
          { projectId, deviceType, name, deviceNo, regionName, contact, contactPhone, remark },
          false, { regionName, pointName, code }, true,
        )
        names.add(nameKey)
        if (serialKey) serials.add(serialKey)
      } catch (error) {
        throw new Error(deviceType + '第 ' + rowNo + ' 行：' + error.message)
      }
    }
    savePitProject(projectId)
  } catch (error) {
    Object.assign(DB, previous)
    throw error
  }
  return rows.length
}

function storeMonitorDevice(device, index, persist) {
  const previous = DB.devices[index]
  if (previous?.pointId && previous.pointId !== device.pointId) rememberPitDevice(previous)
  if (index < 0) DB.devices.push(device)
  else DB.devices[index] = device
  try {
    if (persist) savePitProject(device.projectId)
  } catch (error) {
    if (index < 0) DB.devices.pop()
    else DB.devices[index] = previous
    throw error
  }
  return device
}

// ----- 区域/点管理 -----
const pitDemoEnsured = new Set()
const pitDemoItems = ['surface', 'water', 'column', 'inclinometer', 'brace', 'topSettlement', 'topHorizontal']
const pitDemoPrefixes = { surface: 'D', water: 'S', column: 'L', inclinometer: 'X', brace: 'Z', topSettlement: 'W', topHorizontal: 'WH' }

function ensurePitDemoPoints(projectId) {
  if (!projectId || pitDemoEnsured.has(projectId)) return
  ensureSeeded(projectId)
  pitDemoEnsured.add(projectId)
  if (getPitSite(projectId)?.demoInitialized) return
  let regions = DB.regions.filter((region) => region.projectId === projectId && region.hazardType === 'pit' && !region.inactive)
  if (!regions.length) {
    const region = { id: 'reg-pit-' + makePitId(), projectId, hazardType: 'pit', name: '深基坑监测区' }
    DB.regions.push(region)
    regions = [region]
  }
  const pointByName = new Map(DB.points
    .filter((point) => regions.some((region) => region.id === point.regionId))
    .map((point) => [point.name, point]))
  pitDemoItems.forEach((code, itemIndex) => {
    const prefix = pitDemoPrefixes[code]
    for (let n = 1; n <= 30; n += 1) {
      const name = `${prefix}${String(n).padStart(2, '0')}`
      const region = regions[(itemIndex + n) % regions.length]
      let point = pointByName.get(name)
      if (!point) {
        point = { id: 'pt-pit-demo-' + projectId + '-' + name, regionId: region.id, name, monitoringItems: [{ code, source: 'device', templateId: '' }] }
        DB.points.push(point)
        pointByName.set(name, point)
      } else {
        // 已保存的同名点可能由用户手工绑定，不能覆盖其配置或恢复已删除的设备。
        continue
      }
      if (!DB.devices.some((device) => device.projectId === projectId && device.pointId === point.id)) {
        const person = responsiblePersonOptions[(itemIndex + n) % responsiblePersonOptions.length]
        DB.devices.push({
          id: 'dev-pit-demo-' + projectId + '-' + name,
          name: `${getPitIndicator(code)?.label || code}监测设备-${String(n).padStart(2, '0')}`,
          deviceNo: ['PIT', projectId, prefix, String(n).padStart(2, '0')].join('-'),
          demo: true,
          deviceType: pitDeviceType,
          regionId: region.id,
          pointId: point.id,
          projectId,
          online: (itemIndex + n) % 4 !== 0,
          deviceStatus: '使用中',
          bindTime: new Date(Date.now() - (n + itemIndex) * 86400000).toISOString().slice(0, 10),
          lastOnlineTime: formatSampleTime(new Date(Date.now() - (n + itemIndex) * 3600000)),
          contact: person.label,
          contactPhone: person.phone,
          remark: '',
        })
      }
    }
  })
}

export function getPitContext(projectId) {
  if (!projectId) return { regions: [], points: [] }
  ensureSeeded(projectId)
  ensurePitDemoPoints(projectId)
  const regions = DB.regions.filter((region) => region.projectId === projectId && region.hazardType === 'pit')
  const regionById = new Map(regions.map((region) => [region.id, region]))
  const history = new Set(listPitRecords(projectId).map((record) => record.pointId))
  const devices = new Map(DB.devices.filter((device) => device.projectId === projectId && device.pointId)
    .map((device) => [device.pointId, device]))
  const points = DB.points.filter((point) => regionById.has(point.regionId)).map((point) => {
    const device = devices.get(point.id)
    return {
      ...point,
      // 示例测点对外展示为正常点号（D-示例 → D-1），不再出现“示例”字样。
      name: point.example ? String(point.name || '').replace(/-?示例$/, '-1') : point.name,
      regionName: regionById.get(point.regionId).name,
      inactive: Boolean(point.inactive || (!device && !point.example && !point.monitoringItems?.some((item) => item.source === 'thirdParty'))),
      demo: device?.demo ?? Boolean(device?.id.startsWith('dev-pit-') && device.deviceNo?.startsWith('PIT-') && !device.id.startsWith('dev-pit-' + projectId + '-')),
      deviceId: device?.id || '', deviceName: device?.name || point.lastDeviceName || '', deviceSN: device?.deviceNo || point.lastDeviceSN || '',
    }
  })
  const configured = points.filter((point) =>
    history.has(point.id) || (!point.inactive && point.monitoringItems?.length))
  return { regions, points: configured }
}

export function getPitRuleDevices(projectId) {
  return projectId ? getAllDevices(projectId).filter((device) => device.deviceType === pitDeviceType && device.pointName) : []
}

function savePitDevice(device, index, { regionId, regionName = '', pointName = '', code, codes = [] } = {}, persist = true) {
  const projectId = device.projectId
  const name = pointName.trim()
  const typedRegionName = String(regionName || '').trim()
  const selected = code || (Array.isArray(codes) && codes.length ? codes[0] : '')
  if (!name || !getPitIndicator(selected)) {
    throw new Error('请填写监测点位并选择监测项')
  }
  const conflict = getPitContext(projectId).points.find((point) =>
    !point.inactive &&
    point.name.trim().toLowerCase() === name.toLowerCase() && point.id !== device.pointId &&
    (point.example || point.deviceId !== device.id))
  if (conflict) throw new Error('该测点编号已在当前项目使用')
  // 编辑时按区域 id 定位；新增时按输入的名称匹配，匹配不到则自动创建。
  let region = regionId
    ? getRegions(projectId, 'pit').find((item) => item.id === regionId)
    : null
  if (!region && typedRegionName) {
    region = getRegions(projectId, 'pit').find((item) => item.name.trim() === typedRegionName)
  }
  let createdRegion = false
  if (!region && typedRegionName) {
    region = { id: 'reg-pit-' + makePitId(), projectId, hazardType: 'pit', name: typedRegionName }
    DB.regions.push(region)
    createdRegion = true
  }
  if (!region) {
    const fallbackName = '未分配区域'
    region = getRegions(projectId, 'pit').find((item) => item.name === fallbackName)
    if (!region) {
      region = { id: 'reg-pit-' + makePitId(), projectId, hazardType: 'pit', name: fallbackName }
      DB.regions.push(region)
      createdRegion = true
    }
  }
  const previousPoint = getPoints(projectId, 'pit').find((item) =>
    item.regionId === region.id && item.name.toLowerCase() === name.toLowerCase() &&
    (item.id === device.pointId || !item.monitoringItems?.some((entry) => entry.source === 'device')))
  if (previousPoint && DB.devices.some((item) => item.pointId === previousPoint.id && item.id !== device.id)) {
    if (createdRegion) DB.regions.pop()
    throw new Error('该点位已绑定其他设备')
  }
  const changedItem = previousPoint?.monitoringItems?.some((item) => item.source === 'device' && item.code !== selected)
  const point = (changedItem ? null : previousPoint) || { id: 'pt-pit-' + makePitId(), regionId: region.id, name }
  const previousItems = point.monitoringItems
  const items = previousItems || []
  point.monitoringItems = [
    ...items.filter((item) => item.source !== 'device' && item.code !== selected),
    { code: selected, source: 'device', templateId: items.find((item) => item.code === selected)?.templateId || '' },
  ]
  const previousDevice = DB.devices[index]
  if (previousDevice && previousDevice.deviceType !== pitDeviceType && !device.originalDevice &&
      !device.id.startsWith('dev-pit-') && !isStoredExtraDevice(device)) {
    device.originalDevice = { deviceNo: previousDevice.deviceNo, deviceType: previousDevice.deviceType }
  }
  if (point !== previousPoint) DB.points.push(point)
  if (point.id !== device.pointId) device.demo = false
  Object.assign(device, { regionId: region.id, regionName: region.name, pointId: point.id })
  try {
    return storeMonitorDevice(device, index, persist)
  } catch (error) {
    if (point === previousPoint) point.monitoringItems = previousItems
    else DB.points.pop()
    if (createdRegion) DB.regions.pop()
    throw error
  }
}

function savePitProject(projectId) {
  const regions = DB.regions.filter((region) => region.projectId === projectId && region.hazardType === 'pit')
  const regionIds = new Set(regions.map((region) => region.id))
  const points = DB.points.filter((point) => regionIds.has(point.regionId))
  const bindings = Object.fromEntries(DB.devices
    .filter((device) => device.projectId === projectId && device.id.startsWith('dev-pit-'))
    .map((device) => [device.id, device]))
  const extraDevices = DB.devices.filter((device) => device.projectId === projectId && isStoredExtraDevice(device))
  savePitSite(projectId, { regions, points, bindings, extraDevices, demoInitialized: pitDemoEnsured.has(projectId) })
}

export function addRegion(data) {
  const r = { id: data.hazardType === 'pit' ? 'reg-pit-' + makePitId() : 'reg-' + Date.now(), projectId: data.projectId, hazardType: data.hazardType, name: data.name }
  DB.regions.push(r)
  if (r.hazardType === 'pit') savePitProject(r.projectId)
  return r
}

export function updateRegion(id, data) {
  const r = DB.regions.find(r => r.id === id)
  if (r) {
    Object.assign(r, data)
    if (r.hazardType === 'pit') savePitProject(r.projectId)
    return r
  }
  return null
}

export function deleteRegionAndPoints(regionId) {
  const pts = DB.points.filter(p => p.regionId === regionId)
  const region = DB.regions.find((item) => item.id === regionId)
  if (region?.hazardType === 'pit') {
    region.inactive = true
    pts.forEach((point) => { point.inactive = true })
    DB.devices.filter((device) => pts.some((point) => point.id === device.pointId)).forEach((device) => { device.pointId = '' })
    savePitProject(region.projectId)
    return true
  }
  pts.forEach(p => {
    const dev = DB.devices.find(d => d.pointId === p.id)
    if (dev) dev.pointId = ''
  })
  DB.points = DB.points.filter(p => p.regionId !== regionId)
  const idx = DB.regions.findIndex(r => r.id === regionId)
  if (idx !== -1) { DB.regions.splice(idx, 1); return true }
  return false
}

export function addPoint(data) {
  const region = DB.regions.find((item) => item.id === data.regionId)
  const pit = region?.hazardType === 'pit'
  const p = { id: pit ? 'pt-pit-' + makePitId() : 'pt-' + Date.now(), regionId: data.regionId, name: data.name }
  if (pit) p.monitoringItems = data.monitoringItems || []
  DB.points.push(p)
  // 如果指定了设备，绑定设备
  if (data.deviceId) {
    const dev = DB.devices.find(d => d.id === data.deviceId)
    if (dev) {
      dev.pointId = p.id
      if (pit) dev.regionId = p.regionId
    }
  }
  if (pit) savePitProject(region.projectId)
  return p
}

export function updatePoint(id, data) {
  const p = DB.points.find(p => p.id === id)
  if (p) {
    const region = DB.regions.find((item) => item.id === p.regionId)
    const pit = region?.hazardType === 'pit'
    p.name = data.name
    if (pit && Array.isArray(data.monitoringItems)) p.monitoringItems = data.monitoringItems
    // 解绑旧设备
    const oldDev = DB.devices.find(d => d.pointId === id)
    if (oldDev) oldDev.pointId = ''
    // 绑定新设备
    if (data.deviceId) {
      const newDev = DB.devices.find(d => d.id === data.deviceId)
      if (newDev) {
        newDev.pointId = id
        if (pit) newDev.regionId = p.regionId
      }
    }
    if (pit) savePitProject(region.projectId)
    return p
  }
  return null
}

export function deletePoint(id) {
  const dev = DB.devices.find(d => d.pointId === id)
  if (dev) dev.pointId = ''
  const point = DB.points.find((item) => item.id === id)
  const region = DB.regions.find((item) => item.id === point?.regionId)
  if (region?.hazardType === 'pit') {
    point.inactive = true
    savePitProject(region.projectId)
    return true
  }
  const idx = DB.points.findIndex(p => p.id === id)
  if (idx !== -1) { DB.points.splice(idx, 1); return true }
  return false
}

function rememberPitDevice(device) {
  if (device.deviceType !== pitDeviceType) return
  const point = DB.points.find((item) => item.id === device.pointId)
  if (point) {
    point.lastDeviceName = device.name
    point.lastDeviceSN = device.deviceNo
  }
}

export function removeDevice(id) {
  const idx = DB.devices.findIndex(d => d.id === id)
  if (idx !== -1) {
    const [device] = DB.devices.splice(idx, 1)
    rememberPitDevice(device)
    try {
      if (device.deviceType === pitDeviceType || isStoredExtraDevice(device)) savePitProject(device.projectId)
    } catch (error) {
      DB.devices.splice(idx, 0, device)
      throw error
    }
    return true
  }
  return false
}

export function getDeviceStats(projectId) {
  const list = getAllDevices(projectId)
  return { total: list.length, online: list.filter(d => d.online).length, offline: list.filter(d => !d.online).length }
}

// ----- 告警规则 -----
export function getAlertRules(projectId, hazardType) {
  ensureSeeded(projectId)
  if (DB.alertRules.length === 0) seedAlertRules(projectId)
  return DB.alertRules.filter(r => r.projectId === projectId && (!hazardType || r.hazardType === hazardType))
}

function seedAlertRules(projectId) {
  const types = ['pit', 'subway', 'formwork']
  const typeLabels = { pit: '深基坑', subway: '地铁铁路', formwork: '高支模' }
  const persons = ['张伟', '李强', '王磊', '陈明']
  
  types.forEach((hazardType) => {
    const regionIds = DB.regions.filter(r => r.projectId === projectId && r.hazardType === hazardType).map(r => r.id)
    const pointIds = DB.points.filter(p => regionIds.includes(p.regionId)).map(p => p.id)
    const devs = DB.devices.filter(d => d.projectId === projectId && pointIds.includes(d.pointId))
    const inds = DB.indicators.filter(i => devs.some(d => d.id === i.deviceId))
    
    if (inds.length === 0) return
    
    const indicators = indicatorDefs[hazardType]
    indicators.forEach((ind, idx) => {
      const relatedInds = inds.filter(i => i.name === ind.name)
      if (relatedInds.length === 0) return
      const person = persons[idx % persons.length]
      DB.alertRules.push({
        id: uid('rule'),
        projectId, hazardType,
        name: `${typeLabels[hazardType]}${ind.name}超限预警`,
        deviceIds: devs.map(d => d.id),
        indicatorIds: relatedInds.map(i => i.id),
        indicatorName: ind.name,
        handler: person,
        pushChannel: idx % 2 === 0 ? ['短信', '站内信'] : ['站内信'],
        thresholdCondition: `> ${ind.alertThreshold} ${ind.unit}`,
        pushRule: '实时推送',
        enabled: idx !== 2,
        createdAt: '2026-07-01 09:00:00',
      })
    })
  })
}

export function saveAlertRule(data, isEdit) {
  if (isEdit) {
    const idx = DB.alertRules.findIndex(r => r.id === data.id)
    if (idx !== -1) { Object.assign(DB.alertRules[idx], data); return DB.alertRules[idx] }
  } else {
    const r = { id: uid('rule'), projectId: data.projectId, createdAt: new Date().toISOString().slice(0, 10), ...data }
    DB.alertRules.push(r)
    return r
  }
}

export function removeAlertRule(id) {
  const idx = DB.alertRules.findIndex(r => r.id === id)
  if (idx !== -1) { DB.alertRules.splice(idx, 1); return true }
  return false
}

// ----- 告警记录 -----
function formatSampleTime(date) {
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
}

export function getAlertRecords(projectId, hazardType, filters = {}) {
  ensureSeeded(projectId)
  ensureAlertRecordsSeeded(projectId)
  
  let list = DB.alertRecords.filter(r => r.projectId === projectId && (!hazardType || r.hazardType === hazardType))
  if (!hazardType || hazardType === 'pit') list.push(...listPitAlerts(projectId))
  if (filters.regionId) list = list.filter(r => r.regionId === filters.regionId)
  if (filters.level) list = list.filter(r => r.level === filters.level)
  if (filters.status) list = list.filter(r => r.status === filters.status)
  if (filters.startTime) list = list.filter(r => r.time >= filters.startTime)
  if (filters.endTime) list = list.filter(r => r.time <= filters.endTime)
  return list.sort((a, b) => b.time.localeCompare(a.time))
}

function seedAlertRecords(projectId) {
  const types = ['pit', 'subway', 'formwork']
  const levels = ['重大预警', '较大预警', '一般预警']
  const typeLabels = { pit: '深基坑', subway: '地铁铁路', formwork: '高支模' }
  const handlers = ['张伟', '李强', '王磊', '陈明']
  const handlingContents = [
    '已现场复核，传感器运行正常，数据已趋于稳定，持续观察中。',
    '安排技术人员现场排查，发现为施工振动干扰，已调整滤波参数，数据恢复正常。',
    '已联系设备厂商远程诊断，确认设备无异常，监测值回落至安全范围，已闭环。',
  ]
  const pitLabels = { 水平位移: '桩（坡）顶水平位移', 竖向位移: '桩（坡）顶沉降', 水位: '地下水位', 支撑轴力: '支撑轴力' }
  const pitMeasures = ['累计变化量', '变化速率']

  types.forEach((hazardType) => {
    const regionIds = DB.regions.filter(r => r.projectId === projectId && r.hazardType === hazardType).map(r => r.id)
    const pointIds = DB.points.filter(p => regionIds.includes(p.regionId)).map(p => p.id)
    const devs = DB.devices.filter(d => d.projectId === projectId && pointIds.includes(d.pointId))
    const inds = DB.indicators.filter(i => devs.some(d => d.id === i.deviceId))
    if (inds.length === 0) return

    const allData = DB.monitorData.filter(m => m.projectId === projectId && pointIds.includes(m.pointId))
    const latestByInd = {}
    allData.forEach(m => {
      if (!latestByInd[m.indicatorId] || m.collectTime > latestByInd[m.indicatorId].collectTime) {
        latestByInd[m.indicatorId] = m
      }
    })
    const latestData = Object.values(latestByInd)
    let pool = latestData.length >= 6 ? latestData : allData
    if (pool.length === 0) return

    const now = new Date()
    for (let i = 0; i < 6; i++) {
      const m = pool[i % pool.length]
      if (!m) continue
      const region = DB.regions.find(r => r.id === m.regionId)
      const device = DB.devices.find(d => d.id === m.deviceId)
      const point = DB.points.find(p => p.id === m.pointId)
      const indicator = DB.indicators.find(i => i.id === m.indicatorId)
      if (!indicator) continue

      const isHandled = i < 3
      const daysAgo = [30, 20, 10][i] || 0
      const hoursAgo = [24, 12, 1][i - 3] || 1
      const time = new Date(now.getTime() - (isHandled ? daysAgo * 86400000 : hoursAgo * 3600000))
      const timeStr = formatSampleTime(time)

      const rule = DB.alertRules.find(r => r.projectId === projectId && r.hazardType === hazardType && r.indicatorName === indicator?.name)
      const isPit = hazardType === 'pit'
      const measure = isPit ? pitMeasures[i % pitMeasures.length] : ''
      const indicatorLabel = isPit ? (pitLabels[indicator.name] || indicator.name) : indicator.name
      const alertType = typeLabels[hazardType] + '预警'

      const currentValue = +Math.max(
        m.value,
        indicator.alertThreshold * (1.08 + (i % 3) * 0.06),
      ).toFixed(1)
      const exceedPct = ((currentValue / indicator.alertThreshold - 1) * 100).toFixed(0)
      const details = [
        indicatorLabel + '当前值' + currentValue + indicator.unit + '，超过预警阈值' + indicator.alertThreshold + indicator.unit + '（超限' + exceedPct + '%），请立即安排人员现场核实处置。',
        indicatorLabel + '监测数据异常，当前读数' + currentValue + indicator.unit + '（阈值' + indicator.alertThreshold + indicator.unit + '），可能原因为施工扰动或传感器异常，建议现场复核。',
        '预警：' + indicatorLabel + '达到' + currentValue + indicator.unit + '，超过预警阈值' + indicator.alertThreshold + indicator.unit + '，请关注趋势变化，必要时采取加固措施。',
      ]

      const images = !isHandled ? ['现场照片_001.jpg', '仪表读数_001.jpg'] : []

      DB.alertRecords.push({
        id: uid('alr'), projectId, hazardType, ruleId: rule?.id || '',
        alertType,
        region: region?.name || '',
        regionId: m.regionId,
        point: point?.name || '',
        deviceName: device?.name || '',
        indicatorName: isPit ? `${indicatorLabel}·${measure}` : indicator.name,
        measure,
        currentValue,
        threshold: indicator.alertThreshold,
        unit: measure === '变化速率' ? indicator.unit + '/d' : indicator.unit || '',
        level: levels[i % levels.length],
        detail: details[i % details.length],
        time: timeStr,
        status: isHandled ? '已处置' : '未处置',
        handler: isHandled ? (rule?.handler || handlers[i % handlers.length]) : '',
        handlingResult: isHandled ? '已处置' : '',
        handlingContent: isHandled ? handlingContents[i % handlingContents.length] : '',
        handlingTime: isHandled ? formatSampleTime(new Date(time.getTime() + (i + 1) * 3600000)) : '',
        handlingAttachments: [],
        handlerPhone: isHandled ? '138****5678' : '',
        images: images,
      })
    }
  })
}

function ensureAlertRecordsSeeded(projectId) {
  if (seededAlertRecordProjects.has(projectId)) return
  seedAlertRecords(projectId)
  seededAlertRecordProjects.add(projectId)
}

function getLatestMonitorData(projectId, hazardType) {
  const regionIds = DB.regions.filter(r => r.projectId === projectId && r.hazardType === hazardType).map(r => r.id)
  const pointIds = DB.points.filter(p => regionIds.includes(p.regionId)).map(p => p.id)
  if (pointIds.length === 0) return []
  const data = DB.monitorData.filter(m => m.projectId === projectId && pointIds.includes(m.pointId))
  // 取每个指标的最新一条
  const latest = {}
  data.forEach(m => {
    if (!latest[m.indicatorId] || m.collectTime > latest[m.indicatorId].collectTime) {
      latest[m.indicatorId] = m
    }
  })
  return Object.values(latest).filter(m => m.value > (DB.indicators.find(i => i.id === m.indicatorId)?.warningThreshold || Infinity))
}

export function handleAlertRecord(id, { result = '已处置', content, attachments = [], handler } = {}) {
  const pit = findPitAlert(id)
  const rec = pit || DB.alertRecords.find((r) => r.id === id)
  if (!rec || rec.status === '已处置') return false
  if (!['已处置', '误报'].includes(result)) return false
  const fileNames = attachments.map((file) => typeof file === 'string' ? file : file?.name || '').filter(Boolean)
  const updates = {
    status: '已处置', handlingResult: result, handlingContent: content || '',
    handlingTime: nowStr(), handlingAttachments: fileNames, handler: handler || rec.handler || '张明',
  }
  if (pit) {
    if (!updatePitAlert(pit, updates)) return false
  } else {
    Object.assign(rec, updates)
  }
  notifyBizAlertDisposed('major', id, {
    operator: updates.handler,
    disposalResult: result,
    disposalNote: content || '',
    attachments: fileNames,
  })
  return true
}

/** 个人中心预警中心演示关联的危大预警记录 id */
export const WC_DEMO_MAJOR_ALERT_ID = 'alr-wc-demo-001'

/**
 * 确保存在可被预警中心关联的危大未处置记录（固定 id，便于闭环演示）
 */
export function ensureWcDemoMajorAlert() {
  ensureSeeded('p-000')
  ensureAlertRecordsSeeded('p-000')
  let rec = DB.alertRecords.find((r) => r.id === WC_DEMO_MAJOR_ALERT_ID)
  if (!rec) {
    rec = {
      id: WC_DEMO_MAJOR_ALERT_ID,
      projectId: 'p-000',
      hazardType: 'pit',
      ruleId: '',
      alertType: '深基坑预警',
      region: '基坑东侧',
      regionId: '',
      point: 'JC-03',
      deviceName: '位移监测点 JC-03',
      indicatorName: '桩（坡）顶水平位移·累计变化量',
      measure: '累计变化量',
      currentValue: 18.5,
      threshold: 15,
      unit: 'mm',
      level: '重大预警',
      detail:
        '深基坑桩（坡）顶水平位移累计变化量超限：基坑东侧监测点当前数值超过预警阈值，请立即安排人员现场核实处置。',
      time: '2026-08-21 08:56:42',
      status: '未处置',
      handler: '',
      handlingResult: '',
      handlingContent: '',
      handlingTime: '',
      handlingAttachments: [],
      handlerPhone: '',
      images: ['现场照片_001.jpg'],
    }
    DB.alertRecords.unshift(rec)
  }
  return rec
}

export function getMajorAlertById(id) {
  return findPitAlert(id) || DB.alertRecords.find((r) => String(r.id) === String(id)) || null
}

// ----- 统计 -----
export function getMonitorStats(projectId, hazardType) {
  const regions = getRegions(projectId, hazardType)
  const points = getPoints(projectId, hazardType)
  const devices = getDevices(projectId, hazardType)
  return { regions: regions.length, points: points.length, devices: devices.length, onlineDevices: devices.filter(d => d.online).length }
}

// ----- 指挥部看板统计 -----
const projectInfo = [
  { id: 'p-000', label: '飞行区跑道延长工程' },
  { id: 'p-001', label: 'T3航站楼扩建工程' },
  { id: 'p-003', label: '新货运站建设工程' },
]

export function getHQProjectStats(hazardType) {
  const projects = hazardType === 'pit'
    ? getProjectSelectOptions().map((item) => ({ id: item.id, label: item.shortName || item.name }))
    : projectInfo
  return projects.map(p => {
    const regions = getRegions(p.id, hazardType)
    const points = hazardType === 'pit'
      ? getPitContext(p.id).points.filter((point) => !point.inactive)
      : getPoints(p.id, hazardType)
    const activeIds = new Set(points.map((point) => point.id))
    const devices = DB.devices.filter((device) => device.projectId === p.id && activeIds.has(device.pointId))
    // 获取今日告警数（当天）
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date())
    const allAlerts = getAlertRecords(p.id, hazardType, {})
    const todayAlerts = allAlerts.filter(a => a.time && a.time.startsWith(today))
    const pendingAlerts = allAlerts.filter(a => a.status === '未处置')
    return {
      projectId: p.id,
      projectName: p.label,
      regionCount: regions.length,
      pointCount: points.length,
      deviceCount: devices.length,
      onlineDeviceCount: devices.filter(d => d.online).length,
      alertCount: allAlerts.length,
      todayAlertCount: todayAlerts.length,
      pendingAlertCount: pendingAlerts.length,
    }
  })
}
