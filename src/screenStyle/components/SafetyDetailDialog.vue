<script setup>
import { isHazardSamplingIndicatorVisible } from '../../config/hazardSamplingVisibility.js'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { DEMO_ASSESSMENT } from '../mock/dashboardDemo.js'
import { ArrowLeft, Close } from '@element-plus/icons-vue'
import {
  assessmentPeriods, assessmentPoints, displayTime, getAssessmentPreview, getGeneratedInspectionTasks, getHazardCategoryGroups,
  getMajorOverview, getNewHazards, getOpenMajorHazards, getSamplingRowsInRange, getWorkRows,
  groupProjects, hazardStates, percent,
} from '../dashboardData.js'

const props = defineProps({
  request: { type: Object, required: true },
  data: { type: Object, required: true },
  today: { type: String, required: true },
})
const emit = defineEmits(['close'])

const panels = {
  inspection: { title: '巡检执行', source: '巡检管理 · 巡检任务', tabs: {} },
  hazards: { title: '巡检隐患闭环', source: '巡检管理 · 隐患清单', tabs: { month: '本月下发', overdue: '当前逾期', new: '本月新增' } },
  majorHazards: { title: '重大隐患未闭环', source: '巡检管理 · 隐患清单', tabs: { open: 'Ⅰ级未闭环整改单' } },
  sampling: { title: '抽检与全面复查', source: '隐患清单汇总 · 隐患问题清单汇总 / 抽检任务 / 施工隐患复查', tabs: { coverage: '指挥部抽查', results: '监理抽检', review: '施工全面复查' } },
  hazardCategories: { title: '本月新增隐患分类', source: '巡检管理 · 隐患清单及隐患类别配置', tabs: {} },
  work: { title: '各项目当日危险作业', source: '施工作业申报 · 每日施工作业', tabs: { danger: '危险作业' } },
  major: { title: '危大工程管控', source: '危大工程管理 · 危大清单 / 危大工程日历', tabs: { overview: '项目总览', active: '在施危大', overdue: '超期未验收', alerts: '待处置异常' } },
  assessment: { title: '安全考核排名', source: '考核评分 · 安全管理、巡检管理 / 扣分明细', tabs: {} },
}

const panel = computed(() => panels[props.request.kind])
const isHazardCategory = computed(() => props.request.kind === 'hazardCategories')
const router = useRouter()
const dialog = ref(null)
const tab = ref(props.request.view || Object.keys(panel.value.tabs)[0])
const isMajorOverview = computed(() => props.request.kind === 'major' && tab.value === 'overview')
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
const inspectionScope = ref('month')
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
const majorOverview = computed(() => getMajorOverview(props.data))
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
  return Boolean(row.deadline && row.deadline < props.today && !row.completed)
}

function inspectionView() {
  const rows = getGeneratedInspectionTasks(props.data.tasks, inspectionScope.value, props.today)
  return view(rows,
    '项目名称|任务总数|下发任务数（N/M）|系统自建任务数|逾期任务数|任务完成率',
    '任务编号|巡检分类|任务来源|生成日期|日期依据|执行人|截止日期|执行状态',
    group => {
      const dispatched = group.rows.filter(row => row.source === '任务下发')
      const selfBuilt = group.rows.filter(row => row.source === '系统自建')
      const completedDispatched = dispatched.filter(row => row.completed).length
      const total = dispatched.length + selfBuilt.length
      return [group.name, total, completedDispatched + '/' + dispatched.length, selfBuilt.length,
        group.rows.filter(isTaskOverdue).length, percent(selfBuilt.length + completedDispatched, total)]
    },
    row => [row.number, row.categories, row.source, row.generated, row.generatedFrom, row.executor, row.deadline, row.status])
}

