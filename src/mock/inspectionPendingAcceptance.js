/**
 * 巡检隐患整改「待验收」演示数据。
 *
 * 用途：验收巡检整改流程时，隐患清单 / 巡检任务 / 个人中心待办里能直接看到多条
 * 「待验收（监理工程师复核）」记录，并可切换监理身份点开办理、流转到待复查。
 *
 * 口径说明：
 * - 初始化时注入内存、不写 localStorage，刷新即按最新日期重建，不污染本机缓存；
 * - 不设置 workflowExample / legacyWorkflowExample / demoOnly 等演示脚手架标记，
 *   因此正常计入隐患台账与个人中心待办（见 useMobileRectification 的 isDemoScaffoldRecord）；
 * - 复查人固定为监理身份：安全类 → 黄工（专业监理工程师，登录账号 insp-007）；
 *   质量类 → 蒋工（监理单位质量复核人，登录账号 quality-reviewer）；
 * - 整改已完成并提交（rectificationDate / 整改照片 / 整改说明齐全），仅差监理复核。
 */
import { buildInspectionTaskNo } from '../config/inspectionManagement.js'
import { COC_PROJECT_OPTIONS } from '../config/projectOptions.js'
import { addMobileInspectionTask } from './mobileInspectionTasks.js'
import {
  getConfiguredPersonLabel,
  getProjectApproverLabel,
  getProjectInspectorLabel,
  getProjectRectifierLabel,
} from '../composables/useInspectionPersonConfig.js'

/** 演示项目：T2 项目（飞行区跑道延长工程），原型巡检主演示项目。 */
const DEMO_PROJECT_ID = 'p-000'
const SAFETY_REVIEWER = '黄工（专业监理工程师）'
const QUALITY_REVIEWER = '蒋工（监理单位质量复核人）'

const baseDate = new Date()
function day(offset) {
  const date = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + offset)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}
const dayCompact = offset => day(offset).replaceAll('-', '')

function projectLabel() {
  const project = COC_PROJECT_OPTIONS.find(item => item.id === DEMO_PROJECT_ID)
  return project?.label || 'T2项目'
}

