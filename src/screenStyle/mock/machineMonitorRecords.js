/**
 * 机械设备监测台账（大屏演示）
 * 按设备类型生成「当天」的监测记录，列与后台「塔吊 / 升降机 / 桩基机械 / 复合地基机械 / 环境监测」运行监管一致。
 */

export const MONITOR_COLUMNS = {
  塔吊: [
    { key: 'load', label: '载重(t)' },
    { key: 'torque', label: '力矩(tm)' },
    { key: 'rotation', label: '回转(°)' },
    { key: 'height', label: '高度(m)' },
    { key: 'wind', label: '风力(m/s)' },
    { key: 'range', label: '幅度(m)' },
    { key: 'pushTime', label: '推送时间' },
  ],
  升降机: [
    { key: 'load', label: '载重(t)' },
    { key: 'persons', label: '人数' },
    { key: 'height', label: '高度(m)' },
    { key: 'direction', label: '方向' },
    { key: 'pushTime', label: '推送时间' },
  ],
  桩基机械: [
    { key: 'pilePoint', label: '桩点位置' },
    { key: 'groundElev', label: '地面高程(m)' },
    { key: 'tilt', label: '倾角(°)' },
    { key: 'depth', label: '深度(m)' },
    { key: 'current', label: '电流(A)' },
    { key: 'progress', label: '施工进度' },
    { key: 'pushTime', label: '推送时间' },
  ],
  复合地基机械: [
    { key: 'pilePoint', label: '桩点位置' },
    { key: 'groundElev', label: '地面高程(m)' },
    { key: 'current', label: '施工电流(A)' },
    { key: 'material', label: '材料用量(m³)' },
    { key: 'depth', label: '深度(m)' },
    { key: 'pressure', label: '压力(MPa)' },
    { key: 'speed', label: '速率(m/min)' },
    { key: 'pushTime', label: '推送时间' },
  ],
  环境监测设备: [
    { key: 'noise', label: '噪音(db)' },
    { key: 'temperature', label: '环境温度(℃)' },
    { key: 'humidity', label: '环境湿度(%)' },
    { key: 'wind', label: '风速(m/s)' },
    { key: 'pm25', label: 'PM2.5(MG/M³)' },
    { key: 'pm10', label: 'PM10(MG/M³)' },
    { key: 'turbidity', label: '浊度(NTU)' },
    { key: 'pushTime', label: '数据时间' },
  ],
}

const PILE_POINTS = ['A-12', 'B-06', 'A-13', 'B-07', 'C-04']
const COMPOSITE_POINTS = ['C-08', 'D-03', 'C-09', 'D-04', 'E-02']
const DIRECTIONS = ['上升', '下降', '停止']

function seedOf(device) {
  const text = String(device?.id || device?.number || device?.name || 'machine')
  let seed = 0
  for (const ch of text) seed = (seed * 31 + ch.charCodeAt(0)) % 9973
  return seed
}

const round = (value, digits = 2) => Number(value.toFixed(digits))
const between = (seed, index, min, max, digits = 2) =>
  round(min + ((seed * (index + 3) + index * 37) % 1000) / 1000 * (max - min), digits)

function pad(n) {
  return String(n).padStart(2, '0')
}

function timeText(today, hour, minute, second) {
  return `${today} ${pad(hour)}:${pad(minute)}:${pad(second)}`
}