function hazardView() {
  const rows = props.data.hazards.filter(row => {
    if (tab.value === 'overdue') return row.overdue
    if (tab.value === 'new') return row.newThisMonth
    return row.issuedThisMonth
  })
  return view(rows, '项目|整改单数|待整改|待验收|待复查|已关闭|闭环率|其中逾期',
    '整改单号|隐患内容|类型／等级|登记日期|下发日期|整改截止日|状态／办理节点|关闭日期',
    group => {
      const counts = hazardStates.map(item => group.rows.filter(row => row.status === item.label).length)
      return [group.name, group.rows.length, ...counts, percent(counts.at(-1), group.rows.length),
        group.rows.filter(row => row.overdue).length]
    },
    row => [row.number, row.description, [row.category, row.level].filter(Boolean).join(' / '),
      row.registered, row.issued, row.deadline, [row.status, row.node].filter(Boolean).join(' / '), row.closed],
    hazardStates.map(item => item.label), row => [row.status])
}

function hazardCategoryView() {
  const rows = newHazards.value.filter(row => !hazardCategory.value || row.hazardCategory === hazardCategory.value)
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
  const rows = getWorkRows(props.data, props.today)
  return view(rows, '项目|当日条数|作业类别及数量', '类别|施工单位|作业区域|作业内容|作业时段|管控措施',
    group => {
      const counts = new Map()
      for (const row of group.rows) counts.set(row.category, (counts.get(row.category) || 0) + 1)
      return [group.name, group.rows.length, [...counts].map(([name, count]) => name + ' ' + count + ' 条').join(' · ')]
    },
    row => [row.category, row.contractor, row.area, row.content, row.time, row.measures],
    [...new Set(rows.map(row => row.category))], row => [row.category])
}

function majorView() {
  if (isMajorOverview.value) {
    return { rows: [], summaryColumns: columns('项目|在施危大|其中超危|待处置异常'), filters: [] }
  }
  if (tab.value === 'alerts') {
    return view(majorOverview.value.pendingAlerts, '项目|待处置异常',
      '工程|施工部位|异常类型|异常内容|产生时间|处置状态',
      group => [group.name, group.rows.length],
      row => [row.name, row.part, row.kind, row.content, row.time, row.status])
  }
  const rows = tab.value === 'overdue' ? majorOverview.value.overdue : majorOverview.value.active
  return view(rows, '项目|工程数|其中超危|其中超期未验收',
    '工程|类别|超危|施工状态|施工部位／计划完工／验收',
    group => [group.name, group.rows.length, group.rows.filter(row => row.superMajor).length,
      group.rows.filter(row => row.overdue).length],
    row => [row.name, row.category, row.superMajor ? '是' : '否', row.status,
      row.parts.filter(part => tab.value !== 'overdue' || part.overdue)
        .map(part => [part.name, part.due || '—', part.acceptance].join(' / ')).join('\n')],
    ['超危工程', '其余危大工程', ...new Set(rows.map(row => row.category).filter(Boolean))],
    row => [row.category, row.superMajor ? '超危工程' : '其余危大工程'])
}

const currentView = computed(() => {
  if (props.request.kind === 'inspection') return inspectionView()
  if (props.request.kind === 'hazards') return hazardView()
  if (props.request.kind === 'majorHazards') return openMajorHazardView()
  if (isHazardCategory.value) return hazardCategoryView()
  if (props.request.kind === 'sampling') return samplingView()
  if (props.request.kind === 'work') return workView()
  if (props.request.kind === 'major') return majorView()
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
  if (isMajorOverview.value) {
    return majorOverview.value.projects.filter(matchesProjectSearch).map(project => ({
      id: project.id, name: project.name, rows: [], values: [project.name, project.active, project.superMajor, project.pendingAlerts],
    }))
  }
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
const selectedName = computed(() => selected.value?.name || props.data.projects.get(projectId.value)?.label || '项目明细')
const detailRows = computed(() => (selected.value?.rows || []).map(row => ({
  id: row.id, data: currentView.value.describe(row), entries: row.entries, parent: tab.value === 'review' ? row.parent : '',
})))

// 巡检执行三层下钻：项目台账 → 单项目任务台账（分页）→ 任务详情。
const isInspection = computed(() => props.request.kind === 'inspection')
const taskId = ref('')
const taskPage = ref(1)
const taskPageSize = ref(10)
const projectTasks = computed(() => selected.value?.rows || [])
const selectedTask = computed(() => projectTasks.value.find(row => row.id === taskId.value))
const taskPages = computed(() => Math.max(1, Math.ceil(projectTasks.value.length / taskPageSize.value)))
const pagedTasks = computed(() => {
  const start = (taskPage.value - 1) * taskPageSize.value
  return projectTasks.value.slice(start, start + taskPageSize.value)
})
const taskPageNumbers = computed(() => {
  const start = Math.max(1, Math.min(taskPage.value - 2, taskPages.value - 4))
  const end = Math.min(taskPages.value, start + 4)
  return Array.from({ length: end - start + 1 }, (_, index) => start + index)
})
const inspectionTaskColumns = columns('任务单编号|巡检分类|检查类型|任务名称|登记人|巡检日期|状态|结果|是否逾期')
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
})
watch(taskPageSize, () => { taskPage.value = 1 })
watch(taskPages, (pages) => { if (taskPage.value > pages) taskPage.value = pages })

