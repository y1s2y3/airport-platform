import { buildCocProjectOptions } from '../config/projectOptions.js'
import { getHazardLevels, normalizeInspectionCategories } from '../config/inspectionManagement.js'
import { planData } from '../composables/useInspectionPlan.js'
import { listMobileInspectionTasks } from '../mock/mobileInspectionTasks.js'
import { listInspectionHazards } from '../mock/inspectionHazardQuery.js'
import { isHazardSamplingIndicatorVisible, SHOW_HAZARD_SAMPLING } from '../config/hazardSamplingVisibility.js'
import { eligible, ensureSamplingExamples, parentSamplingTask, sampling, taskProgress } from '../mock/hazardSampling.js'
import { getHazardIssueProjectOptions, getHazardIssueRows } from '../utils/hazardIssueSummary.js'
import {
  ensureDailyWorkSeed, getDailyWorkRecords, toDangerWorkListItem,
} from '../coc/utils/dailyWorkStorage.js'
import { buildDailyWorkExportRecords } from '../coc/utils/dailyWorkExport.js'
import { DANGER_WORK_CATEGORY_OPTIONS } from '../coc/config/dailyWorkSchema.js'
import { processChartColors } from './stackedBarColors.js'
import {
  buildLedgerRows, getCalendarAlerts, getLedgerControlPointChecklist, getLedgerPatrolRecords,
  getLedgerStatus, getMajorHazardData,
} from '../utils/majorHazardManualStorage.js'
import { buildRanking, getRankingGrades, listPeriodGroups } from '../mock/assessmentScore.js'

export const TIME_ZONE = 'Asia/Shanghai'
const dateFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
})
const timeFormatter = new Intl.DateTimeFormat('zh-CN', {
  timeZone: TIME_ZONE, hourCycle: 'h23', hour: '2-digit', minute: '2-digit', second: '2-digit',
})

export const inspectionScopes = [
  { value: 'month', label: '本月' },
  { value: 'year', label: '本年' },
  { value: 'all', label: '全部' },
]

const closurePalette = {
  amber: '#ffc278',
  cyan: '#17d7ed',
  blue: '#159ceb',
  green: '#5be4b7',
}

export const hazardStates = [
  { label: '待整改', color: closurePalette.amber, tone: 'amber' },
  { label: '待验收', color: closurePalette.cyan, tone: 'cyan' },
  { label: '待复查', color: closurePalette.blue, tone: 'blue' },
  { label: '已关闭', color: closurePalette.green, tone: 'green' },
]

const workCategoryColors = new Map([
  ['动火作业', processChartColors.amber],
  ['高处作业', processChartColors.mint],
  ['动土作业', '#82aaf8'],
  ['吊装作业', processChartColors.blue],
  ['有限空间作业', '#b8d977'],
  ['夜间作业', processChartColors.violet],
  ['临时用电作业', '#f3a1b9'],
  ['其他', '#b6c6d8'],
])

const plotColors = ['#e68b77', '#55b698', '#718fdc', '#d9b16c', '#af94d0', '#96a1b5', '#63b9d7', '#a8bac9']
// 大屏按后台「8 类作业类别」统计：7 个危险作业类别 + 其他。
const workCategories = [...DANGER_WORK_CATEGORY_OPTIONS.filter(label => label !== '不涉及危险作业'), '其他']
export function workColor(index) {
  return plotColors[index % plotColors.length]
}

export function dayKey(value = new Date()) {
  if (value instanceof Date) return dateFormatter.format(value)
  const text = String(value || '')
  if (/T.*(?:Z|[+\-]\d{2}:\d{2})$/.test(text)) {
    const instant = new Date(text)
    if (!Number.isNaN(instant.valueOf())) return dateFormatter.format(instant)
  }
  return text.match(/^\d{4}-\d{2}-\d{2}/)?.[0] || ''
}

export function clockText(date) {
  return timeFormatter.format(date)
}

export function displayTime(value) {
  if (!value) return ''
  if (/T.*(?:Z|[+\-]\d{2}:\d{2})$/.test(value)) {
    const instant = new Date(value)
    if (!Number.isNaN(instant.valueOf())) return dayKey(instant) + ' ' + clockText(instant)
  }
  return String(value).replace('T', ' ')
}

export function percent(numerator, denominator) {
  return denominator > 0 ? Math.round(numerator * 1000 / denominator) / 10 + '%' : '—'
}

