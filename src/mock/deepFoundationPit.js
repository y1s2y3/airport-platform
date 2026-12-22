export const pitIndicators = [
  { code: 'surface', label: '地表沉降', unit: 'mm' },
  { code: 'water', label: '地下水位', unit: 'mm' },
  { code: 'column', label: '立柱沉降', unit: 'mm' },
  { code: 'inclinometer', label: '深层水平位移', unit: 'mm', profile: true },
  { code: 'brace', label: '支撑轴力', unit: 'kN' },
  { code: 'topSettlement', label: '桩（坡）顶沉降', unit: 'mm' },
  { code: 'topHorizontal', label: '桩（坡）顶水平位移', unit: 'mm' },
]

export const pitStatus = { normal: '正常', warning: '超预警', control: '超控制', unknown: '未判定' }
export const pitLevels = ['一般预警', '较大预警', '重大预警']
export const pitMeasures = { cumulative: '累计变化量', rate: '变化速率' }
export const pitSources = { thirdParty: '第三方成果', device: '设备采集' }
export const pitAlertType = '深基坑监测'
export const pitAlertConditions = ['大于', '小于', '大于等于', '小于等于', '等于', '不等于']
const absoluteConditions = ['绝对值大于', '绝对值大于等于']
const storageKey = 'airport.deepFoundationPit.v1'
const store = readStorage()
const platformSummaryEvents = new EventTarget()

function readStorage() {
  try {
    return JSON.parse(globalThis.localStorage?.getItem(storageKey) || '{}') || {}
  } catch {
    return {}
  }
}

function projectData(projectId) {
  return store[projectId] ??= { templates: [], records: [], alerts: [], site: null }
}

export function persistPitData() {
  globalThis.localStorage?.setItem(storageKey, JSON.stringify(store))
}

export function subscribePitPlatformSummary(listener) {
  const onUpdate = (event) => listener(event.detail)
  platformSummaryEvents.addEventListener('update', onUpdate)
  return () => platformSummaryEvents.removeEventListener('update', onUpdate)
}

export function receivePitPlatformSummary(projectId, code, payload) {
  const time = measureTime(payload?.time)
  if (!projectId || !getPitIndicator(code) || !time) throw new Error('设备平台汇总缺少有效项目、监测项或时间')
  const data = projectData(projectId)
  const previous = data.platformSummaries
  if (previous?.[code]?.time > time) return false
  const metrics = Object.fromEntries(['cumulative', 'delta', 'rate'].map((key) => {
    const metric = payload[key]
    if (metric == null) return [key, null]
    if (!Number.isFinite(metric.value) || typeof metric.point !== 'string' || !metric.point.trim()) {
      throw new Error('设备平台汇总缺少有效数值或测点编号')
    }
    return [key, { value: metric.value, point: metric.point }]
  }))
  data.platformSummaries = { ...previous, [code]: { time, ...metrics } }
  try {
    persistPitData()
  } catch (error) {
    data.platformSummaries = previous
    throw error
  }
  platformSummaryEvents.dispatchEvent(new CustomEvent('update', { detail: { projectId, code } }))
  return true
}

export function getPitPlatformSummary(projectId, code, points = []) {
  const data = projectData(projectId)
  const received = data.platformSummaries?.[code]
  if (received) return received
  // 前端演示使用独立的模拟汇总。实际采集序列须等待设备平台推送。
  const collectedPointIds = new Set(data.records.filter((row) => row.code === code).map((row) => row.pointId))
  const result = {}
  for (const point of points) {
    if (collectedPointIds.has(point.id)) continue
    const monitoringItems = point.monitoringItems?.filter((item) => item.code === code)
    if (!monitoringItems?.length) continue
    const latest = examplePitRecords([{ ...point, monitoringItems }]).at(-1)
    if (!latest) continue
    for (const key of ['cumulative', 'delta', 'rate']) {
      const value = latest.summary[key]?.value
      if (Number.isFinite(value) && (!result[key] || Math.abs(value) > Math.abs(result[key].value))) {
        result[key] = { value, point: point.name }
      }
    }
  }
  return result
}

export function savedPitDevices() {
  return Object.values(store).flatMap(({ site }) =>
    site ? [...Object.values(site.bindings || {}), ...(site.extraDevices || [])] : [])
}

