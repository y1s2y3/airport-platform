export function getPitProfileHistory(records, pointId) {
  if (!pointId) return []
  return records.filter(record => record.pointId === pointId && record.code === 'inclinometer')
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((record, index) => ({ ...record, seq: index + 1 }))
    .reverse()
}

export function getPitProfileSeries(history, selectedCounts) {
  const selected = new Set(selectedCounts)
  return history.filter(record => selected.has(record.seq)).map(record => ({
    name: String(record.seq),
    type: 'line',
    data: (record.samples || [])
      .filter(sample => Number.isFinite(sample.depth) && Number.isFinite(sample.cumulative))
      .sort((a, b) => a.depth - b.depth)
      .map(sample => [sample.cumulative, sample.depth]),
    symbol: 'circle',
    symbolSize: 3.5,
    connectNulls: false,
    lineStyle: { width: 1.6 },
  }))
}

export function getPitProfileAxes(series) {
  const depths = series.flatMap(line => line.data.map(([, depth]) => depth))
  return {
    xAxis: {
      type: 'value', name: '累计变化量（mm）', nameLocation: 'middle', nameGap: 30, scale: true,
      splitLine: { lineStyle: { type: 'dashed' } },
    },
    yAxis: {
      type: 'value', name: '深度（m）', inverse: true, min: 0, max: Math.max(10, ...depths), interval: 0.5,
      splitLine: { lineStyle: { type: 'dashed' } },
    },
  }
}
