import { getProjectAttendanceAccessEvents, getProjectTurnstiles } from '../mock/laborAttendanceDetail.js'
import { getProjectAccessRecords, getProjectVehicleDevices } from '../mock/vehicleManagement.js'
import { clockText, dayKey, displayTime } from './dashboardData.js'

export function getMapAccessDevices(projectId, kind) {
  if (kind === 'personnel') return getProjectTurnstiles(projectId)
  return getProjectVehicleDevices(projectId).filter(device => device.device_type === '道闸车牌识别设备').map(device => ({
    id: device.id,
    name: device.location ? `${device.location}道闸` : device.name,
    ledgerName: device.name,
    number: device.device_no,
    status: device.online ? '在线' : '离线',
  }))
}

export function getMapAccessEvents(projectId, device, kind, today, now) {
  const isVehicle = kind === 'vehicle'
  const records = isVehicle ? getProjectAccessRecords(projectId, today) : getProjectAttendanceAccessEvents(projectId, today)
  const asOf = `${dayKey(now)} ${clockText(now)}`
  return records.flatMap(row => {
    const time = displayTime(row.record_time)
    const matchesDevice = isVehicle && row.gate_id ? row.gate_id === device.id : row.gate_name === device.name
    if (!matchesDevice || dayKey(time) !== today || time > asOf) return []
    return [{
      id: row.id,
      subject: isVehicle ? row.plate_no : row.name,
      vehicleType: row.vehicle_type,
      direction: row.direction,
      time,
      photoUrl: row.photo_url,
      example: Boolean(row.example),
    }]
  }).sort((a, b) => b.time.localeCompare(a.time))
}