export function getPitSite(projectId) {
  return projectData(projectId).site
}

export function savePitSite(projectId, site) {
  const data = projectData(projectId)
  const previous = data.site
  data.site = structuredClone(site)
  try {
    persistPitData()
  } catch (error) {
    data.site = previous
    throw error
  }
}

export function getPitIndicator(code) {
  return pitIndicators.find((item) => item.code === code)
}

function legacyTrigger(template) {
  if (template.comparison === 'lower') return template.inclusive ? '小于等于' : '小于'
  const direction = template.comparison === 'absolute' ? '绝对值大于' : '大于'
  return template.inclusive ? direction + '等于' : direction
}

export function listPitAlertRules(projectId, devices = []) {
  const data = projectData(projectId)
  const saved = data.rules || []
  const legacy = data.templates.filter((template) => !saved.some((rule) => rule.id === template.id)).map((template) => {
    const bound = devices.filter((device) => device.monitoringItems?.some((item) => item.templateId === template.id))
    const thresholds = Object.keys(pitMeasures).flatMap((measure) => ['Warning', 'Control'].flatMap((stage) => {
      const threshold = template[measure + stage]
      if (!Number.isFinite(threshold)) return []
      return [{
        indicator: template.code, measure, threshold, stage, condition: legacyTrigger(template),
        level: stage === 'Control' ? template.controlLevel : template.warningLevel,
      }]
    }))
    return {
      id: template.id, name: template.name, version: template.version, legacy: true,
      devices: bound.map((device) => device.id), deviceNames: bound.map((device) => device.name),
      handler: [], enabled: true, thresholds, remindInterval: 30, autoPush: false,
      combine: template.combine, rateBasis: template.rateBasis,
    }
  })
  return [...saved, ...legacy]
}

function validateGradedThresholds(thresholds) {
  const groups = new Map()
  for (const row of thresholds) {
    const key = [row.indicator, row.measure].join('/')
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(row)
  }
  for (const rows of groups.values()) {
    if (rows.length < 2) continue
    const { indicator, measure, condition } = rows[0]
    const label = getPitIndicator(indicator).label + '·' + pitMeasures[measure]
    if (new Set(rows.map((row) => row.level)).size !== rows.length) {
      throw new Error(label + '的同一预警等级只能配置一条条件')
    }
    if (rows.some((row) => row.condition !== condition)) {
      throw new Error(label + '的分级阈值须使用相同的比较条件')
    }
    if (['等于', '不等于'].includes(condition)) {
      throw new Error(label + '的“等于”和“不等于”仅支持单级条件')
    }
    rows.sort((a, b) => pitLevels.indexOf(a.level) - pitLevels.indexOf(b.level))
    const descending = condition.startsWith('小于')
    if (rows.slice(1).some((row, index) => descending
      ? row.threshold >= rows[index].threshold
      : row.threshold <= rows[index].threshold)) {
      throw new Error(label + (descending ? '的阈值须随等级升高严格递减' : '的阈值须随等级升高严格递增'))
    }
  }
}

