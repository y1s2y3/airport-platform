import { COC_PROJECT_OPTIONS } from '../../config/projectCatalog.js'
import { buildRanking, getAssessmentIndicators, listTypeCapRows } from '../../mock/assessmentScore.js'
import { HAZARD_LEVELS, INSPECTION_TYPES } from '../../config/inspectionManagement.js'
import { checkCategoryTree } from '../../composables/useInspectionPlan.js'
import { assessmentPeriods, getAssessmentPreview, hazardStates } from '../dashboardData.js'

export const DEMO_DATE = '2026-11-27'
export const DEMO_ASSESSMENT = assessmentPeriods()[0]

const scenarios = [
  { id: 'demo-t2', label: 'T2 项目', overdue: 8, done: 17, work: { 吊装作业: 3, 高处作业: 3, 临时用电作业: 2 }, major: 6, superMajor: 3 },
  { id: 'demo-t1', label: 'T1 项目', overdue: 6, done: 16, work: { 动火作业: 2, 高处作业: 3, 吊装作业: 1 }, major: 5, superMajor: 2 },
  { id: 'demo-east', label: '东航站区及停车场', overdue: 5, done: 12, work: { 动土作业: 3, 有限空间作业: 1, 临时用电作业: 1 }, major: 5, superMajor: 3 },
  { id: 'demo-service', label: '综合配套三期', overdue: 4, done: 11, work: { 高处作业: 2, 动火作业: 1, 有限空间作业: 1 }, major: 4, superMajor: 1 },
  { id: 'demo-apron', label: '东职站坪', overdue: 3, done: 10, work: { 动土作业: 2, 夜间作业: 1, 临时用电作业: 1 }, major: 3, superMajor: 1 },
  { id: 'demo-pump', label: '2号雨水泵站', overdue: 2, done: 7, work: { 有限空间作业: 2, 吊装作业: 1 }, major: 2, superMajor: 1 },
]

const safetyTaskNames = ['临时用电安全检查', '消防设施安全检查', '高处作业安全检查', '脚手架安全检查', '起重吊装安全检查']
const otherTaskNames = ['文明施工检查', '现场围挡检查', '临时设施检查']

const safetyHazards = [
  { name: '临边洞口', level: 0, description: '临边防护缺失，作业通道未封闭' },
  { name: '临边洞口', level: 1, description: '预留洞口盖板固定不牢' },
  { name: '临边洞口', level: 2, description: '楼层临边警示标识缺失' },
  { name: '施工用电', level: 1, description: '临时配电箱漏电保护测试记录缺失' },
  { name: '施工用电', level: 2, description: '箱体回路标识不完整' },
  { name: '施工用电', level: 2, description: '临时电缆未按要求架空' },
  { name: '起重吊装', level: 0, description: '吊装警戒区隔离不到位' },
  { name: '起重吊装', level: 1, description: '起重吊具检查记录不全' },
  { name: '脚手架与操作平台', level: 1, description: '操作平台一侧防护网未闭合' },
  { name: '动火作业', level: 2, description: '动火区域防火隔离标识不完整' },
  { name: '个人安全防护', level: 2, description: '登高作业前防护用品检查记录缺失' },
  { name: '施工消防', level: 1, description: '临时消防通道存在材料占用' },
]
const otherHazards = [
  { name: '现场通行', level: 1, description: '施工便道被临时堆料占用' },
  { name: '标识公示', level: 2, description: '施工分区公示牌未随现场调整更新' },
  { name: '应急联络', level: 1, description: '值守联络表中交接联系方式缺失' },
  { name: '物资管理', level: 2, description: '物资存放未按指定区域分隔' },
  { name: '资料归档', level: 2, description: '现场交底记录缺少归档编号' },
  { name: '协调事项', level: 2, description: '相邻作业面交接记录尚未签认' },
]
const workDetails = {
  动火作业: ['设备支架焊接', '清理可燃物，安排专人监护'],
  高处作业: ['外侧构件安装', '检查平台和防坠措施'],
  动土作业: ['沟槽开挖', '核查地下设施，设置临边围挡'],
  吊装作业: ['吊运钢构件', '核查吊具，设置警戒区和指挥人员'],
  有限空间作业: ['井室检查', '作业前检测、通风并设置监护'],
  夜间作业: ['夜间材料转运', '核查照明，设置交通引导'],
  临时用电作业: ['临时配电接线', '核验漏电保护，按要求停电作业'],
}
const workCategories = Object.keys(workDetails)
const additionalWorkProjects = COC_PROJECT_OPTIONS.slice(16, 30).map((project, index) => ({
  id: 'demo-work-' + project.id,
  label: project.label,
  work: {
    [workCategories[index % workCategories.length]]: 1 + index % 2,
    [workCategories[(index + 3) % workCategories.length]]: 1 + Math.floor(index / 2) % 2,
  },
}))

