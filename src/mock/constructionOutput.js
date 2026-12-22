import { constructionOutputWorkbook2026 } from './constructionOutputWorkbook2026.js'

export const OUTPUT_STORAGE_KEY = 'airport.constructionOutput.v1'
export const OUTPUT_BASE_YEAR = 2026
const DAY = 86_400_000
const WAN_IN_CENTS = 1_000_000
const monthEnds2026 = [5, 9, 13, 18, 22, 26, 30, 35, 39, 43, 48, 53]
const moneyFormatter = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function firstMonday(year) {
  const januaryFourth = new Date(Date.UTC(year, 0, 4))
  return januaryFourth.getTime() - ((januaryFourth.getUTCDay() + 6) % 7) * DAY
}

export function outputWeeks(year) {
  const start = firstMonday(year)
  const count = (firstMonday(year + 1) - start) / (7 * DAY)
  return Array.from({ length: count }, (_, index) => {
    const week = index + 1
    const monday = start + index * 7 * DAY
    const from = new Date(week === 1 ? Date.UTC(year, 0, 1) : monday).toISOString().slice(0, 10)
    const to = new Date(week === count ? Date.UTC(year, 11, 31) : monday + 6 * DAY).toISOString().slice(0, 10)
    const month = year === OUTPUT_BASE_YEAR ? monthEnds2026.findIndex(end => week <= end) + 1 : new Date(monday + 3 * DAY).getUTCMonth() + 1
    return { week, from, to, month, label: `第 ${week} 周  ·  ${from.slice(5)} 至 ${to.slice(5)}` }
  })
}

export function currentOutputPeriod(now = new Date()) {
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now)
  const year = Number(day.slice(0, 4))
  const weeks = outputWeeks(year)
  return { year, week: weeks.find(period => period.from <= day && day <= period.to)?.week || weeks.at(-1).week }
}

export const formatOutput = cents => cents == null ? '—' : moneyFormatter.format(cents / WAN_IN_CENTS)
export const outputInput = cents => cents == null ? '' : String(cents / WAN_IN_CENTS)
export const outputRatio = (value, base) => value == null || !base ? '—' : `${(value / base * 100).toFixed(2)}%`

export function parseOutput(text) {
  const value = String(text ?? '').trim()
  if (!value) return null
  if (!/^-?\d{1,9}(?:\.\d{1,6})?$/.test(value)) throw new Error('请输入有效金额，单位为万元，最多保留 6 位小数')
  return Math.round(Number(value) * WAN_IN_CENTS)
}

export function readOutputStore() {
  const raw = localStorage.getItem(OUTPUT_STORAGE_KEY)
  return raw ? JSON.parse(raw) : { contractEdits: {}, reports: {} }
}

async function updateStore(change) {
  function commit() {
    const state = readOutputStore()
    change(state)
    localStorage.setItem(OUTPUT_STORAGE_KEY, JSON.stringify(state))
    return state
  }
  return globalThis.navigator?.locks ? globalThis.navigator.locks.request(OUTPUT_STORAGE_KEY, commit) : commit()
}

export function outputContracts(state) {
  const seeded = constructionOutputWorkbook2026.map(row => ({ ...row, ...state.contractEdits[row.id] }))
  return [...seeded, ...Object.values(state.contractEdits).filter(row => row.isNew)]
}

function reportKey(projectId, year, week) {
  return `${projectId}/${year}/${week}`
}

export function projectOutputReport(state, projectId, year, week) {
  return state.reports[reportKey(projectId, year, week)]
}

export function saveOutputContract(projectId, groupName, year, draft) {
  const name = draft.name.trim()
  const contractAmount = parseOutput(draft.contractAmount)
  const opening = parseOutput(draft.opening)
  const budget = parseOutput(draft.budget)
  if (!projectId || !name || !(contractAmount > 0) || (budget != null && budget < 0)) {
    throw new Error('请填写合同名称、有效合同金额，年度合同预算须为非负数')
  }
  return updateStore(state => {
    const contracts = outputContracts(state)
    const current = contracts.find(row => row.id === draft.id)
    if (draft.id && current?.projectId !== projectId) throw new Error('该合同不属于当前项目')
    if (contracts.some(row => row.projectId === projectId && row.id !== draft.id && row.name === name)) throw new Error('当前项目已有同名合同')
    const id = draft.id || crypto.randomUUID()
    state.contractEdits[id] = {
      ...state.contractEdits[id], id, name, contractAmount, opening,
      group: current?.group || groupName,
      projectId, startYear: current?.startYear ?? year, type: current?.type || '上报产值',
      isNew: current?.isNew ?? !current,
      budgets: { ...current?.budgets, [year]: budget },
    }
  })
}