function selectProject(group) {
  projectId.value = group.id
  if (isMajorOverview.value) tab.value = group.values[1] || !group.values[3] ? 'active' : 'alerts'
}

function backToProjectLedger() {
  taskId.value = ''
  projectId.value = ''
}

// 考核排名下钻到单项目后，返回“所有项目”排名台账；把焦点还给刚才点开的项目，避免键盘焦点丢失。
function backToAllProjects() {
  const id = projectId.value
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
          <select v-if="isHazardCategory && hazardCategories.groups.length" v-model="hazardCategory" aria-label="隐患类别">
            <option value="">全部类别</option>
            <option v-for="item in hazardCategories.groups" :key="item.id" :value="item.id">{{ item.label }} · {{ item.total }} 张</option>
          </select>
          <select v-if="currentView.filters.length" v-model="filter" :aria-label="isHazardCategory ? '隐患等级' : '筛选明细'">
            <option value="">{{ isHazardCategory ? '全部等级' : '全部条件' }}</option>
            <option v-for="item in currentView.filters" :key="item">{{ item }}</option>
          </select>
          <input v-if="!projectId" v-model="keyword" type="search" aria-label="搜索项目" placeholder="搜索项目">
        </div>
      </div>
      <template v-if="currentView">
        <div class="hd-dialog-caption">
          <template v-if="isInspection">
            <button v-if="projectId" type="button" class="hd-back-button"
              :aria-label="taskId ? '返回任务台账' : '返回项目台账'"
              @click="taskId ? (taskId = '') : backToProjectLedger()">
              <ArrowLeft aria-hidden="true" /><span>{{ taskId ? '返回任务台账' : '返回项目台账' }}</span>
            </button>
            <template v-if="taskId">
              <strong>{{ selectedName }}</strong><span aria-hidden="true">/</span><strong>{{ selectedTask?.number }}</strong>
            </template>
            <template v-else-if="projectId">
              <strong>{{ selectedName }}</strong><span>{{ projectTasks.length }} 条</span>
            </template>
            <template v-else>
              <strong>{{ inspectionSummary }}</strong><span>{{ groups.length }} 个项目</span>
            </template>
          </template>
          <template v-else>
            <template v-if="projectId">
              <button type="button" class="hd-text-button" @click="projectId = ''">全部项目</button>
              <span aria-hidden="true">/</span><strong>{{ selectedName }}</strong>
              <span>{{ detailRows.length }} {{ isHazardCategory || request.kind === 'majorHazards' ? '张' : '条' }}</span>
            </template>
            <template v-else>
              <strong>{{ isHazardCategory ? '安全 · 其他' : panel.tabs[activeTab] }}</strong><span>{{ groups.length }} 个项目</span>
            </template>
          </template>
          <span v-if="isSampling && tab === 'coverage'">抽查结论截至今日</span>
          <span v-if="request.kind === 'work'">{{ today }}</span>
        </div>

        <template v-if="isInspection && taskId && selectedTask">
          <div class="hd-task-detail">
            <dl class="hd-task-fields">
              <div v-for="field in taskDetailFields" :key="field.label">
                <dt>{{ field.label }}</dt>
                <dd :class="field.tone ? 'is-' + field.tone : ''">{{ field.value || '—' }}</dd>
              </div>
            </dl>
          </div>
        </template>
        <template v-else>
          <div class="hd-table-wrap">
            <table v-if="isInspection && projectId" aria-label="项目巡检任务台账">
              <thead><tr><th v-for="title in inspectionTaskColumns" :key="title">{{ title }}</th></tr></thead>
              <tbody>
                <tr v-for="row in pagedTasks" :key="row.id">
                  <td><button type="button" class="hd-text-button" @click="taskId = row.id">{{ row.number }}</button></td>
                  <td>{{ row.categories || '—' }}</td>
                  <td>{{ row.inspectionType || '值班检查' }}</td>
                  <td>{{ row.taskName || '—' }}</td>
                  <td>{{ row.executor || '—' }}</td>
                  <td>{{ row.status === '已完成' ? (row.executed || '—') : '—' }}</td>
                  <td>{{ row.status }}</td>
                  <td>{{ taskResultText(row) }}</td>
                  <td class="hd-overdue-cell" :class="{ 'is-overdue': isTaskOverdue(row) }">{{ isTaskOverdue(row) ? '是' : '—' }}</td>
                </tr>
              </tbody>
            </table>
            <table v-else-if="!projectId && groups.length">
              <thead><tr><th v-for="title in currentView.summaryColumns" :key="title">{{ title }}</th></tr></thead>
              <tbody><tr v-for="group in groups" :key="group.id">
                <td><button type="button" class="hd-text-button" @click="selectProject(group)">{{ group.name }}</button></td>
                <td v-for="(value, index) in group.values.slice(1)" :key="index">{{ value }}</td>
              </tr></tbody>
            </table>
            <table v-else-if="projectId && detailRows.length">
              <thead><tr><th v-for="title in currentView.detailColumns" :key="title">{{ title }}</th></tr></thead>
              <tbody>
                <template v-for="row in detailRows" :key="row.id">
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
          <div v-if="isInspection && projectId" class="hd-pagination" role="group" aria-label="任务台账分页">
            <span>共 {{ projectTasks.length }} 条</span>
            <select v-model.number="taskPageSize" aria-label="每页条数">
              <option :value="10">10 条/页</option>
              <option :value="20">20 条/页</option>
              <option :value="50">50 条/页</option>
            </select>
            <button type="button" :disabled="taskPage <= 1" aria-label="上一页" @click="taskPage--">上一页</button>
            <button v-for="page in taskPageNumbers" :key="page" type="button" class="hd-page-number"
              :class="{ 'is-current': page === taskPage }" :aria-current="page === taskPage ? 'page' : undefined"
              :aria-label="'第 ' + page + ' 页'" @click="taskPage = page">{{ page }}</button>
            <button type="button" :disabled="taskPage >= taskPages" aria-label="下一页" @click="taskPage++">下一页</button>
          </div>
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
          <table v-else-if="previewRows.length">
            <thead><tr><th>名次</th><th>项目</th><th>考核类型</th><th>安全管理得分／上限</th><th>巡检管理得分／上限</th><th>加权得分（满分100）</th><th>等级</th></tr></thead>
            <tbody><tr v-for="row in previewRows" :key="row.id">
              <td>{{ row.rank }}</td><td><button type="button" class="hd-text-button" :data-project-row="row.id" @click="projectId = row.id">{{ row.name }}</button></td>
              <td>{{ row.type }}</td>
              <td v-for="module in row.modules" :key="module.id">{{ module.maximum ? module.earned + ' / ' + module.maximum : '不涉及' }}</td>
              <td>{{ row.points }} 分</td><td>{{ row.grade }}</td>
            </tr></tbody>
          </table>
          <div v-else class="hd-dialog-empty">当前条件下暂无考核样例</div>
        </div>
      </template>
      <footer class="hd-dialog-foot"><span v-if="!data.demo">数据来源 · {{ panel.source }}</span><button type="button" class="hd-button" @click="close">关闭</button></footer>
    </div>
  </dialog>
</template>