const majorCategories = [
  ['基坑工程', '基坑开挖与支护'],
  ['模板工程及支撑体系', '高支模安装'],
  ['起重吊装及起重机械安装拆卸工程', '钢构件吊装'],
  ['脚手架工程', '脚手架搭设'],
  ['拆除工程', '既有附属结构拆除'],
  ['暗挖工程', '地下区段暗挖'],
]

function day(dayOfMonth) {
  return '2026-11-' + String(dayOfMonth).padStart(2, '0')
}

function buildDemoAssessment(period) {
  const baseProjects = buildRanking(period)
  const enrolled = getAssessmentPreview(period, undefined, baseProjects)
  const includedNames = new Set(baseProjects.map(row => row.project_name))
  const extras = COC_PROJECT_OPTIONS.slice(16)
    .filter(project => !includedNames.has(project.label))
    .slice(0, Math.max(23 - enrolled.length, 0))
  const enabled = new Set(getAssessmentIndicators().map(item => item.id))
  const configured = listTypeCapRows('build')
    .flatMap(module => module.indicators.filter(item => enabled.has(item.id)).map(item => ({
      ...item, category: module.id, categoryName: module.name,
    })))
  const supplements = extras.map((project, index) => ({
    project_id: 'demo-rank-' + project.id,
    project_name: project.label,
    assessment_type: 'build',
    assessment_type_name: '在建',
    lines: configured.map((item, indicatorIndex) => {
      const rate = 0.13 + index * 0.023 + (indicatorIndex % 4) * 0.012
      const deduct = Math.min(item.cap, Math.round(item.cap * rate * 10) / 10)
      const ratio = Math.max(0, 100 - deduct * 4)
      const valueText = item.value_unit === '百分比'
        ? ratio.toFixed(1) + '%'
        : item.value_unit === '次/台·日'
          ? (deduct ? deduct * 2 : 0).toFixed(1) + ' 次/台·日'
          : item.value_unit === '天'
            ? Math.max(0, Math.round(28 - deduct * 1.3)) + ' 天'
            : (deduct ? Math.max(1, Math.round(deduct / 2)) : 0) + ' 条'
      return {
        indicator_id: item.id, indicator_name: item.name, category: item.category, category_name: item.categoryName,
        cap: item.cap, involved: true, deduct, value_text: valueText,
        raw_text: '示例指标，本期扣 ' + deduct.toFixed(1) + ' 分',
      }
    }),
  }))
  return getAssessmentPreview(period, undefined, [...baseProjects, ...supplements]).slice(0, 23)
}

