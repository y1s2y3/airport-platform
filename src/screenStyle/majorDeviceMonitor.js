import { getMonitorData, indicatorDefs } from '../mock/majorHazard.js'

export function getMajorMonitorColumns(type) {
  return [
    ...(indicatorDefs[type] ?? []).map(({ name, unit }) => ({ key: name, label: unit ? name + '（' + unit + '）' : name })),
    { key: 'collectTime', label: '采集时间' },
  ]
}

export function getMajorDeviceMonitorRecords(device, today) {
  if (!device.id || !device.projectId || !device.type || !today) return []
  const data = getMonitorData(device.projectId, device.type, {
    deviceId: device.id,
    startTime: today + ' 00:00:00',
    endTime: today + ' 23:59:59',
  })
  const indicatorNames = new Map((device.indicators ?? []).map(indicator => [indicator.id, indicator.name]))
  const byTime = new Map()
  for (const sample of data) {
    const name = indicatorNames.get(sample.indicatorId)
    if (!name) continue
    if (!byTime.has(sample.collectTime)) {
      byTime.set(sample.collectTime, {
        id: sample.collectTime,
        collectTime: sample.collectTime,
        deviceName: device.name,
        deviceSN: device.deviceNo,
        regionName: device.regionName,
        pointName: device.pointName,
      })
    }
    const row = byTime.get(sample.collectTime)
    if (!Object.hasOwn(row, name)) row[name] = sample.value
  }
  return [...byTime.values()]
}
