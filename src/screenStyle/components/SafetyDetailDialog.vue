<script setup>
import { isHazardSamplingIndicatorVisible } from '../../config/hazardSamplingVisibility.js'
import { computed, nextTick, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { DEMO_ASSESSMENT } from '../mock/dashboardDemo.js'
import { ArrowDown, ArrowLeft, ArrowUp, Close } from '@element-plus/icons-vue'
import SafetyPager from './SafetyPager.vue'
import {
  assessmentPeriods, assessmentPoints, displayTime, getAssessmentPreview, getGeneratedInspectionTasks, getHazardCategoryGroups,
  getMajorWorkRows, getNewHazards, getOpenMajorHazards, getSamplingRowsInRange, getWorkRows,
  groupProjects, hazardStates, isHazardRectificationOverdue, isInspectionTaskOverdue, percent,
  remainingHazardCategories, topHazardCategoryCount,
} from '../dashboardData.js'

const props = defineProps({
  request: { type: Object, required: true },
  data: { type: Object, required: true },
  today: { type: String, required: true },
})
const emit = defineEmits(['close'])

const panels = {
  inspection: { title: '巡检执行情况', source: '巡检管理 · 巡检任务', tabs: {} },
  hazards: { title: '巡检隐患闭环', source: '巡检管理 · 隐患清单', tabs: {} },
  majorHazards: { title: '重大隐患未闭环', source: '巡检管理 · 隐患清单', tabs: { open: 'Ⅰ级未闭环整改单' } },
  sampling: { title: '抽检与全面复查', source: '隐患清单汇总 · 隐患问题清单汇总 / 抽检任务 / 施工隐患复查', tabs: { coverage: '指挥部抽查', results: '监理抽检', review: '施工全面复查' } },
  hazardCategories: { title: '本月隐患等级与类别分布', source: '巡检管理 · 隐患清单及隐患类别配置', tabs: {} },
  work: { title: '各项目每日施工作业', source: '施工作业申报 · 每日施工作业', tabs: { danger: '危险作业' } },
  major: { title: '各项目危大信息统计', summary: '危大作业', source: '安全管理 · 危大工程信息登记', tabs: {} },
  assessment: { title: '安全健康度排名', source: '考核评分 · 安全管理、巡检管理 / 扣分明细', tabs: {} },
}

const panel = computed(() => panels[props.request.kind])
const isHazardCategory = computed(() => props.request.kind === 'hazardCategories')
const router = useRouter()
const dialog = ref(null)
const tab = ref(props.request.view || Object.keys(panel.value.tabs)[0])
const isMajor = computed(() => props.request.kind === 'major')
const isWork = computed(() => props.request.kind === 'work' || isMajor.value)
const isSampling = computed(() => props.request.kind === 'sampling')
const samplingPhase = computed(() => tab.value === 'sampling' ? 'results' : tab.value)
const samplingOutcomeFilters = { coverage: ['未抽查', '已抽查'], results: ['不合格', '合格'] }
const isSamplingOutcome = computed(() => isSampling.value && Boolean(samplingOutcomeFilters[tab.value]))
const samplingDateControl = computed(() => tab.value === 'coverage' ? '登记日期' : tab.value === 'results' ? '结果提交日期' : '任务下发日期')
const monthStart = computed(() => props.today.slice(0, 7) + '-01')
const samplingStart = ref(isSamplingOutcome.value ? monthStart.value : '')
const samplingEnd = ref(isSamplingOutcome.value ? props.today : '')
const samplingRange = computed(() => {
  if (!samplingStart.value && !samplingEnd.value) return 'all'
  return samplingStart.value === monthStart.value && samplingEnd.value === props.today ? 'month' : 'custom'
})
const projectId = ref(props.request.projectId || '')
const keyword = ref('')
const hazardCategory = ref(props.request.category || '')
const inspectionScope = ref(props.request.kind === 'inspection' && ['overdue', 'overdueAll'].includes(props.request.view) ? 'all' : 'month')
const rectificationOverdue = props.request.kind === 'hazards' && props.request.view === 'rectificationOverdue'
const hazardScope = ref(rectificationOverdue ? 'all' : 'month')
const inspectionScopes = [
  { value: 'month', label: '本月', summary: '本月巡检任务' },
  { value: 'year', label: '本年', summary: '本年巡检任务' },
  { value: 'all', label: '全部', summary: '全部巡检任务' },
]
const inspectionSummary = computed(() => inspectionScopes.find(item => item.value === inspectionScope.value)?.summary)
const filter = ref(isSampling.value && !isSamplingOutcome.value ? '未办结' : props.request.filter || '')
const periods = props.data.demo && DEMO_ASSESSMENT ? [DEMO_ASSESSMENT] : assessmentPeriods()
const period = ref(periods[0]?.id || '')
const assessmentType = ref('')
const newHazards = computed(() => isHazardCategory.value ? getNewHazards(props.data.hazards) : [])
const hazardCategories = computed(() => getHazardCategoryGroups(newHazards.value))

onMounted(() => dialog.value.showModal())
watch(tab, () => {
  hazardCategory.value = ''
  filter.value = isSampling.value && !isSamplingOutcome.value ? '未办结' : ''
  if (isSampling.value) setSamplingRange(isSamplingOutcome.value ? 'month' : 'all')
})

function setSamplingRange(range) {
  samplingStart.value = range === 'month' ? monthStart.value : ''
  samplingEnd.value = range === 'month' ? props.today : ''
}

function originalSamplingTaskHref(id) {
  return router.resolve({ path: `/hazard-issues/sampling-task/${encodeURIComponent(id)}`, query: { viewer: 'hq' } }).href
}

function columns(labels) {
  return labels.split('|')
}

function view(rows, summaryColumns, detailColumns, summarize, describe, filters = [], filterBy = null) {
  return { rows, summaryColumns: columns(summaryColumns), detailColumns: columns(detailColumns),
    summarize, describe, filters, filterBy }
}

// 巡检任务逾期：任务未完成且当前日期已超过任务截止日期；已完成的任务不计入逾期。
function isTaskOverdue(row) {
  return isInspectionTaskOverdue(row, props.today)
}

function inspectionView() {
  const rows = getGeneratedInspectionTasks(props.data.tasks, inspectionScope.value, props.today)
  return view(rows,
    '项目名称|巡检次数|逾期任务数|任务完成率',
    '任务编号|巡检分类|任务来源|生成日期|日期依据|执行人|截止日期|执行状态',
    group => {
      const dispatched = group.rows.filter(row => row.source === '任务下发')
      const selfBuilt = group.rows.filter(row => row.source === '系统自建')
      const completedDispatched = dispatched.filter(row => row.completed).length
      const total = dispatched.length + selfBuilt.length
      return [group.name, total, group.rows.filter(isTaskOverdue).length,
        percent(selfBuilt.length + completedDispatched, total)]
    },
    row => [row.number, row.categories, row.source, row.generated, row.generatedFrom, row.executor, row.deadline, row.status])
}

function hazardView() {
  const rows = props.data.hazards.filter(row => {
    if (rectificationOverdue && !projectId.value && !isHazardRectificationOverdue(row)) return false
    if (hazardScope.value === 'all') return true
    const start = hazardScope.value === 'year' ? props.today.slice(0, 4) + '-01-01' : props.today.slice(0, 7) + '-01'
    return row.issued >= start && row.issued <= props.today
  })
  return view(rows, '项目|整改单数|待整改|待验收|待复查|已关闭|闭环率|当前逾期',
    '整改单编号|巡检分类|隐患类别|隐患等级|当前节点|整改人|复查人|整改单下发日期|整改截止日期|是否逾期|状态',
    group => {
      const counts = hazardStates.map(item => group.rows.filter(row => row.status === item.label).length)
      return [group.name, group.rows.length, ...counts, percent(counts.at(-1), group.rows.length),
        group.rows.filter(row => row.overdue).length]
    },
    row => [row.number, row.category, row.hazardCategory, row.level, row.node, row.rectifier, row.reviewer,
      row.issued, row.deadline, row.overdue ? '是' : '否', row.status])
}

function hazardCategoryView() {
  const category = hazardCategory.value
  const included = new Set(category === remainingHazardCategories
    ? hazardCategories.value.groups.slice(topHazardCategoryCount).map(group => group.id)
    : [category])
  const rows = category ? newHazards.value.filter(row => included.has(row.hazardCategory)) : newHazards.value
  return view(rows, '项目|本月新增|隐患类别及数量',
    '整改单号|巡检分类|隐患类别|隐患等级|隐患内容|登记日期|当前状态',
    group => [group.name, group.rows.length,
      getHazardCategoryGroups(group.rows).groups.map(item => item.label + ' ' + item.total + ' 张').join(' · ')],
    row => [row.number, row.category, row.hazardCategory, row.recordedLevel, row.description, row.registered, row.status],
    hazardCategories.value.levels.map(level => level.label), row => [row.recordedLevel])
}

function openMajorHazardView() {
  const rows = getOpenMajorHazards(props.data.hazards)
  const states = hazardStates.filter(item => item.label !== '已关闭').map(item => item.label)
  return view(rows, '项目|重大隐患未闭环|' + states.join('|'),
    '整改单号|隐患内容|隐患等级|登记日期|整改截止日|状态／办理节点',
    group => [group.name, group.rows.length, ...states.map(status => group.rows.filter(row => row.status === status).length)],
    row => [row.number, row.description, row.recordedLevel, row.registered,
      row.deadline, [row.status, row.node].filter(Boolean).join(' / ')],
    states, row => [row.status])
}

function samplingView() {
  const sourceNames = ['安质巡检', '监理会议', '调度隐患', '随手拍']
  const inRange = (rows, field) => getSamplingRowsInRange(rows, field, samplingStart.value, samplingEnd.value)
  if (tab.value === 'coverage') {
    return view(inRange(props.data.coverage, 'registered'), '项目|可抽查|已抽查|未抽查|抽查覆盖率',
      '来源|单据编号|隐患内容|登记日期|指挥部抽查结论|抽查时间',
      group => {
        const checked = group.rows.filter(row => row.check).length
        return [group.name, group.rows.length, checked, group.rows.length - checked, percent(checked, group.rows.length)]
      },
      row => [row.source, row.number, row.description, row.registered, row.check?.result || '未抽查', displayTime(row.check?.time)],
      [...samplingOutcomeFilters.coverage, ...sourceNames], row => [row.check ? '已抽查' : '未抽查', row.source])
  }
  if (tab.value === 'results') {
    return view(inRange(props.data.results, 'time'), '项目|已抽检|不合格|抽检不合格率',
      '抽检批次|来源|单据编号|隐患内容|抽检结论|提交时间',
      group => {
        const fail = group.rows.filter(row => row.outcome === '不合格').length
        return [group.name, group.rows.length, fail, percent(fail, group.rows.length)]
      },
      row => [row.batch, row.source, row.number, row.description, row.outcome, displayTime(row.time)],
      [...samplingOutcomeFilters.results, ...sourceNames], row => [row.outcome, row.source])
  }
  const stage = tab.value === 'review' ? 'manager' : 'supervisor'
  const isReview = stage === 'manager'
  const rows = inRange(props.data.batches.filter(row => row.stage === stage), 'sent')
  const onlyUnfinished = ['未办结', '待办理', '办理中'].includes(filter.value)
  const status = row => row.complete ? '已办结' : row.done ? '办理中' : '待办理'
  return view(rows,
    `项目|未办结批次${onlyUnfinished ? '' : '|批次数'}|已办张数|应办张数`,
    `任务编号|来源|下发时间|${isReview ? '复查人' : '抽检人'}|已办／应办|状态${isReview ? '|关联原抽检任务' : ''}`,
    group => [group.name, group.rows.filter(row => !row.complete).length, ...(onlyUnfinished ? [] : [group.rows.length]),
      group.rows.reduce((sum, row) => sum + row.done, 0), group.rows.reduce((sum, row) => sum + row.total, 0)],
    row => [row.id, row.source, row.sent, row.recipient, row.done + ' / ' + row.total, status(row), ...(isReview ? [row.parent] : [])],
    ['未办结', '待办理', '办理中', '已办结', ...sourceNames],
    row => [status(row), row.complete ? '' : '未办结', ...row.source.split('、')])
}


function workView() {
  const rows = isMajor.value ? getMajorWorkRows(props.data, props.today) : getWorkRows(props.data, props.today)
  return view(rows, '项目|当日条数|作业类别及数量', '类别|施工单位|作业区域|作业内容|作业时段|管控措施',
    group => {
      const counts = new Map()
      for (const row of group.rows) counts.set(row.category, (counts.get(row.category) || 0) + 1)
      return [group.name, group.rows.length, [...counts].map(([name, count]) => name + ' ' + count + ' 条').join(' · ')]
    },
    row => [row.category, row.contractor, row.area, row.content, row.time, row.measures],
    [...new Set(rows.map(row => row.category))], row => [row.category])
}

const currentView = computed(() => {
  if (props.request.kind === 'inspection') return inspectionView()
  if (props.request.kind === 'hazards') return hazardView()
  if (props.request.kind === 'majorHazards') return openMajorHazardView()
  if (isHazardCategory.value) return hazardCategoryView()
  if (props.request.kind === 'sampling') return samplingView()
  if (isWork.value) return workView()
  return null
})

const activeTab = computed(() => isSampling.value ? samplingPhase.value : tab.value)
const search = computed(() => keyword.value.trim().toLowerCase())
function matchesProjectSearch(group) {
  return !search.value || [group.name, props.data.projects.get(group.id)?.fullName]
    .some(value => String(value || '').toLowerCase().includes(search.value))
}

const groups = computed(() => {
  const current = currentView.value
  if (!current) return []
  const rows = current.rows.filter(row => !filter.value || current.filterBy?.(row).includes(filter.value))
  // 按结论筛选明细时，项目比率仍以所选日期内的全部单据为分母。
  const totals = isSamplingOutcome.value && samplingOutcomeFilters[tab.value].includes(filter.value)
    ? new Map(groupProjects(current.rows, props.data.projects).map(group => [group.id, group]))
    : null
  return groupProjects(rows, props.data.projects)
    .filter(matchesProjectSearch)
    .map(group => ({ ...group, values: current.summarize(totals?.get(group.id) || group) }))
    .sort((a, b) => {
      const isHazard = props.request.kind === 'hazards'
      const index = isHazard && tab.value !== 'new' ? 7 : 1
      return b.values[index] - a.values[index] || b.rows.length - a.rows.length || a.name.localeCompare(b.name, 'zh-CN')
    })
})
const selected = computed(() => groups.value.find(group => group.id === projectId.value))
const selectedName = computed(() => selected.value?.name || props.data.projects.get(projectId.value)?.label
  || props.data.rawWork.find(row => props.data.workProjectIds.get(row.id) === projectId.value)?.projectName
  || '项目明细')
const detailRows = computed(() => (selected.value?.rows || []).map(row => ({
  id: row.id, data: currentView.value.describe(row), entries: row.entries, parent: tab.value === 'review' ? row.parent : '',
})))

// 项目台账分页
const summaryPage = ref(1)
const summaryPageSize = ref(10)
const summaryPages = computed(() => Math.max(1, Math.ceil(groups.value.length / summaryPageSize.value)))
const pagedGroups = computed(() => {
  const start = (summaryPage.value - 1) * summaryPageSize.value
  return groups.value.slice(start, start + summaryPageSize.value)
})

// 项目作业台账分页。
const workPage = ref(1)
const workPageSize = ref(10)
const workPages = computed(() => Math.max(1, Math.ceil(detailRows.value.length / workPageSize.value)))
const pagedWorkRows = computed(() => {
  const start = (workPage.value - 1) * workPageSize.value
  return detailRows.value.slice(start, start + workPageSize.value)
})
watch(projectId, () => { workPage.value = 1 })
watch(workPageSize, () => { workPage.value = 1 })
watch(workPages, (pages) => { if (workPage.value > pages) workPage.value = pages })

// 巡检执行三层下钻：项目台账 → 单项目任务台账（分页、筛选）→ 任务详情。
const isInspection = computed(() => props.request.kind === 'inspection')
const isAllOverdueTasks = computed(() => props.request.kind === 'inspection' && props.request.view === 'overdueAll')
const isHazards = computed(() => props.request.kind === 'hazards')
const isHazardLedger = computed(() => props.request.kind === 'hazards' || props.request.kind === 'hazardCategories')
const hazardScopes = [
  { value: 'month', label: '本月', summary: '本月隐患整改单' },
  { value: 'year', label: '本年', summary: '本年隐患整改单' },
  { value: 'all', label: '全部', summary: '全部隐患整改单' },
]
const hazardId = ref('')
const taskId = ref('')
const taskPage = ref(1)
const taskPageSize = ref(10)
const projectTasks = computed(() => selected.value?.rows || [])
const projectNameById = computed(() => {
  const projects = props.data.projects instanceof Map ? [...props.data.projects.values()] : (props.data.projects || [])
  return new Map(projects.map(project => [project.id, project.label]))
})
const allOverdueRows = computed(() => {
  if (!isAllOverdueTasks.value) return []
  return getGeneratedInspectionTasks(props.data.tasks, inspectionScope.value, props.today)
    .filter(row => isTaskOverdue(row))
    .map(row => ({ ...row, projectName: projectNameById.value.get(row.projectId) || row.projectName || '未匹配项目' }))
})
const selectedTask = computed(() => projectTasks.value.find(row => row.id === taskId.value)
  || allOverdueRows.value.find(row => row.id === taskId.value))
const checkTabs = computed(() => {
  const tabs = new Map()
  for (const group of selectedTask.value?.checkGroups || []) {
    const tab = tabs.get(group.inspectionCategory) || { category: group.inspectionCategory, itemCount: 0 }
    tab.itemCount += group.items.length
    tabs.set(group.inspectionCategory, tab)
  }
  return [...tabs.values()]
})
const activeCheckTab = ref('')
const activeCheckGroup = ref('')
const checkTabGroups = computed(() => (selectedTask.value?.checkGroups || []).filter(group => group.inspectionCategory === activeCheckTab.value))
const activeCheckGroupData = computed(() => checkTabGroups.value.find(group => group.id === activeCheckGroup.value) || checkTabGroups.value[0])
watch([taskId, checkTabs], () => {
  if (!checkTabs.value.some(tab => tab.category === activeCheckTab.value)) {
    activeCheckTab.value = checkTabs.value[0]?.category || ''
  }
}, { immediate: true })
watch(activeCheckTab, () => { activeCheckGroup.value = checkTabGroups.value[0]?.id || '' })
const taskFiltersExpanded = ref(true)
const taskFilters = reactive({
  keyword: '', project: '', category: '', type: '', executor: '',
  dateFrom: '', dateTo: '', status: '', result: '',
  overdue: props.request.kind === 'inspection' && props.request.view === 'overdue' ? '是' : '',
})
const taskCategoryOptions = computed(() => [...new Set(projectTasks.value.map(row => row.categories).filter(Boolean))])
const taskTypeOptions = computed(() => [...new Set(projectTasks.value.map(row => row.inspectionType || '值班检查'))])
const filteredProjectTasks = computed(() => {
  const includes = (value, keywordText) => String(value || '').toLowerCase().includes(keywordText.trim().toLowerCase())
  return projectTasks.value.filter(row => {
    const inspectionDate = row.status === '已完成' ? (row.executed || '') : ''
    if (taskFilters.keyword
      && !includes(row.number, taskFilters.keyword)
      && !includes(row.taskName, taskFilters.keyword)) return false
    if (taskFilters.category && row.categories !== taskFilters.category) return false
    if (taskFilters.type && (row.inspectionType || '值班检查') !== taskFilters.type) return false
    if (taskFilters.executor && !includes(row.executor, taskFilters.executor)) return false
    if (taskFilters.dateFrom && (!inspectionDate || inspectionDate < taskFilters.dateFrom)) return false
    if (taskFilters.dateTo && (!inspectionDate || inspectionDate > taskFilters.dateTo)) return false
    if (taskFilters.status && row.status !== taskFilters.status) return false
    if (taskFilters.result && taskResultText(row) !== taskFilters.result) return false
    if (taskFilters.overdue && (isTaskOverdue(row) ? '是' : '否') !== taskFilters.overdue) return false
    return true
  })
})
const allOverdueCategoryOptions = computed(() => [...new Set(allOverdueRows.value.map(row => row.categories).filter(Boolean))])
const allOverdueTypeOptions = computed(() => [...new Set(allOverdueRows.value.map(row => row.inspectionType || '值班检查'))])
const taskPages = computed(() => Math.max(1, Math.ceil(filteredProjectTasks.value.length / taskPageSize.value)))
const pagedTasks = computed(() => {
  const start = (taskPage.value - 1) * taskPageSize.value
  return filteredProjectTasks.value.slice(start, start + taskPageSize.value)
})
const taskProjectOptions = computed(() => [...new Set(allOverdueRows.value.map(row => row.projectName).filter(Boolean))])
const filteredAllOverdue = computed(() => {
  const includes = (value, text) => String(value || '').toLowerCase().includes(text.trim().toLowerCase())
  return allOverdueRows.value.filter(row => {
    const inspectionDate = row.executed || row.deadline || ''
    if (taskFilters.project && row.projectName !== taskFilters.project) return false
    if (taskFilters.keyword
      && !includes(row.number, taskFilters.keyword)
      && !includes(row.taskName, taskFilters.keyword)) return false
    if (taskFilters.category && row.categories !== taskFilters.category) return false
    if (taskFilters.type && (row.inspectionType || '值班检查') !== taskFilters.type) return false
    if (taskFilters.executor && !includes(row.executor, taskFilters.executor)) return false
    if (taskFilters.dateFrom && (!inspectionDate || inspectionDate < taskFilters.dateFrom)) return false
    if (taskFilters.dateTo && (!inspectionDate || inspectionDate > taskFilters.dateTo)) return false
    if (taskFilters.status && row.status !== taskFilters.status) return false
    if (taskFilters.result && taskResultText(row) !== taskFilters.result) return false
    if (taskFilters.overdue && (isTaskOverdue(row) ? '是' : '否') !== taskFilters.overdue) return false
    return true
  })
})
const allOverduePages = computed(() => Math.max(1, Math.ceil(filteredAllOverdue.value.length / taskPageSize.value)))
const pagedAllOverdue = computed(() => {
  const start = (taskPage.value - 1) * taskPageSize.value
  return filteredAllOverdue.value.slice(start, start + taskPageSize.value)
})
const allOverdueColumns = columns('项目名称|任务单编号|任务来源|巡检分类|检查类型|任务名称|登记人|巡检日期|状态|结果|是否逾期')
const inspectionTaskColumns = columns('任务单编号|任务来源|巡检分类|检查类型|任务名称|登记人|巡检日期|状态|结果|是否逾期')
function taskResultText(row) {
  if (!row.completed) return '—'
  return row.hazardCount > 0 ? '有隐患' : '正常'
}
const taskDetailFields = computed(() => {
  const row = selectedTask.value
  if (!row) return []
  const project = props.data.projects.get(row.projectId)
  return [
    { label: '巡检任务单编号', value: row.number },
    { label: '任务名称', value: row.taskName || '—' },
    { label: '任务来源', value: row.source || '—' },
    { label: '项目名称', value: project?.label || selectedName.value },
    { label: '登记人', value: row.executor || '—' },
    { label: '巡检分类', value: row.categories || '—' },
    { label: '检查类型', value: row.inspectionType || '值班检查' },
    { label: '危大工程现场巡视', value: row.majorHazardPatrol || '未关联' },
    { label: '同行人', value: row.companions?.length ? row.companions.join('、') : '' },
    { label: '截止日期', value: row.deadline || '—' },
    { label: '巡检日期', value: row.executed || '—' },
    { label: '状态', value: row.status || '—', tone: row.completed ? 'done' : 'pending' },
  ]
})
watch([projectId, inspectionScope], () => {
  taskId.value = ''
  taskPage.value = 1
  resetTaskFilters()
})
watch(taskFilters, () => { taskPage.value = 1 })
watch(taskPageSize, () => { taskPage.value = 1 })
watch(taskPages, (pages) => { if (taskPage.value > pages) taskPage.value = pages })
watch(allOverduePages, (pages) => { if (taskPage.value > pages) taskPage.value = pages })
function resetTaskFilters() {
  for (const key of Object.keys(taskFilters)) taskFilters[key] = ''
}
// 巡检隐患闭环三层下钻：项目台账 → 单项目整改单台账 → 整改单详情。
const hazardSummary = computed(() => rectificationOverdue ? '隐患整改逾期'
  : hazardScopes.find(item => item.value === hazardScope.value)?.summary)
const isAllOverdueHazards = computed(() => rectificationOverdue && !projectId.value)
const projectHazards = computed(() => selected.value?.rows || [])
const allOverdueHazards = computed(() => {
  if (!rectificationOverdue) return []
  return props.data.hazards
    .filter(row => isHazardRectificationOverdue(row))
    .map(row => ({ ...row, projectName: projectNameById.value.get(row.projectId) || row.projectName || '未匹配项目' }))
})
const selectedHazard = computed(() => projectHazards.value.find(row => row.id === hazardId.value)
  || allOverdueHazards.value.find(row => row.id === hazardId.value))
const hazardLedgerColumns = columns('整改单编号|巡检分类|隐患类别|隐患等级|当前节点|整改人|复查人|整改单下发日期|整改截止日期|是否逾期|状态')
const allOverdueHazardColumns = columns('项目名称|整改单编号|巡检分类|隐患类别|隐患等级|当前节点|整改人|复查人|整改单下发日期|整改截止日期|是否逾期|状态')
const hazardDetailFields = computed(() => {
  const row = selectedHazard.value
  if (!row) return []
  const project = props.data.projects.get(row.projectId)
  return [
    { label: '整改单编号', value: row.number },
    { label: '巡检任务单编号', value: row.taskNo || '—' },
    { label: '项目名称', value: project?.label || selectedName.value },
    { label: '巡检分类', value: row.category || '—' },
    { label: '登记人', value: row.inspector || '—' },
    { label: '整改单下发日期', value: row.issued || '—' },
    { label: '施工单位整改人', value: row.rectifier || '—' },
    { label: '监理单位复核人', value: row.reviewer || '—' },
    { label: '下发整改单抄送人', value: '未设置' },
    { label: '整改单完成抄送人', value: '未设置' },
    { label: '整改截止日期', value: row.deadline || '—' },
    { label: '状态', value: row.status || '—', tone: row.status === '已关闭' ? 'done' : 'pending' },
    { label: '当前流程节点', value: row.node || '—' },
    { label: '关闭日期', value: row.closed || '—' },
  ]
})
// 整改单台账筛选与分页
const hazardFiltersExpanded = ref(true)
const rectificationPreset = rectificationOverdue ? { overdue: '是' } : {}
const hazardFilters = reactive({
  keyword: '', project: '', category: '', level: '', node: '', status: '',
  rectifier: '', reviewer: '', dateFrom: '', dateTo: '', overdue: '', ...rectificationPreset,
})
const hazardPage = ref(1)
const hazardPageSize = ref(10)
const hazardOptionRows = computed(() => isAllOverdueHazards.value ? allOverdueHazards.value : projectHazards.value)
const hazardProjectOptions = computed(() => [...new Set(allOverdueHazards.value.map(row => row.projectName).filter(Boolean))])
const hazardCategoryOptions = computed(() => [...new Set(hazardOptionRows.value.map(row => row.category).filter(Boolean))])
const hazardLevelOptions = computed(() => [...new Set(hazardOptionRows.value.map(row => row.level).filter(Boolean))])
const HAZARD_NODE_ORDER = ['施工单位整改', '监理单位复核', '项目经理审批', '已关闭']
const hazardNodeOptions = computed(() => {
  const nodes = [...new Set(hazardOptionRows.value.map(row => row.node).filter(Boolean))]
  return [...HAZARD_NODE_ORDER.filter(node => nodes.includes(node)), ...nodes.filter(node => !HAZARD_NODE_ORDER.includes(node))]
})
const hazardStatusOptions = computed(() => hazardStates.map(item => item.label))
const filteredProjectHazards = computed(() => {
  const includes = (value, keywordText) => String(value || '').toLowerCase().includes(keywordText.trim().toLowerCase())
  return projectHazards.value.filter(row => {
    if (hazardFilters.keyword && !includes(row.number, hazardFilters.keyword)) return false
    if (hazardFilters.category && row.category !== hazardFilters.category) return false
    if (hazardFilters.level && row.level !== hazardFilters.level) return false
    if (hazardFilters.node && row.node !== hazardFilters.node) return false
    if (hazardFilters.status && row.status !== hazardFilters.status) return false
    if (hazardFilters.rectifier && !includes(row.rectifier, hazardFilters.rectifier)) return false
    if (hazardFilters.reviewer && !includes(row.reviewer, hazardFilters.reviewer)) return false
    if (hazardFilters.dateFrom && (!row.issued || row.issued < hazardFilters.dateFrom)) return false
    if (hazardFilters.dateTo && (!row.issued || row.issued > hazardFilters.dateTo)) return false
    if (hazardFilters.overdue && (row.overdue ? '是' : '否') !== hazardFilters.overdue) return false
    return true
  })
})
const hazardPages = computed(() => Math.max(1, Math.ceil(filteredProjectHazards.value.length / hazardPageSize.value)))
const pagedHazards = computed(() => {
  const start = (hazardPage.value - 1) * hazardPageSize.value
  return filteredProjectHazards.value.slice(start, start + hazardPageSize.value)
})
const filteredAllOverdueHazards = computed(() => {
  const includes = (value, keywordText) => String(value || '').toLowerCase().includes(keywordText.trim().toLowerCase())
  return allOverdueHazards.value.filter(row => {
    if (hazardFilters.keyword && !includes(row.number, hazardFilters.keyword)) return false
    if (hazardFilters.project && row.projectName !== hazardFilters.project) return false
    if (hazardFilters.category && row.category !== hazardFilters.category) return false
    if (hazardFilters.level && row.level !== hazardFilters.level) return false
    if (hazardFilters.node && row.node !== hazardFilters.node) return false
    if (hazardFilters.status && row.status !== hazardFilters.status) return false
    if (hazardFilters.rectifier && !includes(row.rectifier, hazardFilters.rectifier)) return false
    if (hazardFilters.reviewer && !includes(row.reviewer, hazardFilters.reviewer)) return false
    if (hazardFilters.dateFrom && (!row.issued || row.issued < hazardFilters.dateFrom)) return false
    if (hazardFilters.dateTo && (!row.issued || row.issued > hazardFilters.dateTo)) return false
    if (hazardFilters.overdue && (row.overdue ? '是' : '否') !== hazardFilters.overdue) return false
    return true
  })
})
const allOverdueHazardPages = computed(() => Math.max(1, Math.ceil(filteredAllOverdueHazards.value.length / hazardPageSize.value)))
const pagedAllOverdueHazards = computed(() => {
  const start = (hazardPage.value - 1) * hazardPageSize.value
  return filteredAllOverdueHazards.value.slice(start, start + hazardPageSize.value)
})
function resetHazardFilters() {
  for (const key of Object.keys(hazardFilters)) hazardFilters[key] = ''
}
function shortPerson(value) {
  return String(value || '').split('（')[0]
}
watch([projectId, hazardScope], () => {
  hazardId.value = ''
  hazardPage.value = 1
  resetHazardFilters()
  Object.assign(hazardFilters, rectificationPreset)
})
watch(hazardFilters, () => { hazardPage.value = 1 })
watch(hazardPageSize, () => { hazardPage.value = 1 })
watch(hazardPages, (pages) => { if (hazardPage.value > pages) hazardPage.value = pages })
watch(allOverdueHazardPages, (pages) => { if (hazardPage.value > pages) hazardPage.value = pages })

const hazardFlow = computed(() => {
  const row = selectedHazard.value
  if (!row) return []
  const steps = [
    { label: '待整改', date: row.issued },
    { label: '待验收', date: row.rectifyRecord?.date || '' },
    { label: '待复查', date: row.reviewRecord?.date || '' },
    { label: '已关闭', date: row.closed || '' },
  ]
  const closed = row.status === '已关闭'
  const currentIndex = closed ? -1 : steps.findIndex(step => step.label === row.status)
  return steps.map((step, index) => ({
    ...step,
    state: closed || index < currentIndex ? 'done' : index === currentIndex ? 'current' : 'pending',
  }))
})
const hazardFlowCollapsed = ref(false)
watch([tab, filter, keyword, inspectionScope], () => { summaryPage.value = 1 })
watch(summaryPageSize, () => { summaryPage.value = 1 })
watch(summaryPages, (pages) => { if (summaryPage.value > pages) summaryPage.value = pages })

function selectProject(group) {
  projectId.value = group.id
}

function backToProjectLedger() {
  taskId.value = ''
  hazardId.value = ''
  projectId.value = ''
}

// 考核排名下钻到单项目后，返回“所有项目”排名台账；先切到该项目所在页，再把焦点还给刚才点开的项目。
function backToAllProjects() {
  const id = projectId.value
  const index = previewRows.value.findIndex(row => row.id === id)
  if (index >= 0) assessmentPage.value = Math.floor(index / assessmentPageSize.value) + 1
  projectId.value = ''
  nextTick(() => {
    if (!id) return
    dialog.value?.querySelector(`[data-project-row="${CSS.escape(id)}"]`)?.focus()
  })
}

function changeTab(nextTab) {
  if (activeTab.value === nextTab) return
  if (nextTab === 'overview') projectId.value = ''
  tab.value = nextTab
}

const expandedBatch = ref('')
watch([tab, projectId], () => { expandedBatch.value = '' })
const previewRows = computed(() => {
  const rows = props.data.demo ? props.data.assessment.filter(row => !assessmentType.value || row.typeId === assessmentType.value)
    : period.value ? getAssessmentPreview(period.value, assessmentType.value) : []
  return rows.filter(row => !search.value || row.name.toLowerCase().includes(search.value))
})
const previewProject = computed(() => previewRows.value.find(row => row.id === projectId.value))

// 考核排名一览分页
const assessmentPage = ref(1)
const assessmentPageSize = ref(10)
const assessmentPages = computed(() => Math.max(1, Math.ceil(previewRows.value.length / assessmentPageSize.value)))
const pagedPreviewRows = computed(() => {
  const start = (assessmentPage.value - 1) * assessmentPageSize.value
  return previewRows.value.slice(start, start + assessmentPageSize.value)
})
watch(assessmentPages, (pages) => { if (assessmentPage.value > pages) assessmentPage.value = pages })
watch(assessmentPageSize, () => { assessmentPage.value = 1 })
watch([period, assessmentType, keyword], () => { assessmentPage.value = 1 })

function close() {
  emit('close')
}

function handleBackdrop(event) {
  if (event.target === dialog.value) close()
}
</script>

<template>
  <dialog ref="dialog" class="hd-dialog" aria-labelledby="hd-dialog-title" @cancel.prevent="close" @click="handleBackdrop">
    <div class="hd-dialog-inner">
      <header class="hd-dialog-head">
        <div><p v-if="!data.demo">工程指挥部 · 项目明细</p><h2 id="hd-dialog-title">{{ panel.title }}</h2></div>
        <button type="button" class="hd-icon-button" aria-label="关闭明细" @click="close"><Close /></button>
      </header>

      <div v-if="currentView && !(isInspection && taskId)" class="hd-dialog-controls" :class="{ 'hd-sampling-controls': isSampling }">
        <div v-if="Object.keys(panel.tabs).length > 1" class="hd-tabs" :aria-label="isSampling ? '抽查环节' : '明细视图'">
          <button v-for="(label, id) in panel.tabs" :key="id" type="button" :aria-pressed="activeTab === id"
            @click="changeTab(id)">{{ label }}</button>
        </div>
        <div v-if="isSampling && samplingPhase === 'results'" class="hd-tabs" aria-label="监理抽检视图">
          <button type="button" :aria-pressed="tab === 'results'" @click="tab = 'results'">抽检结果</button>
          <button type="button" :aria-pressed="tab === 'sampling'" @click="tab = 'sampling'">抽检批次</button>
        </div>
        <div class="hd-filters">
          <div v-if="isSampling" class="hd-sampling-dates">
            <span>{{ samplingDateControl }}</span>
            <div class="hd-tabs" aria-label="日期范围">
              <button type="button" :aria-pressed="samplingRange === 'month'" @click="setSamplingRange('month')">本月</button>
              <button type="button" :aria-pressed="samplingRange === 'all'" @click="setSamplingRange('all')">全部</button>
            </div>
            <input v-model="samplingStart" type="date" aria-label="开始日期" :max="samplingEnd || today">
            <span aria-hidden="true">至</span>
            <input v-model="samplingEnd" type="date" aria-label="结束日期" :min="samplingStart || undefined" :max="today">
          </div>
          <select v-if="request.kind === 'inspection'" v-model="inspectionScope" aria-label="任务统计范围">
            <option v-for="item in inspectionScopes" :key="item.value" :value="item.value">{{ item.label }}</option>
          </select>
          <select v-if="request.kind === 'hazards'" v-model="hazardScope" aria-label="整改单统计范围">
            <option v-for="item in hazardScopes" :key="item.value" :value="item.value">{{ item.label }}</option>
          </select>
          <select v-if="isHazardCategory && !projectId && hazardCategories.groups.length" v-model="hazardCategory" aria-label="隐患类别">
            <option value="">全部类别</option>
            <option :value="remainingHazardCategories">其他（前五类以外）</option>
            <option v-for="item in hazardCategories.groups" :key="item.id" :value="item.id">{{ item.label }}</option>
          </select>
          <select v-if="currentView.filters.length && !(isHazardCategory && projectId)" v-model="filter" :aria-label="isHazardCategory ? '隐患等级' : '筛选明细'">
            <option value="">{{ isHazardCategory ? '全部等级' : '全部条件' }}</option>
            <option v-for="item in currentView.filters" :key="item">{{ item }}</option>
          </select>
          <input v-if="!projectId" v-model="keyword" type="search" aria-label="搜索项目" placeholder="搜索项目">
        </div>
      </div>
      <template v-if="currentView">
        <div class="hd-dialog-caption">
          <template v-if="isInspection">
            <button v-if="projectId || (isAllOverdueTasks && taskId)" type="button" class="hd-back-button"
              :aria-label="taskId ? '返回任务台账' : '返回项目台账'"
              @click="taskId ? (taskId = '') : backToProjectLedger()">
              <ArrowLeft aria-hidden="true" /><span>{{ taskId ? '返回任务台账' : '返回项目台账' }}</span>
            </button>
            <template v-if="taskId">
              <strong>{{ isAllOverdueTasks ? selectedTask?.projectName : selectedName }}</strong><span aria-hidden="true">/</span><strong>{{ selectedTask?.number }}</strong>
            </template>
            <template v-else-if="isAllOverdueTasks">
              <strong>全部项目</strong><span aria-hidden="true">/</span><strong>逾期未完成任务</strong>
              <span>{{ filteredAllOverdue.length }} 条</span>
            </template>
            <template v-else-if="projectId">
              <strong>{{ selectedName }}</strong>
              <span>{{ filteredProjectTasks.length === projectTasks.length ? projectTasks.length : filteredProjectTasks.length + ' / ' + projectTasks.length }} 条</span>
            </template>
            <template v-else>
              <strong>{{ inspectionSummary }}</strong><span>{{ groups.length }} 个项目</span>
            </template>
          </template>
          <template v-else-if="isHazards || (isHazardCategory && projectId)">
            <button v-if="projectId || (isAllOverdueHazards && hazardId)" type="button" class="hd-back-button"
              :aria-label="hazardId ? '返回整改单台账' : '返回项目台账'"
              @click="hazardId ? (hazardId = '') : backToProjectLedger()">
              <ArrowLeft aria-hidden="true" /><span>{{ hazardId ? '返回整改单台账' : '返回项目台账' }}</span>
            </button>
            <template v-if="hazardId">
              <strong>{{ isAllOverdueHazards ? selectedHazard?.projectName : selectedName }}</strong><span aria-hidden="true">/</span><strong>{{ selectedHazard?.number }}</strong>
            </template>
            <template v-else-if="isAllOverdueHazards">
              <strong>全部项目</strong><span aria-hidden="true">/</span><strong>逾期整改单</strong>
              <span>{{ filteredAllOverdueHazards.length }} 条</span>
            </template>
            <template v-else-if="projectId">
              <strong>{{ selectedName }}</strong>
              <span>{{ filteredProjectHazards.length === projectHazards.length ? projectHazards.length : filteredProjectHazards.length + ' / ' + projectHazards.length }} 条</span>
            </template>
            <template v-else>
              <strong>{{ hazardSummary }}</strong><span>{{ groups.length }} 个项目</span>
            </template>
          </template>
          <template v-else-if="isWork && projectId">
            <button type="button" class="hd-back-button" aria-label="返回项目台账" @click="backToProjectLedger()">
              <ArrowLeft aria-hidden="true" /><span>返回项目台账</span>
            </button>
            <strong>{{ selectedName }}</strong><span>{{ detailRows.length }} 条</span>
          </template>
          <template v-else>
            <template v-if="projectId">
              <button type="button" class="hd-text-button" @click="projectId = ''">全部项目</button>
              <span aria-hidden="true">/</span><strong>{{ selectedName }}</strong>
              <span>{{ detailRows.length }} {{ isHazardCategory || request.kind === 'majorHazards' ? '张' : '条' }}</span>
            </template>
            <template v-else>
              <strong>{{ isHazardCategory ? '安全 · 其他' : (panel.summary || panel.tabs[activeTab]) }}</strong><span>{{ groups.length }} 个项目</span>
            </template>
          </template>
          <span v-if="isSampling && tab === 'coverage'">抽查结论截至今日</span>
          <span v-if="isWork">{{ today }}</span>
        </div>

        <template v-if="isInspection && taskId && selectedTask">
          <div class="hd-task-detail">
            <dl class="hd-task-fields">
              <div v-for="field in taskDetailFields" :key="field.label">
                <dt>{{ field.label }}</dt>
                <dd :class="field.tone ? 'is-' + field.tone : ''">{{ field.value || '—' }}</dd>
              </div>
            </dl>
            <div v-if="selectedTask.checkGroups?.length" class="hd-task-checks" aria-label="检查项">
              <div class="hd-section-title">检查项</div>
              <div class="hd-check-tabs" role="tablist" aria-label="检查项分类">
                <button v-for="tab in checkTabs" :key="tab.category" type="button" role="tab"
                  :aria-selected="activeCheckTab === tab.category" :class="{ 'is-active': activeCheckTab === tab.category }"
                  @click="activeCheckTab = tab.category">{{ tab.category }}（{{ tab.itemCount }}项）</button>
              </div>
              <div class="hd-check-layout">
                <div class="hd-check-side" role="tablist" aria-label="检查类别">
                  <button v-for="group in checkTabGroups" :key="group.id" type="button" role="tab"
                    :aria-selected="activeCheckGroupData?.id === group.id" :class="{ 'is-active': activeCheckGroupData?.id === group.id }"
                    @click="activeCheckGroup = group.id">
                    <span>{{ group.label }}</span><span class="hd-check-badge">{{ group.items.length }}</span>
                  </button>
                </div>
                <div class="hd-check-content">
                  <div class="hd-check-content-head">{{ activeCheckGroupData?.label }}（{{ activeCheckGroupData?.items.length || 0 }}项）</div>
                  <ul class="hd-check-items">
                    <li v-for="item in activeCheckGroupData?.items || []" :key="item.id">{{ item.label }}</li>
                  </ul>
                </div>
              </div>
            </div>
            <div v-if="selectedTask.completed" class="hd-task-result" aria-label="巡检结果">
              <div class="hd-section-title">巡检结果</div>
              <div class="hd-result-status">
                <span v-if="selectedTask.hazardCount" class="hd-result-hazard">
                  ⚠ 有隐患（{{ selectedTask.hazardItems?.length || selectedTask.hazardCount }} 项）
                </span>
                <span v-else class="hd-result-ok">✓ 全部正常</span>
              </div>
              <div class="hd-result-photo-row"><span>巡检照片</span><span>未上传</span></div>
              <ul v-if="selectedTask.hazardItems?.length" class="hd-hazard-list">
                <li v-for="(hazard, index) in selectedTask.hazardItems" :key="hazard.id">
                  <div class="hd-hazard-title">隐患 {{ index + 1 }}</div>
                  <div class="hd-hazard-line">隐患类别：{{ hazard.category || '未填写' }}</div>
                  <div class="hd-hazard-line">隐患等级：{{ hazard.level || '未设置' }}</div>
                  <div class="hd-hazard-line">整改要求：{{ hazard.requirement || '未填写' }}</div>
                  <div class="hd-hazard-line">隐患说明：{{ hazard.description || '未填写' }}</div>
                  <div class="hd-result-photo-row">
                    <span>隐患照片</span><span>{{ hazard.photos?.length ? hazard.photos.join('、') : '未上传' }}</span>
                  </div>
                  <div v-if="hazard.hasRectify" class="hd-rectify-row">
                    <span class="hd-rectify-label">整改单</span>
                    <b class="hd-rectify-no">{{ hazard.number || '—' }}</b>
                    <span v-if="hazard.status" class="hd-rectify-status">{{ hazard.status }}</span>
                    <span v-if="hazard.deadline" class="hd-rectify-meta">· 截止{{ hazard.deadline }}</span>
                  </div>
                  <template v-if="hazard.hasRectify">
                    <div class="hd-hazard-line">施工单位整改人：{{ hazard.rectifier || '未设置' }}</div>
                    <div class="hd-hazard-line">监理单位复核人：{{ hazard.reviewer || '未设置' }}</div>
                    <div class="hd-hazard-line">下发整改单抄送人：{{ hazard.copyDispatch || '未设置' }}</div>
                    <div class="hd-hazard-line">整改单完成抄送人：{{ hazard.copyComplete || '未设置' }}</div>
                  </template>
                </li>
              </ul>
              <div v-else-if="selectedTask.hazardCount" class="hd-hazard-line">暂无隐患明细</div>
            </div>
          </div>
        </template>
        <template v-else-if="isHazardLedger && hazardId && selectedHazard">
          <div class="hd-task-detail">
            <dl class="hd-task-fields">
              <div v-for="field in hazardDetailFields" :key="field.label">
                <dt>{{ field.label }}</dt>
                <dd :class="field.tone ? 'is-' + field.tone : ''">{{ field.value || '—' }}</dd>
              </div>
            </dl>
            <div class="hd-task-result">
              <div class="hd-section-title">巡检照片</div>
              <div class="hd-result-photo-row"><span>巡检照片</span><span>未上传</span></div>
            </div>
            <div class="hd-task-result">
              <div class="hd-section-title">隐患信息</div>
              <div class="hd-hazard-line">隐患类别：{{ selectedHazard.hazardCategory || '—' }}</div>
              <div class="hd-hazard-line">隐患等级：{{ selectedHazard.level || '未设置' }}</div>
              <div class="hd-hazard-line">整改要求：{{ selectedHazard.requirement || '未填写' }}</div>
              <div class="hd-hazard-line">隐患说明：{{ selectedHazard.description || '未填写' }}</div>
              <div class="hd-result-photo-row">
                <span>隐患照片</span>
                <span>{{ selectedHazard.photos?.length ? selectedHazard.photos.join('、') : '未上传' }}</span>
              </div>
            </div>
            <div v-if="selectedHazard.rectifyRecord" class="hd-task-result">
              <div class="hd-section-title">整改信息</div>
              <div class="hd-hazard-line">施工单位整改人：{{ selectedHazard.rectifier || '—' }}</div>
              <div class="hd-hazard-line">日期：{{ selectedHazard.rectifyRecord.date }}</div>
              <div class="hd-hazard-line">照片：{{ selectedHazard.rectifyRecord.photos?.length ? selectedHazard.rectifyRecord.photos.join('、') : '未上传' }}</div>
              <div class="hd-hazard-line">说明：{{ selectedHazard.rectifyRecord.note }}</div>
            </div>
            <div v-if="selectedHazard.reviewRecord" class="hd-task-result">
              <div class="hd-section-title">复查信息</div>
              <div class="hd-hazard-line">日期：{{ selectedHazard.reviewRecord.date }}</div>
              <div class="hd-hazard-line">结果：{{ selectedHazard.reviewRecord.result }}</div>
              <div class="hd-hazard-line">意见：{{ selectedHazard.reviewRecord.comment }}</div>
            </div>
            <div v-if="hazardFlow.length" class="hd-task-result">
              <div class="hd-section-title hd-section-title-collapsible">
                <span>流程记录</span>
                <button type="button" class="hd-flow-toggle" :aria-expanded="!hazardFlowCollapsed"
                  @click="hazardFlowCollapsed = !hazardFlowCollapsed">{{ hazardFlowCollapsed ? '展开 ▸' : '收起 ▾' }}</button>
              </div>
              <div v-show="!hazardFlowCollapsed" class="hd-flow">
                <div v-for="step in hazardFlow" :key="step.label" class="hd-flow-item"
                  :class="{ 'is-current': step.state === 'current', 'is-done': step.state === 'done' }">
                  <span class="hd-flow-dot" aria-hidden="true"></span>
                  <div class="hd-flow-body">
                    <span class="hd-flow-label">{{ step.label }}</span>
                    <span class="hd-flow-date">{{ step.date || '进行中' }}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </template>
        <template v-else>
          <div v-if="isInspection && projectId" class="hd-filters hd-task-filters" aria-label="任务台账筛选">
            <div class="hd-task-filter-row">
              <input v-model="taskFilters.keyword" type="search" aria-label="任务单编号或任务名称" placeholder="任务单编号 / 任务名称">
              <select v-model="taskFilters.category" aria-label="巡检分类">
                <option value="">全部巡检分类</option>
                <option v-for="item in taskCategoryOptions" :key="item" :value="item">{{ item }}</option>
              </select>
              <select v-model="taskFilters.type" aria-label="检查类型">
                <option value="">全部检查类型</option>
                <option v-for="item in taskTypeOptions" :key="item" :value="item">{{ item }}</option>
              </select>
              <input v-model="taskFilters.executor" type="search" aria-label="登记人" placeholder="登记人">
              <button type="button" class="hd-filter-toggle" :aria-expanded="taskFiltersExpanded"
                aria-controls="hd-task-filter-more" @click="taskFiltersExpanded = !taskFiltersExpanded">
                {{ taskFiltersExpanded ? '收起' : '展开' }}
                <ArrowUp v-if="taskFiltersExpanded" aria-hidden="true" />
                <ArrowDown v-else aria-hidden="true" />
              </button>
            </div>
            <div v-show="taskFiltersExpanded" id="hd-task-filter-more" class="hd-task-filter-row">
              <span class="hd-task-date-range">
                <span>巡检日期</span>
                <input v-model="taskFilters.dateFrom" type="date" aria-label="巡检日期开始" :max="taskFilters.dateTo || today">
                <span aria-hidden="true">至</span>
                <input v-model="taskFilters.dateTo" type="date" aria-label="巡检日期结束" :min="taskFilters.dateFrom || undefined" :max="today">
              </span>
              <select v-model="taskFilters.status" aria-label="状态">
                <option value="">全部状态</option>
                <option value="未完成">未完成</option>
                <option value="已完成">已完成</option>
              </select>
              <select v-model="taskFilters.result" aria-label="结果">
                <option value="">全部结果</option>
                <option value="正常">正常</option>
                <option value="有隐患">有隐患</option>
              </select>
              <select v-model="taskFilters.overdue" aria-label="是否逾期">
                <option value="">全部逾期情况</option>
                <option value="是">是</option>
                <option value="否">否</option>
              </select>
              <button type="button" class="hd-text-button" @click="resetTaskFilters">重置</button>
            </div>
          </div>
          <div v-if="isAllOverdueHazards" class="hd-filters hd-task-filters" aria-label="逾期整改单筛选">
            <div class="hd-task-filter-row">
              <input v-model="hazardFilters.keyword" type="search" aria-label="整改单编号" placeholder="整改单编号">
              <select v-model="hazardFilters.project" aria-label="项目名称">
                <option value="">项目名称</option>
                <option v-for="item in hazardProjectOptions" :key="item" :value="item">{{ item }}</option>
              </select>
              <select v-model="hazardFilters.category" aria-label="巡检分类">
                <option value="">巡检分类</option>
                <option v-for="item in hazardCategoryOptions" :key="item" :value="item">{{ item }}</option>
              </select>
              <select v-model="hazardFilters.level" aria-label="隐患等级">
                <option value="">隐患等级</option>
                <option v-for="item in hazardLevelOptions" :key="item" :value="item">{{ item }}</option>
              </select>
              <select v-model="hazardFilters.node" aria-label="当前节点">
                <option value="">当前节点</option>
                <option v-for="item in hazardNodeOptions" :key="item" :value="item">{{ item }}</option>
              </select>
              <button type="button" class="hd-text-button" @click="resetHazardFilters">重置</button>
            </div>
            <div class="hd-task-filter-row">
              <input v-model="hazardFilters.rectifier" type="search" aria-label="整改人" placeholder="整改人">
              <input v-model="hazardFilters.reviewer" type="search" aria-label="复查人" placeholder="复查人">
              <span class="hd-task-date-range">
                <span>下发日期</span>
                <input v-model="hazardFilters.dateFrom" type="date" aria-label="整改单下发日期开始" :max="hazardFilters.dateTo || today">
                <span aria-hidden="true">至</span>
                <input v-model="hazardFilters.dateTo" type="date" aria-label="整改单下发日期结束" :min="hazardFilters.dateFrom || undefined" :max="today">
              </span>
              <select v-model="hazardFilters.status" aria-label="状态">
                <option value="">状态</option>
                <option v-for="item in hazardStatusOptions" :key="item" :value="item">{{ item }}</option>
              </select>
              <select v-model="hazardFilters.overdue" aria-label="是否逾期">
                <option value="">是否逾期</option>
                <option value="是">是</option>
                <option value="否">否</option>
              </select>
            </div>
          </div>
          <div v-if="isHazardLedger && projectId" class="hd-filters hd-task-filters" aria-label="整改单台账筛选">
            <div class="hd-task-filter-row">
              <input v-model="hazardFilters.keyword" type="search" aria-label="整改单编号" placeholder="整改单编号">
              <select v-model="hazardFilters.category" aria-label="巡检分类">
                <option value="">巡检分类</option>
                <option v-for="item in hazardCategoryOptions" :key="item" :value="item">{{ item }}</option>
              </select>
              <select v-model="hazardFilters.level" aria-label="隐患等级">
                <option value="">隐患等级</option>
                <option v-for="item in hazardLevelOptions" :key="item" :value="item">{{ item }}</option>
              </select>
              <select v-model="hazardFilters.node" aria-label="当前节点">
                <option value="">当前节点</option>
                <option v-for="item in hazardNodeOptions" :key="item" :value="item">{{ item }}</option>
              </select>
              <select v-model="hazardFilters.status" aria-label="状态">
                <option value="">状态</option>
                <option v-for="item in hazardStatusOptions" :key="item" :value="item">{{ item }}</option>
              </select>
              <button type="button" class="hd-filter-toggle" :aria-expanded="hazardFiltersExpanded"
                aria-controls="hd-hazard-filter-more" @click="hazardFiltersExpanded = !hazardFiltersExpanded">
                {{ hazardFiltersExpanded ? '收起' : '展开' }}
                <ArrowUp v-if="hazardFiltersExpanded" aria-hidden="true" />
                <ArrowDown v-else aria-hidden="true" />
              </button>
            </div>
            <div v-show="hazardFiltersExpanded" id="hd-hazard-filter-more" class="hd-task-filter-row">
              <input v-model="hazardFilters.rectifier" type="search" aria-label="整改人" placeholder="整改人">
              <input v-model="hazardFilters.reviewer" type="search" aria-label="复查人" placeholder="复查人">
              <span class="hd-task-date-range">
                <span>下发日期</span>
                <input v-model="hazardFilters.dateFrom" type="date" aria-label="整改单下发日期开始" :max="hazardFilters.dateTo || today">
                <span aria-hidden="true">至</span>
                <input v-model="hazardFilters.dateTo" type="date" aria-label="整改单下发日期结束" :min="hazardFilters.dateFrom || undefined" :max="today">
              </span>
              <select v-model="hazardFilters.overdue" aria-label="是否逾期">
                <option value="">是否逾期</option>
                <option value="是">是</option>
                <option value="否">否</option>
              </select>
              <button type="button" class="hd-text-button" @click="resetHazardFilters">重置</button>
            </div>
          </div>
          <div v-if="isAllOverdueTasks" class="hd-filters hd-task-filters" aria-label="逾期任务筛选">
            <div class="hd-task-filter-row">
              <input v-model="taskFilters.keyword" type="search" aria-label="任务单编号或任务名称" placeholder="任务单编号 / 任务名称">
              <select v-model="taskFilters.project" aria-label="项目名称">
                <option value="">项目名称</option>
                <option v-for="item in taskProjectOptions" :key="item" :value="item">{{ item }}</option>
              </select>
              <select v-model="taskFilters.category" aria-label="巡检分类">
                <option value="">巡检分类</option>
                <option v-for="item in allOverdueCategoryOptions" :key="item" :value="item">{{ item }}</option>
              </select>
              <select v-model="taskFilters.type" aria-label="检查类型">
                <option value="">检查类型</option>
                <option v-for="item in allOverdueTypeOptions" :key="item" :value="item">{{ item }}</option>
              </select>
              <input v-model="taskFilters.executor" type="search" aria-label="登记人" placeholder="登记人">
              <button type="button" class="hd-text-button" @click="resetTaskFilters">重置</button>
            </div>
            <div class="hd-task-filter-row">
              <span class="hd-task-date-range">
                <span>巡检日期</span>
                <input v-model="taskFilters.dateFrom" type="date" aria-label="巡检日期开始" :max="taskFilters.dateTo || today">
                <span aria-hidden="true">至</span>
                <input v-model="taskFilters.dateTo" type="date" aria-label="巡检日期结束" :min="taskFilters.dateFrom || undefined" :max="today">
              </span>
              <select v-model="taskFilters.status" aria-label="状态">
                <option value="">状态</option>
                <option value="未完成">未完成</option>
                <option value="已完成">已完成</option>
              </select>
              <select v-model="taskFilters.result" aria-label="结果">
                <option value="">结果</option>
                <option value="正常">正常</option>
                <option value="有隐患">有隐患</option>
              </select>
              <select v-model="taskFilters.overdue" aria-label="是否逾期">
                <option value="">是否逾期</option>
                <option value="是">是</option>
                <option value="否">否</option>
              </select>
            </div>
          </div>
          <div class="hd-table-wrap">
            <table v-if="isAllOverdueTasks" aria-label="全部项目逾期未完成巡检任务台账">
              <thead><tr><th v-for="title in allOverdueColumns" :key="title">{{ title }}</th></tr></thead>
              <tbody>
                <tr v-for="row in pagedAllOverdue" :key="row.id">
                  <td>{{ row.projectName }}</td>
                  <td><button type="button" class="hd-text-button" @click="taskId = row.id">{{ row.number }}</button></td>
                  <td>{{ row.source || '—' }}</td>
                  <td>{{ row.categories || '—' }}</td>
                  <td>{{ row.inspectionType || '值班检查' }}</td>
                  <td>{{ row.taskName || '—' }}</td>
                  <td>{{ row.executor || '—' }}</td>
                  <td>{{ row.executed || '—' }}</td>
                  <td>{{ row.status }}</td>
                  <td>{{ taskResultText(row) }}</td>
                  <td class="hd-overdue-cell" :class="{ 'is-overdue': isTaskOverdue(row) }">{{ isTaskOverdue(row) ? '是' : '否' }}</td>
                </tr>
                <tr v-if="!pagedAllOverdue.length">
                  <td colspan="11" class="hd-task-empty">当前条件下暂无逾期任务</td>
                </tr>
              </tbody>
            </table>
            <table v-else-if="isInspection && projectId" aria-label="项目巡检任务台账">
              <thead><tr><th v-for="title in inspectionTaskColumns" :key="title">{{ title }}</th></tr></thead>
              <tbody>
                <tr v-for="row in pagedTasks" :key="row.id">
                  <td><button type="button" class="hd-text-button" @click="taskId = row.id">{{ row.number }}</button></td>
                  <td>{{ row.source || '—' }}</td>
                  <td>{{ row.categories || '—' }}</td>
                  <td>{{ row.inspectionType || '值班检查' }}</td>
                  <td>{{ row.taskName || '—' }}</td>
                  <td>{{ row.executor || '—' }}</td>
                  <td>{{ row.status === '已完成' ? (row.executed || '—') : '—' }}</td>
                  <td>{{ row.status }}</td>
                  <td>{{ taskResultText(row) }}</td>
                  <td class="hd-overdue-cell" :class="{ 'is-overdue': isTaskOverdue(row) }">{{ isTaskOverdue(row) ? '是' : '—' }}</td>
                </tr>
                <tr v-if="!pagedTasks.length">
                  <td colspan="10" class="hd-task-empty">当前条件下暂无任务</td>
                </tr>
              </tbody>
            </table>
            <table v-else-if="isAllOverdueHazards" aria-label="全部项目逾期整改单台账">
              <thead><tr><th v-for="title in allOverdueHazardColumns" :key="title">{{ title }}</th></tr></thead>
              <tbody>
                <tr v-for="row in pagedAllOverdueHazards" :key="row.id">
                  <td>{{ row.projectName }}</td>
                  <td><button type="button" class="hd-text-button" @click="hazardId = row.id">{{ row.number }}</button></td>
                  <td>{{ row.category || '—' }}</td>
                  <td>{{ row.hazardCategory || '—' }}</td>
                  <td>{{ row.level || '—' }}</td>
                  <td>{{ row.node || '—' }}</td>
                  <td>{{ shortPerson(row.rectifier) || '—' }}</td>
                  <td>{{ shortPerson(row.reviewer) || '—' }}</td>
                  <td>{{ row.issued || '—' }}</td>
                  <td>{{ row.deadline || '—' }}</td>
                  <td class="hd-overdue-cell" :class="{ 'is-overdue': row.overdue }">{{ row.overdue ? '是' : '否' }}</td>
                  <td>{{ row.status }}</td>
                </tr>
                <tr v-if="!pagedAllOverdueHazards.length">
                  <td colspan="12" class="hd-task-empty">当前条件下暂无逾期整改单</td>
                </tr>
              </tbody>
            </table>
            <table v-else-if="isHazardLedger && projectId" aria-label="项目整改单台账">
              <thead><tr><th v-for="title in hazardLedgerColumns" :key="title">{{ title }}</th></tr></thead>
              <tbody>
                <tr v-for="row in pagedHazards" :key="row.id">
                  <td><button type="button" class="hd-text-button" @click="hazardId = row.id">{{ row.number }}</button></td>
                  <td>{{ row.category || '—' }}</td>
                  <td>{{ row.hazardCategory || '—' }}</td>
                  <td>{{ row.level || '—' }}</td>
                  <td>{{ row.node || '—' }}</td>
                  <td>{{ shortPerson(row.rectifier) || '—' }}</td>
                  <td>{{ shortPerson(row.reviewer) || '—' }}</td>
                  <td>{{ row.issued || '—' }}</td>
                  <td>{{ row.deadline || '—' }}</td>
                  <td class="hd-overdue-cell" :class="{ 'is-overdue': row.overdue }">{{ row.overdue ? '是' : '否' }}</td>
                  <td>{{ row.status }}</td>
                </tr>
                <tr v-if="!pagedHazards.length">
                  <td colspan="11" class="hd-task-empty">当前条件下暂无整改单</td>
                </tr>
              </tbody>
            </table>
            <table v-else-if="!projectId && groups.length">
              <thead><tr><th v-for="title in currentView.summaryColumns" :key="title">{{ title }}</th></tr></thead>
              <tbody><tr v-for="group in pagedGroups" :key="group.id">
                <td><button type="button" class="hd-text-button" @click="selectProject(group)">{{ group.name }}</button></td>
                <td v-for="(value, index) in group.values.slice(1)" :key="index">{{ value }}</td>
              </tr></tbody>
            </table>
            <table v-else-if="projectId && detailRows.length">
              <thead><tr><th v-for="title in currentView.detailColumns" :key="title">{{ title }}</th></tr></thead>
              <tbody>
                <template v-for="row in (isWork ? pagedWorkRows : detailRows)" :key="row.id">
                  <tr><td v-for="(value, index) in row.data" :key="index">
                    <button v-if="index === 0 && row.entries" type="button" class="hd-text-button"
                      :aria-expanded="expandedBatch === row.id" @click="expandedBatch = expandedBatch === row.id ? '' : row.id">{{ value }}</button>
                    <a v-else-if="row.parent && index === row.data.length - 1" class="hd-text-button"
                      :href="originalSamplingTaskHref(row.parent)" target="_blank" rel="noopener">{{ value }}</a>
                    <template v-else>{{ value || (value === 0 ? '0' : '—') }}</template>
                  </td></tr>
                  <tr v-if="row.entries && expandedBatch === row.id" class="hd-entries">
                    <td :colspan="currentView.detailColumns.length">
                      <ul>
                        <li v-for="entry in row.entries" :key="entry.id">
                          <strong>{{ entry.number }}</strong><span>{{ entry.description || '—' }}</span><b>{{ entry.outcome || '待办理' }}</b>
                        </li>
                      </ul>
                    </td>
                  </tr>
                </template>
              </tbody>
            </table>
            <div v-else class="hd-dialog-empty">当前条件下暂无记录</div>
          </div>
          <SafetyPager v-if="!projectId && !isAllOverdueTasks && !isAllOverdueHazards && groups.length" label="项目台账分页"
            :total="groups.length" :page="summaryPage" :page-size="summaryPageSize"
            @update:page="summaryPage = $event" @update:page-size="summaryPageSize = $event" />
          <SafetyPager v-if="isInspection && projectId && filteredProjectTasks.length" label="任务台账分页"
            :total="filteredProjectTasks.length" :page="taskPage" :page-size="taskPageSize"
            @update:page="taskPage = $event" @update:page-size="taskPageSize = $event" />
          <SafetyPager v-if="isAllOverdueTasks && filteredAllOverdue.length" label="逾期任务台账分页"
            :total="filteredAllOverdue.length" :page="taskPage" :page-size="taskPageSize"
            @update:page="taskPage = $event" @update:page-size="taskPageSize = $event" />
          <SafetyPager v-if="isHazardLedger && projectId && filteredProjectHazards.length" label="整改单台账分页"
            :total="filteredProjectHazards.length" :page="hazardPage" :page-size="hazardPageSize"
            @update:page="hazardPage = $event" @update:page-size="hazardPageSize = $event" />
          <SafetyPager v-if="isAllOverdueHazards && filteredAllOverdueHazards.length" label="逾期整改单台账分页"
            :total="filteredAllOverdueHazards.length" :page="hazardPage" :page-size="hazardPageSize"
            @update:page="hazardPage = $event" @update:page-size="hazardPageSize = $event" />
          <SafetyPager v-if="isWork && projectId && detailRows.length" :label="isMajor ? '危大作业台账分页' : '危险作业台账分页'"
            :total="detailRows.length" :page="workPage" :page-size="workPageSize"
            @update:page="workPage = $event" @update:page-size="workPageSize = $event" />
        </template>
      </template>
      <template v-else>
        <div v-if="!previewProject" class="hd-dialog-controls">
          <div class="hd-filters">
            <select v-model="period" aria-label="考核月份">
              <option v-for="item in periods" :key="item.id" :value="item.id">{{ item.label }}</option>
            </select>
            <select v-model="assessmentType" aria-label="考核类型">
              <option value="">全部考核类型</option><option value="pre">前期</option><option value="build">在建</option><option value="close">收尾</option>
            </select>
            <input v-model="keyword" type="search" aria-label="搜索考核项目" placeholder="搜索项目">
          </div>
          <span v-if="!data.demo" class="hd-example">两类实得分 ÷ 两类参与考核指标上限 × 100</span>
        </div>
        <div class="hd-dialog-caption hd-caption-drill">
          <button v-if="previewProject" type="button" class="hd-back-button" aria-label="返回所有项目考核排名"
            @click="backToAllProjects">
            <ArrowLeft aria-hidden="true" /><span>返回所有项目</span>
          </button>
          <strong>{{ previewProject?.name || '项目安全考核加权排名' }}</strong>
          <span v-if="previewProject">{{ previewProject.points }} 分 · {{ previewProject.type }}</span>
          <span v-else>{{ previewRows.length }} 个项目</span>
        </div>
        <div v-if="previewProject" class="hd-rank-detail-stats" aria-label="项目评分摘要">
          <div><span>安全加权评分</span><strong>{{ previewProject.points.toFixed(1) }} 分</strong></div>
          <div><span>指挥部排名</span><strong>第 {{ previewProject.rank }} 名</strong></div>
          <div><span>等级</span><strong>{{ previewProject.grade }}</strong></div>
          <div><span>加权扣分合计</span><strong>{{ (100 - previewProject.points).toFixed(1) }} 分</strong></div>
        </div>
        <div v-if="previewProject" class="hd-assessment-weights" aria-label="考核月份与模块权重">
          <select v-model="period" class="hd-period-select" aria-label="考核月份">
            <option v-for="item in periods" :key="item.id" :value="item.id">{{ item.label }}</option>
          </select>
          <div v-for="module in previewProject.modules" :key="module.id">
            <strong>{{ module.name }}</strong>
            <template v-if="module.maximum">{{ module.earned }}/{{ module.maximum }} 分 · 权重 {{ percent(module.maximum, previewProject.maximum) }}</template>
            <template v-else>本期不涉及</template>
          </div>
        </div>
        <div class="hd-table-wrap">
          <table v-if="previewProject">
            <thead><tr><th>考核模块</th><th>指标</th><th>指标值</th><th>上限</th><th>扣分</th><th>加权扣分</th><th>原始指标</th></tr></thead>
            <tbody><tr v-for="line in previewProject.lines.filter(line => isHazardSamplingIndicatorVisible(line.indicator_id))" :key="line.indicator_id">
              <td>{{ line.category_name }}</td><td>{{ line.indicator_name }}</td><td>{{ line.value_text || '不涉及' }}</td>
              <td>{{ line.cap }}</td><td>{{ line.involved ? line.deduct : '—' }}</td>
              <td>{{ line.involved ? assessmentPoints(line.deduct, previewProject.maximum).toFixed(1) : '—' }}</td>
              <td class="hd-raw-indicator">{{ line.raw_text || '—' }}</td>
            </tr></tbody>
          </table>
          <table v-else-if="pagedPreviewRows.length">
            <thead><tr><th>名次</th><th>项目</th><th>考核类型</th><th>安全管理得分／上限</th><th>巡检管理得分／上限</th><th>加权得分（满分100）</th><th>等级</th></tr></thead>
            <tbody><tr v-for="row in pagedPreviewRows" :key="row.id">
              <td>{{ row.rank }}</td><td><button type="button" class="hd-text-button" :data-project-row="row.id" @click="projectId = row.id">{{ row.name }}</button></td>
              <td>{{ row.type }}</td>
              <td v-for="module in row.modules" :key="module.id">{{ module.maximum ? module.earned + ' / ' + module.maximum : '不涉及' }}</td>
              <td>{{ row.points }} 分</td><td>{{ row.grade }}</td>
            </tr></tbody>
          </table>
          <div v-else class="hd-dialog-empty">当前条件下暂无考核样例</div>
        </div>
        <SafetyPager v-if="!previewProject && previewRows.length" label="考核排名分页"
          :total="previewRows.length" :page="assessmentPage" :page-size="assessmentPageSize"
          @update:page="assessmentPage = $event" @update:page-size="assessmentPageSize = $event" />
      </template>
      <footer class="hd-dialog-foot">
        <span v-if="isMajor">对应后台 · {{ panel.source }}</span>
        <span v-else-if="!data.demo">数据来源 · {{ panel.source }}</span>
        <button type="button" class="hd-button" @click="close">关闭</button>
      </footer>
    </div>
  </dialog>
</template>