export function dateGap(later, earlier) {
  if (!dayKey(later) || !dayKey(earlier)) return 0
  return Math.round((Date.parse(dayKey(later)) - Date.parse(dayKey(earlier))) / 86400000)
}

function inMonth(value, today) {
  const day = dayKey(value)
  return day >= today.slice(0, 7) + '-01' && day <= today
}

export function getSamplingRowsInRange(rows, dateField, start, end) {
  if (!start && !end) return rows
  return rows.filter(row => {
    const day = dayKey(row[dateField] || '')
    return day && (!start || day >= start) && (!end || day <= end)
  })
}

function inspectionGeneration(task, dispatchDate) {
  const explicit = dayKey(task.createdAt || '')
  if (explicit) return { generated: explicit, generatedFrom: '任务生成时间' }
  if (task.source === '系统自建') {
    const submitted = dayKey(task.submittedAt || '')
    if (submitted) return { generated: submitted, generatedFrom: '自建提交时间' }
  }
  if (task.source === '任务下发') {
    if (dispatchDate) return { generated: dispatchDate, generatedFrom: '下发记录' }

    // 下发任务编号在生成时编码日期，自建任务编号编码巡检日期。
    const parts = task.taskNo?.match(/^(?:AQXJ|ZLXJ|AZXJ|STWMXJ|QTXJ)(\d{4})(\d{2})(\d{2})\d{3,}$/)
    if (parts) {
      const date = parts.slice(1).join('-')
      const timestamp = Date.parse(date)
      if (Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === date) {
        return { generated: date, generatedFrom: '历史下发编号' }
      }
    }
  }
  return { generated: '', generatedFrom: '' }
}

export function getGeneratedInspectionTasks(tasks, scope, today) {
  if (scope === 'all') return tasks
  const start = scope === 'year' ? today.slice(0, 4) + '-01-01' : today.slice(0, 7) + '-01'
  return tasks.filter(row => row.generated >= start && row.generated <= today)
}

export function isInspectionTaskOverdue(task, today) {
  return Boolean(task.deadline && task.deadline < today && !task.completed)
}

export function getMonthlyInspectionProgress(tasks, today) {
  const month = today.slice(0, 7)
  const uniqueTasks = new Map(tasks.map(row => [row.id, row]))
  const rows = []
  let planned = 0
  let executed = 0

  for (const row of uniqueTasks.values()) {
    if (row.source !== '任务下发' && row.source !== '系统自建') continue
    const plannedThisMonth = dayKey(row.deadline || '').slice(0, 7) === month
    const executedThisMonth = Boolean(row.completed && inMonth(row.executed || '', today))
    if (plannedThisMonth) planned++
    if (executedThisMonth) executed++
    if (plannedThisMonth || executedThisMonth) rows.push({ ...row, plannedThisMonth, executedThisMonth })
  }
  return { planned, executed, rows }
}