export function savePitAlertRule(projectId, input, devices, points = []) {
  const data = projectData(projectId)
  const rules = data.rules || []
  const existing = listPitAlertRules(projectId, devices)
  const prior = existing.find((rule) => rule.id === input.id)
  if (input.id && !prior) throw new Error('该预警配置已不存在')
  const applyAll = Boolean(input.applyAll)
  const selectedIds = applyAll ? [] : [...new Set(input.devices)]
  const deviceItems = (device) => device.monitoringItems?.length
    ? device.monitoringItems.map((item) => item.code)
    : (device.monitoringCode ? [device.monitoringCode] : [])
  let available = []
  let indicators
  if (applyAll) {
    indicators = new Set(input.thresholds.map((row) => row.indicator).filter(Boolean))
    if (!indicators.size || [...indicators].some((code) => !getPitIndicator(code))) {
      throw new Error('请至少选择一个有效的深基坑监测项')
    }
    if (existing.some((rule) => rule.id !== input.id && rule.applyAll)) {
      throw new Error('已存在全局深基坑预警规则，请在原规则中修改')
    }
  } else {
    available = devices.filter((device) => deviceItems(device).length > 0 && selectedIds.includes(device.id))
    if (!selectedIds.length || available.length !== selectedIds.length) throw new Error('请选择已经配置监测项的深基坑设备')
    if (existing.some((rule) => rule.id !== input.id && !rule.applyAll && rule.devices.some((id) => selectedIds.includes(id)))) {
      throw new Error('所选设备已有深基坑预警规则，请在原规则中修改')
    }
    indicators = new Set(available.flatMap(deviceItems))
  }
  const conditionKeys = new Set()
  const thresholds = input.thresholds.map((row) => {
    const { indicator, measure, condition, stage, level } = row
    const threshold = numberFrom(String(row.threshold ?? '').trim().replace(/^[−－]/, '-'), '阈值')
    const retainedAbsolute = absoluteConditions.includes(condition) && prior?.thresholds.some((previous) =>
      previous.indicator === indicator && previous.measure === measure && previous.condition === condition &&
      previous.stage === stage && previous.level === level && previous.threshold === threshold)
    if (!getPitIndicator(indicator) || !indicators.has(indicator) || !Object.hasOwn(pitMeasures, measure) ||
      !['Warning', 'Control'].includes(stage) ||
      !pitLevels.includes(level) || threshold == null) {
      throw new Error('请填写有效的预警指标、判定数据、阈值、档位和等级')
    }
    if (!pitAlertConditions.includes(condition) && !retainedAbsolute) {
      throw new Error('请选择带符号的比较条件。旧绝对值条件可以原样保留')
    }
    if (!applyAll) {
      const key = [indicator, measure, stage].join('/')
      if (conditionKeys.has(key)) throw new Error('同一监测项、判定数据和档位只允许配置一条条件')
      conditionKeys.add(key)
    }
    return { indicator, measure, condition, threshold, stage, level }
  })
  if (applyAll) validateGradedThresholds(thresholds)
  if (!applyAll && [...indicators].some((indicator) => !thresholds.some((row) => row.indicator === indicator))) {
    throw new Error('请为每种所选设备的监测项配置至少一条条件')
  }
  const next = {
    id: prior?.id || makePitId(), name: prior?.name || pitAlertType, version: (prior?.version || 0) + 1,
    applyAll,
    devices: applyAll ? [] : selectedIds,
    deviceNames: applyAll ? ['全部设备'] : selectedIds.map((id) => available.find((device) => device.id === id).name),
    handler: [...input.handler],
    enabled: Boolean(input.enabled), thresholds, remindInterval: input.remindInterval, autoPush: input.autoPush,
    updatedBy: input.updatedBy, updatedAt: input.updatedAt,
    combine: applyAll ? 'any' : (prior?.combine || 'any'), rateBasis: prior?.rateBasis || 'source',
  }
  const previousAlerts = data.alerts
  data.rules = [next, ...rules.filter((rule) => rule.id !== next.id)]
  try {
    if (next.applyAll && points.length) {
      const retained = previousAlerts.filter((alert) => !alert.demo || alert.ruleId !== next.id || alert.status === '已处置')
      const existingKeys = new Set(retained.filter((alert) => alert.demo).map(demoAlertKey))
      const generated = demoRuleAlerts(projectId, points, next)
      data.alerts = [...retained, ...generated.filter((alert) => !existingKeys.has(demoAlertKey(alert)))]
    }
    persistPitData()
  } catch (error) {
    data.rules = rules
    data.alerts = previousAlerts
    throw error
  }
  return next
}

export function removePitAlertRule(projectId, id) {
  const data = projectData(projectId)
  const previous = { rules: data.rules || [], templates: data.templates, alerts: data.alerts }
  data.alerts = data.alerts.filter((alert) => !alert.demo || alert.ruleId !== id || alert.status === '已处置')
  data.rules = previous.rules.filter((rule) => rule.id !== id)
  data.templates = previous.templates.filter((template) => template.id !== id)
  try {
    persistPitData()
  } catch (error) {
    Object.assign(data, previous)
    throw error
  }
}

export function listPitTemplates(projectId) {
  return projectData(projectId).templates.slice()
}