function buildRow(device, type, seed, index, today) {
  const hour = 14 - Math.floor(index / 3)
  const minute = 20 - (index % 3) * 4
  const second = (seed + index * 17) % 60
  const base = { pushTime: timeText(today, hour, minute, second) }
  if (type === '塔吊') {
    return {
      ...base,
      load: between(seed, index, 0, 3.2, 2),
      torque: between(seed, index + 1, 0, 45.6, 2),
      rotation: between(seed, index + 2, 170, 270, 2),
      height: between(seed, index + 3, 25, 37, 2),
      wind: between(seed, index + 4, 2.5, 4.2, 2),
      range: between(seed, index + 5, 28, 42, 2),
    }
  }
  if (type === '升降机') {
    return {
      ...base,
      load: between(seed, index, 0.8, 2.2, 2),
      persons: Math.round(between(seed, index + 1, 6, 15, 0)),
      height: between(seed, index + 2, 17, 56, 1),
      direction: DIRECTIONS[(seed + index) % DIRECTIONS.length],
    }
  }
  if (type === '桩基机械') {
    return {
      ...base,
      pilePoint: PILE_POINTS[(seed + index) % PILE_POINTS.length],
      groundElev: between(seed, index, 26, 29, 2),
      tilt: between(seed, index + 1, 0.2, 0.5, 1),
      depth: between(seed, index + 2, 8, 18.5, 1),
      current: Math.round(between(seed, index + 3, 60, 120, 0)),
      progress: Math.round(between(seed, index + 4, 40, 85, 0)) + '%',
    }
  }
  if (type === '复合地基机械') {
    return {
      ...base,
      pilePoint: COMPOSITE_POINTS[(seed + index) % COMPOSITE_POINTS.length],
      groundElev: between(seed, index, 24.5, 25.4, 2),
      current: Math.round(between(seed, index + 1, 85, 112, 0)),
      material: between(seed, index + 2, 2.8, 4.6, 1),
      depth: between(seed, index + 3, 14, 20.5, 1),
      pressure: between(seed, index + 4, 1.6, 2.3, 1),
      speed: between(seed, index + 5, 0.7, 1.0, 2),
    }
  }
  if (type === '环境监测设备') {
    return {
      ...base,
      noise: between(seed, index, 52, 68, 1),
      temperature: between(seed, index + 1, 18, 25, 1),
      humidity: between(seed, index + 2, 52, 72, 1),
      wind: between(seed, index + 3, 1, 3.6, 2),
      pm25: between(seed, index + 4, 12, 40, 1),
      pm10: between(seed, index + 5, 25, 65, 1),
      turbidity: between(seed, index + 6, 1.5, 9, 2),
    }
  }
  return base
}

const ROW_COUNTS = { 塔吊: 6, 升降机: 5, 桩基机械: 4, 复合地基机械: 4, 环境监测设备: 6 }

/** 设备当天的监测记录（时间倒序） */
export function getMachineMonitorRecords(device, today, asOf) {
  const type = device?.type
  const columns = MONITOR_COLUMNS[type]
  if (!columns) return []
  const seed = seedOf(device)
  const count = ROW_COUNTS[type] || 4
  const rows = Array.from({ length: count }, (_, index) => ({
    id: `${device.id}-mr-${index + 1}`,
    deviceName: device.name,
    deviceSN: device.number,
    ...buildRow(device, type, seed, index, today),
  }))
  if (!asOf || asOf.slice(0, 10) !== today || rows[0].pushTime <= asOf) return rows
  // 演示记录以北京时间的墙上时间计算，避免尚未到采集时刻时展示未来读数。
  const toMs = text => Date.parse(text.replace(' ', 'T') + 'Z')
  const delta = toMs(rows[0].pushTime) - toMs(asOf)
  if (!Number.isFinite(delta)) return rows
  return rows.map(row => ({
    ...row, pushTime: new Date(toMs(row.pushTime) - delta).toISOString().slice(0, 19).replace('T', ' '),
  })).filter(row => row.pushTime.startsWith(today))
}

export function getMachineTrendExamples(device, times) {
  const seed = seedOf(device)
  const type = device.type
  const pilePoints = type === '桩基机械' ? PILE_POINTS : type === '复合地基机械' ? COMPOSITE_POINTS : null
  const batchSize = Math.max(1, Math.ceil(times.length / 2))
  return times.map((pushTime, index) => {
    const row = { ...buildRow(device, type, seed, index, pushTime.slice(0, 10)), pushTime }
    if (pilePoints) {
      const batch = Math.floor(index / batchSize)
      row.pilePoint = pilePoints[(seed + batch) % pilePoints.length]
    }
    return row
  }).reverse()
}

export function getMonitorColumns(type) {
  return MONITOR_COLUMNS[type] || []
}