export function loadDashboard(today) {
  const masterProjects = buildCocProjectOptions()
  const projects = new Map(masterProjects.map(project => [project.id, project]))
  const byName = new Map(masterProjects.flatMap(project => [
    [project.label, project.id], [project.fullName, project.id],
  ]).filter(([name]) => name))
  const issueProjects = new Map(getHazardIssueProjectOptions().map(project => [project.key, project]))

  function projectId(id, label, fallback = '') {
    if (projects.has(id)) return id
    const known = byName.get(label)
    if (known) return known
    const key = fallback || id || (label ? 'name:' + label : 'unassigned')
    if (!projects.has(key)) projects.set(key, { id: key, label: label || '未匹配项目', fullName: label || '未匹配项目' })
    return key
  }

  function samplingProject(key, name) {
    const project = issueProjects.get(key)
    return projectId(project?.masterId, project?.label || name, key)
  }

  const dispatchDates = new Map()
  for (const plan of planData) {
    const date = dayKey(plan.createdAt || '')
    if (!date || !plan.planNo) continue
    for (const id of plan.projectIds || []) {
      const key = id + ':' + plan.planNo
      const previous = dispatchDates.get(key)
      if (!previous || date < previous) dispatchDates.set(key, date)
    }
  }
  const tasks = [...new Map(listMobileInspectionTasks().map(row => [row.id, row])).values()].map(row => ({
    id: row.id,
    projectId: projectId(row.projectId || row.project_id, row.project),
    source: row.source,
    ...inspectionGeneration(row, dispatchDates.get((row.projectId || row.project_id) + ':' + row.taskNo)),
    number: row.taskNo,
    categories: normalizeInspectionCategories(row.inspectionCategories || row.inspectionCategory).join('、'),
    executor: row.executor || row.inspector,
    deadline: dayKey(row.deadline),
    executed: dayKey(row.inspectionDate || '') || dayKey(row.inspDate || ''),
    status: row.status,
    completed: row.status === '已完成',
  })).map(row => ({
    ...row, overdue: Boolean(row.deadline && row.deadline < today && !row.completed),
    dueThisMonth: inMonth(row.deadline, today),
  }))

  const hazards = listInspectionHazards().map(row => {
    const issued = dayKey(row.issuedAt || row.issueDate)
    const registered = dayKey(row.registeredAt || row.issueDate)
    const deadline = dayKey(row.deadline)
    return {
      id: row.id,
      projectId: projectId(row.project_id, row.project),
      number: row.rectifyNo,
      description: row.desc,
      category: row.inspectionCategory,
      hazardCategory: String(row.hazardCategory || '').trim() || '未填写',
      level: row.hazardLevel,
      recordedLevel: String(row.recordedHazardLevel || '').trim() || '未填写',
      status: row.status,
      node: row.currentNode,
      registered,
      issued,
      deadline,
      closed: dayKey(row.closeDate),
      issuedThisMonth: !false && inMonth(issued, today),
      newThisMonth: !false && inMonth(registered, today),
      overdue: Boolean(!false && issued && deadline && deadline < today && ['待整改', '待验收'].includes(row.status)),
    }
  })

  const rawIssues = SHOW_HAZARD_SAMPLING ? getHazardIssueRows() : []
  if (SHOW_HAZARD_SAMPLING) ensureSamplingExamples(rawIssues)
  const history = SHOW_HAZARD_SAMPLING ? sampling.value.history : []
  const latestHqChecks = new Map()
  for (const log of history) {
    if (log.stage !== 'hq' || !['合格', '不合格'].includes(log.result) || dayKey(log.time) > today) continue
    const previous = latestHqChecks.get(log.rowId)
    if (!previous || String(log.time) > String(previous.time)) latestHqChecks.set(log.rowId, log)
  }
  const coverage = rawIssues.filter(row => eligible(row) && dayKey(row.registeredAt) <= today).map(row => ({
    id: row.id,
    projectId: samplingProject(row.projectKey, row.projectName),
    source: row.sourceLabel,
    number: row.originalNo,
    description: row.title,
    registered: dayKey(row.registeredAt),
    check: latestHqChecks.get(row.id),
  }))
  const issuesById = new Map(rawIssues.map(row => [row.id, row]))
  const logsById = new Map(history.map(row => [row.id, row]))
  const samplingTasks = SHOW_HAZARD_SAMPLING ? sampling.value.tasks : []
  const batches = samplingTasks.filter(row => ['supervisor', 'manager'].includes(row.stage) && dayKey(row.createdAt) <= today).map(row => {
    const project = samplingProject(row.projectKey, row.projectName)
    const entries = row.ids.map(id => {
      const issue = issuesById.get(id)
      const result = logsById.get(row.results?.[id])
      const valid = result?.rowId === id && result.taskId === row.id && result.stage === row.stage
        && ['合格', '不合格'].includes(result.result)
      return {
        id: row.id + ':' + id, projectId: project, batch: row.id, source: issue?.sourceLabel || '',
        number: issue?.originalNo || id, description: issue?.title,
        time: valid ? result.time : '', outcome: valid ? result.result : '',
      }
    })
    return {
      id: row.id,
      projectId: project,
      stage: row.stage,
      source: [...new Set(entries.map(item => item.source).filter(Boolean))].join('、'),
      recipient: row.recipient || row.assigneeName,
      sent: displayTime(row.createdAt),
      parent: row.stage === 'manager' ? parentSamplingTask(row, samplingTasks)?.id : '',
      entries,
      ...taskProgress(row),
    }
  })
  const results = batches.filter(row => row.stage === 'supervisor')
    .flatMap(row => row.entries.filter(entry => entry.outcome && dayKey(entry.time) <= today))

  ensureDailyWorkSeed()
  const rawWork = getDailyWorkRecords()
  const workProjectIds = new Map(rawWork.map(row => [row.id, projectId(row.projectId, row.projectName)]))

  const engineering = []
  const alerts = []
  for (const project of masterProjects) {
    const data = getMajorHazardData(project.id)
    const ledgers = buildLedgerRows(data)
    for (const row of ledgers) {
      const parts = (row.parts || []).map(part => {
        const acceptance = part.process?.acceptance
        const accepted = acceptance?.status === '已完成' && acceptance.result === '合格'
        return {
          id: part.id, name: part.name || part.wbsPath, due: dayKey(part.plannedEndDate),
          acceptance: accepted ? '合格' : acceptance?.result || acceptance?.status || '待验收',
          overdue: Boolean(part.plannedEndDate && dayKey(part.plannedEndDate) < today && !accepted),
        }
      })
      engineering.push({
        id: project.id + ':' + (row.sourceId || row.id), projectId: project.id, name: row.name,
        category: row.categoryName, superMajor: row.isSuperMajor === '是',
        status: getLedgerStatus(row), parts, overdue: parts.some(part => part.overdue),
        ledger: row,
        patrolRecords: getLedgerPatrolRecords(row),
        controlPoints: getLedgerControlPointChecklist(data, row),
      })
    }
    const uniqueAlerts = new Map(getCalendarAlerts(project.id, data, ledgers).map(row => [row.id, row]))
    for (const row of uniqueAlerts.values()) {
      alerts.push({
        id: project.id + ':' + row.id, projectId: project.id, name: row.ledgerName,
        part: row.part?.name || row.part?.wbsPath, kind: row.type,
        content: row.content, time: displayTime(row.occurredAt), status: row.status,
      })
    }
  }

  return { projects, tasks, hazards, coverage, results, batches, rawWork, workProjectIds, engineering, alerts }
}

