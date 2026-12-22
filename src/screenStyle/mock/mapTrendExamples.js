import { clockText, dayKey } from '../dashboardData.js'

export function exampleTrendTimes(today, now, count = 12) {
  if (today !== dayKey(now)) return []
  const midnight = Date.parse(today + 'T00:00:00Z')
  const elapsed = (Date.parse(today + 'T' + clockText(now) + 'Z') - midnight) / 1000
  const end = Math.min(16 * 3600, elapsed >= 60 ? Math.floor(elapsed / 60) * 60 : elapsed)
  const start = Math.min(6 * 3600, Math.floor(end / 4))
  const available = Math.min(count, end - start + 1)
  return Array.from({ length: available }, (_, index) => {
    const offset = Math.round(start + (end - start) * index / Math.max(1, available - 1))
    return new Date(midnight + offset * 1000).toISOString().slice(0, 19).replace('T', ' ')
  })
}

const majorRanges = {
  formwork: { 沉降: [0.8, 4], 位移: [1.2, 5], 倾斜: [0.1, 0.8] },
  subway: { 沉降: [1.2, 5], 水平位移: [0.8, 4], 振动: [0.2, 1.1] },
}

const trendShape = [0, .12, .29, .22, .44, .37, .65, .51, .78, .72, .93, .85]
const deviceOffset = device => Array.from(String(device.id || device.name || '')).reduce((sum, char) => sum + char.charCodeAt(0), 0)
const rounded = value => Number(value.toFixed(2))

export function majorTrendExamples(device, columns, times) {
  const seed = deviceOffset(device)
  return times.map((collectTime, index) => ({
    collectTime,
    ...Object.fromEntries(columns.flatMap(({ key }, columnIndex) => {
      const range = majorRanges[device.type]?.[key]
      if (!range) return []
      const [low, high] = range
      const fraction = trendShape[index] * .7 + ((seed + columnIndex * 3) % 5) * .05
      return [[key, rounded(low + (high - low) * fraction)]]
    })),
  }))
}

export function pitTrendExamples(device, indicator, times) {
  if (!indicator) return []
  const seed = deviceOffset(device)
  const scale = indicator.code === 'brace' ? 35 : indicator.code === 'water' ? 6 : 1
  if (!indicator.profile) return times.map((collectTime, index) => ({
    collectTime,
    cumulative: rounded(scale * ((seed % 5) * .2 - 1 - trendShape[index] * 3)),
  }))

  return times.slice(-5).map((time, index) => ({
    id: time,
    seq: index + 1,
    time,
    samples: Array.from({ length: 21 }, (_, sampleIndex) => {
      const depth = sampleIndex / 2
      const cumulative = rounded((.3 + index * .36) * depth * Math.cos(depth / 4 + (seed % 5) * .13))
      return { depth, cumulative }
    }),
  })).reverse()
}