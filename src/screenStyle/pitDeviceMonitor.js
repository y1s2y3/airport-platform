import { getPitContext } from '../mock/majorHazard.js'
import {
  getPitIndicator, getPitInitialValue, listPitAlerts, listPitLedgerRecords, pitLevels,
} from '../mock/deepFoundationPit.js'
import { getPitProfileHistory } from '../utils/pitProfileChart.js'
import { clockText, dayKey } from './dashboardData.js'

export function pitDeviceIndicators(device) {
  const codes = new Set(device?.monitoringItems?.filter(item => item.source === 'device').map(item => item.code))
  return [...codes].map(getPitIndicator).filter(Boolean)
}

const measureLabels = [
  { key: 'cumulative', plain: '累计变化量', extreme: '最大累计变化量' },
  { key: 'delta', plain: '本次变化量', extreme: '最大变化量' },
  { key: 'rate', plain: '变化速率', extreme: '最大变化率' },
]

export function pitMeasureColumns(indicator, depth = '') {
  if (!indicator) return []
  return measureLabels.map(({ key, plain, extreme }) => {
    const label = indicator.profile && depth === '' ? extreme : plain
    const unit = indicator.unit + (key === 'rate' ? '/d' : '')
    return { key, label: label + '（' + unit + '）' }
  })
}

function belongsToDevice(record, device) {
  if (record.example) return true
  if (record.deviceId) return record.deviceId === device.id
  if (record.deviceSN) return record.deviceSN === device.deviceNo
  return record.deviceName === device.name
}

export function getPitDeviceSnapshot(device, indicator, today, now) {
  const asOf = dayKey(now) + ' ' + clockText(now)
  const point = indicator && getPitContext(device.projectId).points.find(item =>
    item.id === device.pointId && item.deviceId === device.id && !item.inactive)
  const ledger = point ? listPitLedgerRecords(device.projectId, [point]) : []
  const records = point ? ledger.filter(record =>
    record.pointId === point.id && record.code === indicator.code && record.source === 'device' &&
    record.time <= asOf && belongsToDevice(record, device)) : []
  const batch = records[0]
  const recordIds = new Set(records.map(record => record.id))
  const alert = point && listPitAlerts(device.projectId).filter(row =>
    row.pointId === point.id && row.code === indicator.code && row.source === 'device' &&
    row.time <= asOf && recordIds.has(row.recordId))
    .sort((a, b) => b.time.localeCompare(a.time) || pitLevels.indexOf(b.level) - pitLevels.indexOf(a.level))[0]
  const columns = pitMeasureColumns(indicator)
  const readings = columns.map(column => ({ ...column, ...batch?.summary?.[column.key] }))
  if (indicator && !indicator.profile) {
    readings.unshift({ key: 'initial', label: '初始值（' + indicator.unit + '）', ...getPitInitialValue(records.at(-1)) })
  }
  const batchesToday = records.filter(record => dayKey(record.time) === today)
  const todayIds = new Set(batchesToday.map(record => record.id))
  return {
    batch, readings, lastOnline: device.lastOnlineTime || '',
    batchesToday,
    profileBatchesToday: indicator?.profile ? getPitProfileHistory(ledger, point?.id).filter(record => todayIds.has(record.id)) : [],
    alert: alert ? {
      title: alert.alertType, metric: alert.indicatorName, current: alert.currentValue,
      threshold: alert.threshold, unit: alert.unit, time: alert.time, level: alert.level,
      status: alert.status, verdict: alert.pitStatus, depth: alert.hits?.[0]?.depth, description: alert.detail,
    } : null,
  }
}

export function pitCumulativeHistoryRows(batches) {
  return batches.map(batch => ({ collectTime: batch.time, cumulative: batch.summary?.cumulative?.value }))
}