export function getWorkRows(data, date) {
  if (!date) return []
  const selected = buildDailyWorkExportRecords(data.rawWork, { reportDate: date, sheet: 'danger' })
  return selected.flatMap(raw => {
    const item = toDangerWorkListItem(raw)
    if (!item) return []
    return [{
      id: item.id, projectId: data.workProjectIds.get(raw.id), projectName: raw.projectName,
      category: item.type || item.category || '未分类',
      contractor: item.contractor, content: item.subType || item.workContent, area: item.location,
      time: item.time, measures: item.measures,
    }]
  })
}

export function groupProjects(rows, projects) {
  const groups = new Map()
  for (const row of rows) {
    if (!groups.has(row.projectId)) {
      groups.set(row.projectId, {
        id: row.projectId, name: projects.get(row.projectId)?.label || row.projectName || '未匹配项目', rows: [],
      })
    }
    groups.get(row.projectId).rows.push(row)
  }
  return [...groups.values()]
}

export function getWorkGroups(rows, projects) {
  const categories = [...new Set([...workCategories, ...rows.map(row => row.category)])]
  const groups = groupProjects(rows, projects).map(group => ({
    ...group,
    counts: categories.map(label => ({
      label, value: group.rows.filter(row => row.category === label).length,
      color: workCategoryColors.get(label) || workColor(workCategories.length + categories.indexOf(label)),
    })),
    total: group.rows.length,
  })).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'zh-CN'))
  return { categories, groups }
}

export const safetyInspectionCategories = ['安全', '其他']

export function scopeSafetyDashboard(data) {
  const tasks = data.tasks.flatMap(row => {
    const categories = String(row.categories || '').split(/[、，,\s]+/)
      .filter(category => safetyInspectionCategories.includes(category))
    return categories.length ? [{ ...row, categories: [...new Set(categories)].join('、') }] : []
  })
  const hazards = data.hazards.filter(row => safetyInspectionCategories.includes(row.category))
  return { ...data, tasks, hazards }
}

export function getNewHazards(rows) {
  return rows.filter(row => row.newThisMonth)
}

export function getOpenMajorHazards(rows) {
  const [majorLevel] = getHazardLevels('安全')
  return rows.filter(row => row.recordedLevel === majorLevel
    && ['待整改', '待验收', '待复查'].includes(row.status))
}

export function isHazardRectificationOverdue(row) {
  return row.overdue && row.status === '待整改'
}

export const topHazardCategoryCount = 5
export const remainingHazardCategories = 'remaining-hazard-categories'