/** 4 条待验收记录：安全 2 条 + 质量 2 条。 */
const CASES = [
  {
    key: 'safety-power',
    category: '安全',
    hazardCategory: '施工用电',
    hazardLevel: 'Ⅱ重点关注的一般隐患',
    hazard: '配电箱漏电保护器参数与临时用电专项方案不符，箱内未按规范设置二级保护',
    requirement: '按临电专项方案更换匹配参数的漏电保护器，完成二级保护接线并做漏电保护动作试验；整改后上传配电箱内部照片与测试记录。',
    hazardPhotos: ['待验收演示-配电箱隐患现场.jpg'],
    rectificationPhotos: ['待验收演示-配电箱整改完成.jpg'],
    rectificationNote: '已更换额定动作电流 30mA 的漏电保护器，补装二级保护并完成动作试验，试验记录随整改资料一并提交。',
    reviewer: SAFETY_REVIEWER,
    taskId: 'inspection-pending-acceptance-task-safety',
    taskNoOffset: 951,
    taskName: 'T2项目 11 月安全周检（临电与临边专项）',
    taskDateOffset: -9,
    issueOffset: -9,
    rectifyOffset: -2,
    seq: 71,
  },
  {
    key: 'safety-edge',
    category: '安全',
    hazardCategory: '临边洞口',
    hazardLevel: 'Ⅲ一般隐患',
    hazard: '指廊三层临边防护栏杆立杆间距超标，且未设置挡脚板',
    requirement: '按临边防护方案加密立杆、补设挡脚板与警示标识，验收前完成稳定性自查并提交现场照片。',
    hazardPhotos: ['待验收演示-临边防护隐患.jpg'],
    rectificationPhotos: ['待验收演示-临边防护整改完成.jpg'],
    rectificationNote: '已按方案将立杆间距加密至 1.5m 以内，补设 180mm 挡脚板并悬挂警示标识，现场自查合格。',
    reviewer: SAFETY_REVIEWER,
    taskId: 'inspection-pending-acceptance-task-safety',
    taskNoOffset: 951,
    taskName: 'T2项目 11 月安全周检（临电与临边专项）',
    taskDateOffset: -9,
    issueOffset: -9,
    rectifyOffset: -2,
    seq: 72,
  },
  {
    key: 'quality-strength',
    category: '质量',
    hazardCategory: '结构实体质量',
    hazardLevel: 'C',
    hazard: '主体结构三层部分框架柱混凝土回弹强度推定值低于设计强度等级',
    requirement: '暂停对应构件后续工序，委托第三方复测并出具检测报告；经设计确认处理方案后整改，整改完成提交复测与验收资料。',
    hazardPhotos: ['待验收演示-混凝土回弹检测.jpg'],
    rectificationPhotos: ['待验收演示-强度复测报告.jpg'],
    rectificationNote: '第三方回弹复测及钻芯取样结果满足设计要求，设计单位已确认无需加固，附检测报告与设计确认意见。',
    reviewer: QUALITY_REVIEWER,
    taskId: 'inspection-pending-acceptance-task-quality',
    taskNoOffset: 952,
    taskName: 'T2项目 11 月质量巡检（主体结构专项）',
    taskDateOffset: -8,
    issueOffset: -8,
    rectifyOffset: -2,
    seq: 73,
  },
  {
    key: 'quality-appearance',
    category: '质量',
    hazardCategory: '外观质量',
    hazardLevel: 'B',
    hazard: '楼板底模拆除后局部出现蜂窝麻面，未按修补方案处理并报验',
    requirement: '凿除松散混凝土至密实层，按批准的修补方案处理并养护，修补完成后报监理验收并附处理前后照片。',
    hazardPhotos: ['待验收演示-楼板蜂窝麻面.jpg'],
    rectificationPhotos: ['待验收演示-外观修补完成.jpg'],
    rectificationNote: '已按修补方案凿除松散层、清理界面并采用高强修补砂浆分层处理，养护 7 天后表面平整、无渗水。',
    reviewer: QUALITY_REVIEWER,
    taskId: 'inspection-pending-acceptance-task-quality',
    taskNoOffset: 952,
    taskName: 'T2项目 11 月质量巡检（主体结构专项）',
    taskDateOffset: -8,
    issueOffset: -8,
    rectifyOffset: -2,
    seq: 74,
  },
]

/** 每条演示单对应的巡检任务（安全、质量各一个，任务下含 2 条隐患）。 */
function ensureDemoTasks(label) {
  const groups = [...new Set(CASES.map(item => item.category))]
  return groups.map((category, index) => {
    const taskId = CASES.find(item => item.category === category).taskId
    const first = CASES.find(item => item.category === category)
    const existing = addMobileInspectionTask({
      id: taskId,
      taskNo: buildInspectionTaskNo(category, day(first.taskDateOffset), first.taskNoOffset),
      taskName: first.taskName,
      projectId: DEMO_PROJECT_ID,
      project: label,
      inspectionCategory: category,
      inspectionCategories: [category],
      inspectionType: '部门检查',
      source: '系统自建',
      status: '已完成',
      result: 'hazard',
      inspector: getProjectInspectorLabel(DEMO_PROJECT_ID, category),
      executor: getProjectInspectorLabel(DEMO_PROJECT_ID, category),
      submittedAt: `${day(first.taskDateOffset)} 17:20:00`,
      inspectionDate: day(first.taskDateOffset),
      createdAt: `${day(first.taskDateOffset)} 08:40:00`,
      hazardCount: CASES.filter(item => item.category === category).length,
      hasRectify: true,
      normalPhotos: [],
      hazardItems: CASES.filter(item => item.category === category).map(item => ({
        hazardCategory: item.hazardCategory,
        hazardLevel: item.hazardLevel,
        desc: item.hazard,
        photos: item.hazardPhotos,
        hasRectify: true,
        rectifyNo: `ZG${dayCompact(item.issueOffset)}${item.seq}`,
        rectifyId: `inspection-pending-acceptance-${DEMO_PROJECT_ID}-${item.key}`,
        rectifyPerson: getProjectRectifierLabel(DEMO_PROJECT_ID, category),
        reviewPerson: item.reviewer,
        rectifyDeadline: day(3),
      })),
    }, { persist: false })
    return existing
  }).filter(Boolean).map((task, index) => ({ task, category: groups[index] }))
}

