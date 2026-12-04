const hasReading = value => value != null && value !== ''

export function formatMachineAlertMetric(name, unit) {
  if (!name) return '—'
  if (!unit || name.endsWith(`(${unit})`) || name.endsWith(`（${unit}）`)) return name
  return `${name}(${unit})`
}

export function formatMachineAlertValue(value, unit) {
  if (!hasReading(value)) return '—'
  return unit ? `${value} ${unit}` : String(value)
}

export function formatMachineAlertComparison(current, threshold, unit) {
  if (!hasReading(current) && !hasReading(threshold)) return '—'
  const comparison = `${formatMachineAlertValue(current)} / ${formatMachineAlertValue(threshold)}`
  return unit ? `${comparison} ${unit}` : comparison
}