export function getHazardCategoryGroups(rows) {
  const configured = getHazardLevels('安全')
  const counts = new Map(configured.map(level => [level, 0]))
  const byCategory = new Map()
  for (const row of rows) {
    counts.set(row.recordedLevel, (counts.get(row.recordedLevel) || 0) + 1)
    if (!byCategory.has(row.hazardCategory)) byCategory.set(row.hazardCategory, { id: row.hazardCategory, label: row.hazardCategory, rows: [] })
    byCategory.get(row.hazardCategory).rows.push(row)
  }
  const levels = [...counts].map(([label, total]) => ({ label, total }))
  const groups = [...byCategory.values()].map(group => ({
    ...group,
    total: group.rows.length,
  })).sort((a, b) => b.total - a.total || a.label.localeCompare(b.label, 'zh-CN'))
  return { levels, groups }
}

export function getMajorOverview(data) {
  const engineering = [...new Map(data.engineering.map(row => [row.id, row])).values()]
  const alerts = [...new Map(data.alerts.map(row => [row.id, row])).values()]
  const active = engineering.filter(row => row.status === '在施')
  const superMajor = active.filter(row => row.superMajor)
  const overdue = engineering.filter(row => row.overdue)
  const pendingAlerts = alerts.filter(row => !['已关闭', '已处理'].includes(row.status))
  const projects = new Map([...data.projects].map(([id, project]) => [
    id, { id, name: project.label, active: 0, superMajor: 0, pendingAlerts: 0 },
  ]))

  for (const [key, rows] of Object.entries({ active, superMajor, pendingAlerts })) {
    for (const group of groupProjects(rows, data.projects)) {
      if (!projects.has(group.id)) {
        projects.set(group.id, { id: group.id, name: group.name, active: 0, superMajor: 0, pendingAlerts: 0 })
      }
      projects.get(group.id)[key] = group.rows.length
    }
  }
  const rankedProjects = [...projects.values()].sort((a, b) =>
    b.active - a.active || b.superMajor - a.superMajor || b.pendingAlerts - a.pendingAlerts
      || a.name.localeCompare(b.name, 'zh-CN'))
  return { active, superMajor, overdue, pendingAlerts, projects: rankedProjects }
}

export function assessmentPeriods() {
  return listPeriodGroups().find(group => group.id === 'month')?.options || []
}

export function assessmentPoints(score, maximum) {
  return maximum ? Math.round(score * 1000 / maximum) / 10 : null
}

const qualityHazardIndicators = new Set(['qm_hazard', 'qm_hazard_overdue'])
const safetyAssessmentModules = [
  { id: 'safety', name: '安全管理' },
  { id: 'inspection', name: '巡检管理' },
]

// 以项目已参与考核的两类指标上限作为权重，折算为百分制。
export function getAssessmentPreview(period, type, projects = buildRanking(period)) {
  const grades = getRankingGrades(period)
  return projects
    .filter(row => !type || row.assessment_type === type)
    .flatMap(row => {
      const lines = row.lines.filter(line => isHazardSamplingIndicatorVisible(line.indicator_id)
        && !qualityHazardIndicators.has(line.indicator_id)
        && safetyAssessmentModules.some(module => module.id === line.category))
      const modules = safetyAssessmentModules.map(module => {
        const involved = lines.filter(line => line.category === module.id && line.involved)
        const maximum = involved.reduce((total, line) => total + line.cap, 0)
        const deduct = involved.reduce((total, line) => total + line.deduct, 0)
        return { ...module, maximum, earned: Math.round((maximum - deduct) * 10) / 10 }
      })
      const maximum = modules.reduce((total, module) => total + module.maximum, 0)
      if (!maximum) return []
      const score = Math.round(modules.reduce((total, module) => total + module.earned, 0) * 10) / 10
      const points = assessmentPoints(score, maximum)
      const grade = grades.find(level => points <= level.max && (points > level.min || (level.min_inclusive && points === level.min)))?.name || '—'
      return [{
        id: row.project_id, name: row.project_name, type: row.assessment_type_name, typeId: row.assessment_type,
        score, maximum, rate: score / maximum, points, grade, lines, modules,
      }]
    }).sort((a, b) => b.rate - a.rate || a.name.localeCompare(b.name, 'zh-CN'))
    .map((row, index) => ({ ...row, rank: index + 1 }))
}