/**
 * 生成 4 条「待验收」整改单。
 * 返回的记录不带演示脚手架标记，直接 unshift 进 mobileRectificationRecords 即计入台账。
 */
export function createPendingAcceptanceRectifications() {
  const label = projectLabel()
  const tasks = ensureDemoTasks(label)
  const taskByCategory = new Map(tasks.map(({ task, category }) => [category, task]))

  return CASES.map(item => {
    const task = taskByCategory.get(item.category)
    const rectifier = getProjectRectifierLabel(DEMO_PROJECT_ID, item.category)
    const inspector = getProjectInspectorLabel(DEMO_PROJECT_ID, item.category)
    const manager = getProjectApproverLabel(DEMO_PROJECT_ID, item.category)
    const issuedAt = `${day(item.issueOffset)} 09:15:00`
    const rectifyDate = day(item.rectifyOffset)
    return {
      id: `inspection-pending-acceptance-${DEMO_PROJECT_ID}-${item.key}`,
      rectifyNo: `ZG${dayCompact(item.issueOffset)}${item.seq}`,
      taskNo: task?.taskNo || '',
      inspectionTaskId: item.taskId,
      initiatorId: `u-proj-${DEMO_PROJECT_ID}`,
      projectId: DEMO_PROJECT_ID,
      project: label,
      inspectionCategory: item.category,
      inspectionCategories: [item.category],
      inspectionType: '部门检查',
      source: '任务推送',
      hazardCategory: item.hazardCategory,
      hazardLevel: item.hazardLevel,
      hazard: item.hazard,
      rectifyRequirement: item.requirement,
      hazardPhotos: [...item.hazardPhotos],
      inspector,
      applicant: inspector,
      rectifier,
      reviewer: item.reviewer,
      manager,
      contractorManager: getConfiguredPersonLabel(DEMO_PROJECT_ID, item.category, 'contractorManagerId'),
      director: getConfiguredPersonLabel(DEMO_PROJECT_ID, item.category, 'directorId'),
      projectDepartmentHead: getConfiguredPersonLabel(DEMO_PROJECT_ID, item.category, 'departmentHeadId'),
      issueCcPersons: getConfiguredPersonLabel(DEMO_PROJECT_ID, item.category, 'issueCcIds'),
      completionCcPersons: getConfiguredPersonLabel(DEMO_PROJECT_ID, item.category, 'completionCcIds'),
      registeredAt: `${day(item.issueOffset)} 08:50:00`,
      issuedAt,
      issueDate: day(item.issueOffset),
      applyDate: `${rectifyDate} 16:10:00`,
      deadline: day(3),
      overdue: false,
      status: '待验收',
      currentNode: '监理工程师复核',
      submitDate: rectifyDate,
      rectificationDate: rectifyDate,
      rectificationPhotos: [...item.rectificationPhotos],
      rectificationNote: item.rectificationNote,
      workflowHistory: [{
        stage: 'rectify',
        label: '施工单位整改',
        actor: rectifier,
        actorId: `u-proj-${DEMO_PROJECT_ID}`,
        date: `${rectifyDate} 16:10:00`,
        comment: item.rectificationNote,
        result: '通过',
        photos: [...item.rectificationPhotos],
      }],
    }
  })
}