export function createDemoDashboard() {
  const projects = new Map(scenarios.map(row => [row.id, { id: row.id, label: row.label, fullName: row.label }]))
  const tasks = []
  const hazards = []
  const rawWork = []
  const engineering = []
  const alerts = []

  for (const [projectIndex, project] of scenarios.entries()) {
    for (let index = 0; index < project.overdue + project.done + 2; index++) {
      const overdue = index < project.overdue
      const completed = index >= project.overdue && index < project.overdue + project.done
      const pending = !overdue && !completed
      const executed = completed ? day(17 + index % 10) : ''
      const selfCreated = completed && index % 5 === 0
      const id = `DEMO-XJ-${projectIndex + 1}-${index + 1}`
      const category = index % 4 === 0 ? '其他' : '安全'
      const taskNames = category === '安全' ? safetyTaskNames : otherTaskNames
      tasks.push({
        id, projectId: project.id, number: id, categories: category,
        inspectionType: INSPECTION_TYPES[(projectIndex + index) % INSPECTION_TYPES.length],
        taskName: taskNames[(projectIndex + index) % taskNames.length],
        companions: index % 6 === 2 ? ['周工'] : [],
        hazardCount: completed && index % 3 === 0 ? 1 + index % 2 : 0,
        itemCount: 6 + index % 5,
        source: selfCreated ? '系统自建' : '任务下发', executor: ['陈工', '赵工', '黄工', '林工'][index % 4],
        generated: selfCreated ? executed : day(2 + index % 14), generatedFrom: '任务生成时间',
        deadline: day(pending ? 29 + index % 2 : 17 + index % 10), dueThisMonth: !pending,
        status: completed ? '已完成' : '未完成', completed, overdue, executed,
      })
    }

    for (const [category, catalog] of [
      ['安全', safetyHazards], ['其他', otherHazards],
    ]) {
      const length = category === '安全' ? 12 - projectIndex : 5
      for (let index = 0; index < length; index++) {
        const item = catalog[(index + projectIndex) % catalog.length]
        const id = `DEMO-ZG-${projectIndex + 1}-${category}-${index + 1}`
        const status = hazardStates[(index + projectIndex) % hazardStates.length].label
        const deadline = day(index % 3 === 0 ? 24 : 30)
        hazards.push({
          id, projectId: project.id, number: id, description: item.description,
          category, hazardCategory: item.name, level: HAZARD_LEVELS[item.level], recordedLevel: HAZARD_LEVELS[item.level],
          status, node: { 待整改: '施工单位整改', 待验收: '监理单位复核', 待复查: '项目经理审批', 已关闭: '已关闭' }[status],
          registered: day(8 + index), issued: day(9 + index), deadline,
          closed: status === '已关闭' ? day(25) : '', newThisMonth: true, issuedThisMonth: true,
          overdue: deadline < DEMO_DATE && ['待整改', '待验收'].includes(status),
        })
      }
    }

    for (let index = 0; index < project.major; index++) {
      const [category, name] = majorCategories[(index + projectIndex) % majorCategories.length]
      const id = `DEMO-MAJOR-${projectIndex + 1}-${index + 1}`
      const overdue = index === 0 || (projectIndex === 0 && index === 1)
      const plannedStart = day(4 + index % 6)
      const plannedEnd = day(27 + index % 3)
      const actualStart = day(5 + index % 6)
      const actualEnd = overdue ? day(27) : ''
      const progress = Math.min(96, 18 + ((projectIndex * 7 + index * 13) % 70))
      const part = {
        id: id + '-part', name: `施工区段 ${index + 1}`, due: day(overdue ? 24 : 30), acceptance: overdue ? '待验收' : '已验收',
        overdue, plannedStart, plannedEnd, actualStart, actualEnd, progress,
      }
      const controlTotal = 5 + (index % 2)
      const controlImplemented = 2 + (index % 3)
      const controlTexts = [
        '专项施工方案已审批', '方案交底与安全技术交底已完成', '作业人员资格证齐全',
        '现场安全防护设施到位', '监测数据正常', '应急预案与物资已落实',
      ]
      const responsible = ['刘工', '赵工', '周工', '黄工'][(projectIndex + index) % 4]
      const subcontractor = ['中建八局', '中铁建工', '上海建工', '中交一公局'][(projectIndex + index) % 4]
      const processTabs = {
        scheme: [{
          schemeCode: 'ZX2026' + String(projectIndex * 10 + index + 1).padStart(4, '0'),
          schemeName: `${name}专项施工方案`, preparedBy: '张工（项目技术负责人）', preparedAt: day(3),
        }],
        schemeDisclosure: [{
          schemeName: `${name}专项施工方案`, receiver: '赵志强、李建国', discloser: '张工（项目技术负责人）',
          disclosureDate: day(5) + ' 09:00', disclosureRemark: '明确分层开挖顺序、支撑安装要求和应急处置措施。',
        }],
        safetyDisclosure: [{
          title: `${name}安全技术交底`, disclosureDate: day(5) + ' 14:00', siteManager: '李工（施工员）',
          disclosureLocation: '项目部安全教育室', receivingSubcontractor: subcontractor, workTeam: '现场作业班组',
          receiver: '赵志强、王强', disclosureContent: '作业前检查临边防护，按方案施工；发现支护变形或异常立即停工并报告。',
        }],
        workerRegistration: [{
          workerName: '赵志强', phone: '138****0137', employer: subcontractor, jobType: '挖掘机司机',
          workerType: '建筑工人', certificateNo: '粤A01202608001', certificateExpiry: '2027-08-20',
        }],
        conditionAcceptance: [{
          acceptanceResult: '合格', acceptanceDate: day(6) + ' 09:30',
          acceptanceDescription: '施工方案、人员、机械设备及现场安全防护条件均满足开工要求。',
        }],
        progress: [{
          recordDate: day(22), executionRate: progress,
          progressDescription: `按计划推进，执行率 ${progress}%，现场施工状态正常。`,
        }],
        patrol: [{
          inspectionTaskNo: 'AQXJ' + `${2026000 + projectIndex * 10 + index}`, executor: '陈工',
          hazardCount: overdue ? 1 : 0, inspectionDate: day(23),
        }],
        acceptance: [{
          acceptanceResult: overdue ? '待验收' : '合格', acceptanceDate: day(overdue ? 24 : 28),
          acceptanceDescription: overdue
            ? '施工部位超过计划完工时间，验收尚未完成。'
            : '危大工程实体质量、安全设施和现场施工状态验收合格。',
        }],
        controlPoints: controlTexts.slice(0, controlTotal).map((content, pointIndex) => ({
          content, date: day(20 + pointIndex),
        })),
      }
      engineering.push({
        id, projectId: project.id, name, category,
        superMajor: index < project.superMajor, status: '在施', parts: [part], overdue,
        plannedStart, plannedEnd, subcontractor, responsible,
        description: `${category}施工，共 ${1} 个施工部位`,
        progress, controlImplemented, controlTotal,
        controlPoints: controlTexts.slice(0, controlTotal).map((content, pointIndex) => ({
          id: id + '-cp-' + (pointIndex + 1), content, done: pointIndex < controlImplemented,
        })),
        processTabs,
        workState: '在施',
      })
      if (overdue) alerts.push({
        id: id + '-alert', projectId: project.id, name, part: part.name, kind: '工程验收',
        content: '施工部位超过计划完工时间仍未完成危大工程验收', time: DEMO_DATE + ' 08:00:00', status: '待处理',
      })
    }

  }

  for (const [projectIndex, project] of [...scenarios, ...additionalWorkProjects].entries()) {
    for (const [category, quantity] of Object.entries(project.work)) {
      const [content, measures] = workDetails[category]
      for (let index = 0; index < quantity; index++) {
        const hour = String(8 + index * 2).padStart(2, '0')
        const evening = category === '夜间作业'
        rawWork.push({
          id: `DEMO-WORK-${projectIndex + 1}-${category}-${index + 1}`,
          projectId: project.id, projectName: project.label, contractor: '示例施工单位',
          reportDate: DEMO_DATE, dangerWorkCategory: category, workArea: `${['A', 'B', 'C'][index]} 区`,
          startTime: DEMO_DATE + ' ' + (evening ? '21' : hour) + ':00',
          endTime: DEMO_DATE + ' ' + (evening ? 23 : 10 + index * 2) + ':00',
          workContent: content, dangerControlMeasures: measures,
        })
      }
    }
  }

  // 有隐患的已完成巡检任务关联本项目隐患，供大屏任务详情的「巡检结果」展示。
  const hazardRectifiers = ['林工（施工单位整改人）', '刘工（专职安全员）', '赵工（施工单位整改人）']
  const hazardReviewers = ['蒋工（监理单位复核人）', '吴工（监理单位复核人）']
  for (const task of tasks) {
    if (!task.completed || !task.hazardCount) continue
    const projectHazards = hazards.filter(hazard => hazard.projectId === task.projectId)
    if (!projectHazards.length) continue
    const taskIndex = Number(task.id.split('-').at(-1)) - 1
    const offset = taskIndex % projectHazards.length
    task.hazardItems = Array.from({ length: Math.min(task.hazardCount, projectHazards.length) }, (_, index) => {
      const hazard = projectHazards[(offset + index) % projectHazards.length]
      return {
        id: hazard.id, number: hazard.number, description: hazard.description,
        category: hazard.hazardCategory, level: hazard.level,
        status: hazard.status, deadline: hazard.deadline,
        requirement: '', photos: [], hasRectify: true,
        rectifier: hazardRectifiers[(taskIndex + index) % hazardRectifiers.length],
        reviewer: hazardReviewers[(taskIndex + index) % hazardReviewers.length],
        copyDispatch: '', copyComplete: '',
      }
    })
  }

  // 任务下发的巡检任务挂检查项（与后台同一套检查项库），供任务详情「检查项」展示。
  const checkPool = checkCategoryTree.filter(group => group.inspectionCategory === '安全')
  const qualityCheckPool = checkCategoryTree.filter(group => group.inspectionCategory === '质量')
  for (const [taskIndex, task] of tasks.entries()) {
    if (task.source !== '任务下发' || !checkPool.length) continue
    const inspectionCategory = task.categories || '安全'
    const pool = inspectionCategory === '质量' && qualityCheckPool.length ? qualityCheckPool : checkPool
    const groupCount = 2 + (taskIndex % 2)
    task.checkGroups = Array.from({ length: groupCount }, (_, index) => {
      const group = pool[(taskIndex + index) % pool.length]
      const items = group.items.slice(0, 3 + ((taskIndex + index) % 3))
      return {
        id: group.id + '-' + task.id, label: group.label, inspectionCategory: group.inspectionCategory,
        items: items.map(item => ({ id: item.id, label: item.label })),
      }
    })
    task.itemCount = task.checkGroups.reduce((total, group) => total + group.items.length, 0)
  }

  // 整改单台账/详情字段：整改人、复核人、巡检任务、整改与复查记录。
  for (const [index, hazard] of hazards.entries()) {
    hazard.inspector = ['陈工', '赵工', '黄工', '林工'][index % 4]
    hazard.rectifier = hazardRectifiers[index % hazardRectifiers.length]
    hazard.reviewer = hazardReviewers[index % hazardReviewers.length]
    hazard.copyDispatch = ''
    hazard.copyComplete = ''
    hazard.requirement = ''
    hazard.photos = []
    hazard.taskNo = tasks.find(task => task.projectId === hazard.projectId && task.source === '任务下发')?.number || ''
    const rectified = ['待验收', '待复查', '已关闭'].includes(hazard.status)
    hazard.rectifyRecord = rectified ? { date: day(22), note: '已按整改要求完成整改', photos: [] } : null
    hazard.reviewRecord = hazard.status === '已关闭'
      ? { date: hazard.closed || day(25), result: '通过', comment: '整改到位，复查通过' }
      : null
  }

  return {
    demo: true, projects, tasks, hazards, rawWork, engineering, alerts, coverage: [], results: [], batches: [],
    workProjectIds: new Map(rawWork.map(row => [row.id, row.projectId])),
    assessment: DEMO_ASSESSMENT ? buildDemoAssessment(DEMO_ASSESSMENT.id) : [],
  }
}