export function makePitId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`
}

export function blankPitTemplate() {
  return {
    name: '', code: '', comparison: 'absolute', inclusive: true, combine: 'any',
    rateBasis: 'source', warningLevel: '', controlLevel: '',
    cumulativeWarning: null, cumulativeControl: null, rateWarning: null, rateControl: null,
  }
}

export function savePitTemplate(projectId, input) {
  const data = projectData(projectId)
  const existing = data.templates.find((item) => item.id === input.id)
  const name = input.name.trim()
  if (!name || !getPitIndicator(input.code)) throw new Error('请输入模板名称并选择监测项')
  if (existing && existing.code !== input.code) throw new Error('已保存模板的监测项不能变更')
  if (data.templates.some((item) => item.id !== input.id && item.code === input.code && item.name === name)) {
    throw new Error('同一监测项下已有同名模板')
  }
  const measures = Object.keys(pitMeasures).filter((key) => input[`${key}Warning`] != null || input[`${key}Control`] != null)
  if (!measures.length) throw new Error('至少配置一项判定指标')
  for (const key of measures) {
    const warning = input[`${key}Warning`]
    const control = input[`${key}Control`]
    if (!Number.isFinite(warning) || !Number.isFinite(control) ||
      (input.comparison === 'lower' ? control >= warning : control <= warning) ||
      (input.comparison === 'absolute' && warning < 0)) {
      throw new Error(`${pitMeasures[key]}需填写有效的预警值和控制值，且控制条件应更严格`)
    }
  }
  if (!pitLevels.includes(input.warningLevel) || !pitLevels.includes(input.controlLevel) ||
    pitLevels.indexOf(input.controlLevel) < pitLevels.indexOf(input.warningLevel)) {
    throw new Error('请选择推送等级，超控制对应的等级不得低于超预警')
  }
  const next = { ...input, id: existing?.id || makePitId(), name, version: (existing?.version || 0) + 1 }
  const previous = data.templates
  data.templates = [...previous.filter((item) => item.id !== next.id), next]
  try {
    persistPitData()
  } catch (error) {
    data.templates = previous
    throw error
  }
  return next
}

function compareValue(value, threshold, { comparison, inclusive }) {
  if (comparison === 'lower') return inclusive ? value <= threshold : value < threshold
  const compared = comparison === 'absolute' ? Math.abs(value) : value
  return inclusive ? compared >= threshold : compared > threshold
}

function checkSamples(samples, template) {
  if (!template) return { status: pitStatus.unknown, hits: [] }
  const measures = Object.keys(pitMeasures).filter((key) => template[`${key}Warning`] != null)
  const levels = ['Control', 'Warning']
  const checks = samples.flatMap((sample) => levels.map((level) => {
    const available = measures.filter((key) => Number.isFinite(sample[key]))
    const hits = available.filter((key) => compareValue(sample[key], template[`${key}${level}`], template))
    return {
      level,
      passed: template.combine === 'all' ? hits.length === measures.length : hits.length > 0,
      incomplete: available.length < measures.length,
      hits: hits.map((key) => ({ key, value: sample[key], threshold: template[`${key}${level}`], depth: sample.depth ?? null, level })),
    }
  }))
  const hits = checks.filter((check) => check.passed).flatMap((check) => check.hits)
  if (hits.some((hit) => hit.level === 'Control')) return { status: pitStatus.control, hits }
  if (hits.length) return { status: pitStatus.warning, hits }
  return { status: checks.some((check) => check.incomplete) ? pitStatus.unknown : pitStatus.normal, hits: [] }
}

function matchesCondition(value, condition, threshold) {
  switch (condition) {
    case '大于': return value > threshold
    case '小于': return value < threshold
    case '大于等于': return value >= threshold
    case '小于等于': return value <= threshold
    case '等于': return value === threshold
    case '不等于': return value !== threshold
    case '绝对值大于': return Math.abs(value) > threshold
    case '绝对值大于等于': return Math.abs(value) >= threshold
    default: return false
  }
}

function checkRuleSamples(samples, rule) {
  const rows = rule?.enabled ? rule.thresholds : []
  if (!rows.length) return { status: pitStatus.unknown, hits: [] }
  const byStage = ['Control', 'Warning'].map((stage) => rows.filter((row) => row.stage === stage))
  const hits = samples.flatMap((sample) => byStage.flatMap((stageRows) => {
    const matched = stageRows.filter((row) => Number.isFinite(sample[row.measure]) && matchesCondition(sample[row.measure], row.condition, row.threshold))
    if (rule.combine === 'all' && matched.length !== stageRows.length) return []
    return matched.map((row) => ({
      key: row.measure, value: sample[row.measure], threshold: row.threshold,
      depth: sample.depth ?? null, level: row.stage, alertLevel: row.level,
    }))
  }))
  if (hits.some((hit) => hit.level === 'Control')) return { status: pitStatus.control, hits }
  if (hits.length) return { status: pitStatus.warning, hits }
  const incomplete = samples.some((sample) => rows.some((row) => !Number.isFinite(sample[row.measure])))
  return { status: incomplete ? pitStatus.unknown : pitStatus.normal, hits: [] }
}

function largest(samples, key) {
  return samples.reduce((best, sample) => {
    if (!Number.isFinite(sample[key])) return best
    return !best || Math.abs(sample[key]) > Math.abs(best[key]) ? sample : best
  }, null)
}

export function summarizePitSamples(samples) {
  return Object.fromEntries(['cumulative', 'delta', 'rate'].map((key) => {
    const extreme = largest(samples, key)
    return [key, { value: extreme?.[key] ?? null, depth: extreme?.depth ?? null }]
  }))
}

function measureTime(value) {
  const normalized = String(value || '').trim().replace('T', ' ')
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2})?$/.test(normalized)) return ''
  const full = normalized.length === 16 ? `${normalized}:00` : normalized
  const utc = new Date(full.replace(' ', 'T') + 'Z')
  if (Number.isNaN(utc.getTime()) || utc.toISOString().slice(0, 19).replace('T', ' ') !== full) return ''
  return full
}

function elapsedDays(time, priorTime) {
  return (Date.parse(time.replace(' ', 'T') + 'Z') - Date.parse(priorTime.replace(' ', 'T') + 'Z')) / 86400000
}

function numberFrom(value, label) {
  if (value == null || String(value).trim() === '') return null
  const number = Number(value)
  if (!Number.isFinite(number)) throw new Error(`${label}必须为数值`)
  return number
}

function readSample(row, profile) {
  const depth = numberFrom(row.depth, '深度')
  if (profile ? depth == null || depth < 0 : depth != null) throw new Error(profile ? '深层水平位移须填写非负深度' : '该监测项无需填写深度')
  const sample = {
    depth,
    reading: numberFrom(row.reading, '读数'),
    baseline: numberFrom(row.baseline, '基准值'),
    cumulative: numberFrom(row.cumulative, '累计变化量'),
    delta: numberFrom(row.delta, '本次变化量'),
    rate: numberFrom(row.rate, '变化速率'),
  }
  if (['reading', 'cumulative', 'delta', 'rate'].every((key) => sample[key] == null)) throw new Error('请填写监测成果')
  return sample
}

function fillChanges(input, prior, days, rateBasis) {
  const sample = { ...input, baseline: input.baseline ?? prior?.baseline ?? null }
  if (sample.cumulative == null && sample.reading != null && sample.baseline != null) {
    sample.cumulative = Number((sample.reading - sample.baseline).toFixed(6))
  }
  if (sample.delta == null && sample.cumulative != null && prior?.cumulative != null && sample.baseline === prior.baseline) {
    sample.delta = Number((sample.cumulative - prior.cumulative).toFixed(6))
  }
  if (sample.rate == null && sample.delta != null && days > 0 && ['elapsed', 'minDay'].includes(rateBasis)) {
    sample.rate = Number((sample.delta / (rateBasis === 'minDay' ? Math.max(1, days) : days)).toFixed(6))
  }
  return sample
}

function recordKey(pointId, code, time) {
  return `${pointId}/${code}/${time}`
}

function seriesKey(pointId, code) {
  return `${pointId}/${code}`
}

export function listPitRecords(projectId) {
  return projectData(projectId).records.slice()
}

export function listPitLedgerRecords(projectId, points) {
  const collected = listPitRecords(projectId)
  const actual = new Set(collected.map(({ pointId, code }) => seriesKey(pointId, code)))
  const examples = examplePitRecords(points).filter(({ pointId, code }) => !actual.has(seriesKey(pointId, code)))
  return [...collected, ...examples].sort((a, b) => b.time.localeCompare(a.time))
}

export function getPitInitialValue(record) {
  const depth = record?.summary?.cumulative?.depth
  const samples = record?.samples || []
  const sample = depth == null ? samples[0] : samples.find(item => item.depth === depth)
  return { value: sample?.baseline ?? (record?.example ? 0 : null), depth: sample?.depth ?? null }
}

export function listPitAlerts(projectId) {
  const alerts = projectData(projectId).alerts
  for (const alert of alerts) {
    if (!alert.indicatorName || alert.indicatorName.includes('·')) continue
    const measure = Object.values(pitMeasures).find((label) => alert.detail?.startsWith(label))
    if (measure) alert.indicatorName += '·' + measure
  }
  return alerts.slice()
}

export function findPitAlert(id) {
  return Object.values(store).flatMap((data) => data.alerts).find((alert) => alert.id === id) || null
}

export function updatePitAlert(alert, updates) {
  const alerts = projectData(alert.projectId).alerts
  const index = alerts.indexOf(alert)
  if (index === -1) return null
  const updated = { ...alert, ...updates }
  alerts[index] = updated
  try {
    persistPitData()
  } catch (error) {
    alerts[index] = alert
    throw error
  }
  return updated
}

function createBatchAlerts(projectId, batch, point, rule) {
  const hitLevel = (hit) => hit.alertLevel || rule?.[hit.level === 'Control' ? 'controlLevel' : 'warningLevel']
  const strongest = new Map()
  for (const hit of batch.hits) {
    const previous = strongest.get(hit.key)
    if (!previous) {
      strongest.set(hit.key, hit)
      continue
    }
    const rank = pitLevels.indexOf(hitLevel(hit)) - pitLevels.indexOf(hitLevel(previous))
    if (rank > 0 || (rank === 0 && hit.level === 'Control' && previous.level !== 'Control')) {
      strongest.set(hit.key, hit)
    }
  }

  const indicator = getPitIndicator(batch.code)
  const id = 'pit-alert:' + projectId + ':' + batch.id
  // 第三方只上报批次结论时，没有可拆分的判定数据。
  const alerts = strongest.size ? [...strongest.values()] : [null]
  return alerts.map((hit) => {
    const status = hit ? (hit.level === 'Control' ? pitStatus.control : pitStatus.warning) : batch.status
    const indicatorName = hit ? indicator.label + '·' + pitMeasures[hit.key] : indicator.label
    const level = batch.officialStatus
      ? batch.officialLevel || ''
      : hit ? hitLevel(hit) : rule?.[status === pitStatus.control ? 'controlLevel' : 'warningLevel']
    return {
      id: hit ? id + ':' + hit.key : id,
      recordId: batch.id, code: batch.code, measure: hit?.key ?? null, projectId, hazardType: 'pit',
      regionId: point.regionId, region: point.regionName, pointId: point.id, point: point.name,
      deviceName: point.deviceName || '', indicatorName,
      alertType: '深基坑' + indicator.label + status,
      pitStatus: status, ruleId: rule?.id || '', ruleVersion: rule?.version ?? null,
      ruleName: rule?.name || '', hits: hit ? [hit] : [],
      currentValue: hit?.value ?? null, threshold: hit?.threshold ?? null,
      unit: hit ? indicator.unit + (hit.key === 'rate' ? '/d' : '') : '',
      level,
      detail: batch.officialStatus ? batch.basis : (hit ? pitMeasures[hit.key] + status : ''),
      time: batch.time, status: '未处置', source: batch.source, handler: rule?.handler?.join('、') || '',
    }
  })
}

function demoAlertKey(alert) {
  // 已处置的旧演示预警沿用原 ID，判定数据可从原有展示字段还原。
  const measure = alert.measure ?? Object.keys(pitMeasures).find((key) =>
    alert.indicatorName?.endsWith('·' + pitMeasures[key]) || alert.detail?.startsWith(pitMeasures[key]))
  return JSON.stringify([alert.recordId, measure])
}

export function importPitRecords(projectId, rows, points) {
  const data = projectData(projectId)
  const pending = new Map()
  rows.forEach((row, index) => {
    try {
      const point = points.find((item) => !item.inactive && !item.example && item.regionName === row.region && item.name === row.point)
      const indicator = pitIndicators.find((item) => item.label === row.indicator || item.code === row.indicator)
      const config = point?.monitoringItems?.find((item) => item.code === indicator?.code)
      const time = measureTime(row.time)
      if (!config || !time) throw new Error('请核对区域、点号、已配置的监测项及监测时间')
      if (!Object.hasOwn(pitSources, config.source)) throw new Error('测点缺少有效的成果来源')
      const officialStatus = row.officialStatus || ''
      const officialLevel = row.officialLevel || ''
      const basis = row.basis || ''
      if (officialStatus && (config.source !== 'thirdParty' || !Object.values(pitStatus).includes(officialStatus))) {
        throw new Error('仅第三方成果可填入第三方判定，且状态必须有效')
      }
      if ((officialStatus === pitStatus.warning || officialStatus === pitStatus.control) && !basis) throw new Error('超限的第三方成果需填写判定依据')
      if (officialLevel && (![pitStatus.warning, pitStatus.control].includes(officialStatus) || !pitLevels.includes(officialLevel))) throw new Error('第三方预警等级无效')
      const id = recordKey(point.id, indicator.code, time)
      const sample = readSample(row, indicator.profile)
      const batch = pending.get(id) || { id, point, code: indicator.code, time, config, officialStatus, officialLevel, basis, inputs: [] }
      if (batch.inputs.some((item) => item.depth === sample.depth) || batch.officialStatus !== officialStatus || batch.officialLevel !== officialLevel || batch.basis !== basis) {
        throw new Error('同一批次的深度应唯一，第三方判定应一致')
      }
      batch.inputs.push(sample)
      pending.set(id, batch)
    } catch (error) {
      throw new Error(`第 ${index + 2} 行 ${error.message}`)
    }
  })

  const byId = new Map(data.records.map((item) => [item.id, item]))
  const series = new Map()
  for (const record of data.records) {
    const key = seriesKey(record.pointId, record.code)
    if (!series.has(key)) series.set(key, [])
    series.get(key).push(record)
  }
  const records = []
  const alerts = []
  for (const input of [...pending.values()].sort((a, b) => a.time.localeCompare(b.time))) {
    const { id, point, code, time, config, officialStatus, officialLevel, basis } = input
    const inputs = input.inputs.sort((a, b) => (a.depth ?? 0) - (b.depth ?? 0))
    const priorRecord = byId.get(id)
    if (priorRecord) {
      if (JSON.stringify([inputs, officialStatus, officialLevel, basis]) !== JSON.stringify([priorRecord.inputs, priorRecord.officialStatus, priorRecord.officialLevel, priorRecord.basis])) {
        throw new Error(`${point.name} ${time} 已存在不同成果，请核对原批次`)
      }
      continue
    }
    const key = seriesKey(point.id, code)
    const history = series.get(key) || []
    const prior = history.reduce((best, item) => item.time < time && (!best || item.time > best.time) ? item : best, null)
    const rules = data.rules || []
    const globalRule = rules.find((item) => item.applyAll && item.thresholds.some((row) => row.indicator === code))
    const configured = config.source === 'device' &&
      (globalRule || rules.find((item) => !item.applyAll && item.devices.includes(point.deviceId)))
    const rule = configured ? { ...configured, thresholds: configured.thresholds.filter((row) => row.indicator === code) } : null
    const template = !rule && (config.source === 'thirdParty' || !rules.some((item) => item.id === config.templateId))
      ? data.templates.find((item) => item.id === config.templateId && item.code === code)
      : null
    const samples = inputs.map((sample) => fillChanges(
      sample, prior?.samples.find((item) => item.depth === sample.depth),
      prior ? elapsedDays(time, prior.time) : 0, (rule || template)?.rateBasis,
    ))
    const verdict = officialStatus ? { status: officialStatus, hits: [] } : rule ? checkRuleSamples(samples, rule) : checkSamples(samples, template)
    const batch = {
      id, pointId: point.id, code, time, inputs, samples,
      deviceName: point.deviceName || '', deviceSN: point.deviceSN || '',
      summary: summarizePitSamples(samples), source: config.source, officialStatus, officialLevel, basis,
      template: template ? { ...template } : null, rule, ...verdict,
    }
    records.push(batch)
    history.push(batch)
    series.set(key, history)
    if ([pitStatus.warning, pitStatus.control].includes(batch.status)) {
      alerts.push(...createBatchAlerts(projectId, batch, point, rule || template))
    }
  }
  if (records.length) {
    const previousAlerts = data.alerts
    const realSeries = new Set(records.map((record) => seriesKey(record.pointId, record.code)))
    data.alerts = previousAlerts.filter((alert) => !alert.demo || alert.status === '已处置' ||
      !realSeries.has(seriesKey(alert.pointId, alert.code)))
    data.records.push(...records)
    data.alerts.push(...alerts)
    try {
      persistPitData()
    } catch (error) {
      data.records.splice(-records.length)
      data.alerts = previousAlerts
      throw error
    }
  }
  return { imported: records.length, skipped: pending.size - records.length, alerts: alerts.length }
}

// 只对演示设备的最新一批模拟成果试算。真实采集记录在入库时判定。
function demoRuleAlerts(projectId, points, rule) {
  if (!rule.enabled) return []
  const collected = new Set(projectData(projectId).records.map((row) => seriesKey(row.pointId, row.code)))
  const alerts = []
  for (const point of points) {
    if (!point.demo || point.inactive) continue
    const latest = new Map(examplePitRecords([point]).map((record) => [record.code, record]))
    for (const [code, record] of latest) {
      if (collected.has(seriesKey(point.id, code))) continue
      const thresholds = rule.thresholds.filter((row) => row.indicator === code)
      if (!thresholds.length) continue
      const verdict = checkRuleSamples(record.samples, { ...rule, thresholds })
      if (!verdict.hits.length) continue
      for (const alert of createBatchAlerts(projectId, { ...record, ...verdict }, point, rule)) {
        alerts.push({ ...alert, id: 'demo:' + alert.id, alertType: alert.alertType + '（演示）', demo: true })
      }
    }
  }
  return alerts
}

export function examplePitRecords(points) {
  const latest = new Date()
  if (latest.getHours() < 16) latest.setDate(latest.getDate() - 1)
  return points.filter((point) => !point.inactive && (point.demo || point.example) && point.monitoringItems?.length).flatMap((point) =>
    point.monitoringItems.flatMap(({ code, source }) => {
      const values = point.exampleValues?.[code]
      const depths = getPitIndicator(code)?.profile ? Array.from({ length: 20 }, (_, i) => i * 0.5) : [null]
      const factor = code === 'brace' ? 30 : code === 'water' ? 12 : 1
      const valueAt = (index) => {
        if (!values) return null
        if (index < values.length) return values[index]
        const last = values[values.length - 1]
        const prev = values[values.length - 2] ?? last
        return last + (index - values.length + 1) * (last - prev)
      }
      // 每个测点给一点偏移和斜率差异，避免同监测项的多条曲线完全重叠
      const pointSeed = String(point.name).split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0)
      const offset = ((pointSeed % 13) - 6) * factor * 0.6
      const slope = (((pointSeed % 5) - 2) * 0.05)
      return Array.from({ length: 20 }, (_, index) => 19 - index).map((daysAgo, batchIndex) => {
        const day = new Date(latest)
        day.setDate(day.getDate() - daysAgo)
        const time = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')} 16:00:00`
        const samples = depths.map((depth, index) => {
          const depthFactor = 1 - index * 0.03
          const current = values
            ? valueAt(batchIndex + 1) * depthFactor
            : factor * (-3 + daysAgo * (0.25 + slope) + index * 1.2) + offset
          const previous = values
            ? valueAt(batchIndex) * depthFactor
            : current + 0.25 * factor
          const cumulative = Number(current.toFixed(2))
          const delta = Number((cumulative - Number(previous.toFixed(2))).toFixed(2))
          return { depth, baseline: null, reading: null, cumulative, delta, rate: delta }
        })
        return { id: recordKey(point.id, code, time), pointId: point.id, code, time, samples,
          summary: summarizePitSamples(samples), source, status: pitStatus.normal, example: true, hits: [] }
      })
    }),
  )
}