export function bindOutputContracts(ids, projectId) {
  if (!ids.length || !projectId) throw new Error('请选择需要关联的项目和合同')
  return updateStore(state => {
    const contracts = outputContracts(state)
    for (const id of ids) {
      const contract = contracts.find(row => row.id === id)
      if (!contract || contract.projectId) throw new Error('合同归属已更新，请刷新后查看')
      state.contractEdits[id] = { ...state.contractEdits[id], projectId }
    }
  })
}

export function saveOutputReport({projectId, year, week, inputs, version = 0, submit = false}) {
  if (!projectId || !outputWeeks(year).some(period => period.week === week)) throw new Error('请选择有效的统计周和项目')
  return updateStore(state => {
    const key = reportKey(projectId, year, week)
    const current = state.reports[key]
    if (current?.status === 'submitted') throw new Error('本周已经提交上报')
    if ((current?.version || 0) !== version) throw new Error('该周草稿已更新，请重新打开本周后再提交')
    const contracts = outputContracts(state).filter(row => row.projectId === projectId && row.startYear <= year)
    if (!contracts.length) throw new Error('请先维护需要填报的施工合同')
    const values = Object.fromEntries(contracts.map(row => [row.id, parseOutput(inputs[row.id])]))
    if (submit && Object.values(values).some(value => value == null)) throw new Error('请填写所有合同的本周产值，无产值可填 0')
    state.reports[key] = { projectId, year, week, values, version: version + 1, status: submit ? 'submitted' : 'draft', updatedAt: new Date().toISOString() }
  })
}

export function outputRows(state, year, week, { draftProjectId, draftInputs } = {}) {
  const amounts = new Map()
  const contracts = outputContracts(state).filter(row => row.startYear <= year)
  const submitted = Object.values(state.reports).filter(report => report.status === 'submitted')
  for (const row of contracts) {
    const history = new Map()
    row.weeks?.forEach((amount, index) => {
      if (amount != null) history.set(`${OUTPUT_BASE_YEAR}/${index + 1}`, { year: OUTPUT_BASE_YEAR, week:index + 1, amount })
    })
    for (const report of submitted) {
      const amount = report.values[row.id]
      if (amount != null) history.set(`${report.year}/${report.week}`, { ...report, amount })
    }
    if (draftProjectId && row.projectId === draftProjectId && draftInputs && Object.hasOwn(draftInputs, row.id)) {
      const amount = draftInputs[row.id]
      history.set(`${year}/${week}`, { year, week, amount })
    }
    let annual = 0
    let prior = 0
    for (const item of history.values()) {
      if (item.year < year) prior += item.amount ?? 0
      if (item.year === year && item.week <= week) annual += item.amount ?? 0
    }
    const priorOutput = row.opening == null ? null : row.opening + prior + (year > OUTPUT_BASE_YEAR ? row.adjustment || 0 : 0)
    const contractOutput = priorOutput == null ? null : priorOutput + annual + (year === OUTPUT_BASE_YEAR ? row.adjustment || 0 : 0)
    const period = history.get(`${year}/${week}`)
    const status = period?.status === 'submitted' ? '已上报' : period?.amount != null ? '已导入' : '未上报'
    amounts.set(row.id, { ...row, weekly: period?.amount ?? null, annual, priorOutput, contractOutput, budget: row.budgets?.[year] ?? null, status })
  }
  return [...amounts.values()].map(row => ({
    ...row,
    budgetOutput: row.annualGroup === row.id && year === OUTPUT_BASE_YEAR
      ? [...amounts.values()].filter(item => item.annualGroup === row.id).reduce((sum, item) => sum + item.annual, 0)
      : row.annual,
  }))
}

export function summarizeOutputRows(rows) {
  const sum = (key, items = rows) => items.reduce((total, row) => total + (row[key] ?? 0), 0)
  const budgeted = rows.filter(row => row.budget > 0)
  const tracked = rows.filter(row => row.contractOutput != null)
  const received = rows.filter(row => row.weekly != null).length
  return {
    count: rows.length, received,
    weekly: received ? sum('weekly') : null, annual: sum('annual'),
    contractAmount: sum('contractAmount'), contractOutput: tracked.length ? sum('contractOutput', tracked) : null,
    budget: budgeted.length ? sum('budget', budgeted) : null,
    contractRate: outputRatio(tracked.length ? sum('contractOutput', tracked) : null, sum('contractAmount', tracked)),
    annualRate: outputRatio(budgeted.length ? sum('budgetOutput', budgeted) : null, sum('budget', budgeted)),
  }
}
