import { SHOW_HAZARD_SAMPLING } from '../config/hazardSamplingVisibility.js'
/**
 * 个人中心 · 待办/已办/发起/抄送/通知 Mock（含共享响应式列表）
 */
import { dispatchHazardCurrentNode, dispatchHazardFlowRecords, ensureDispatchHazardProcessExamples, getDispatchHazard } from '../utils/dispatchHazardStorage.js'

import { reactive } from 'vue'
import { nowStr } from '../utils/datetime.js'
import { installDispatchTaskPersonalCenter } from './dispatchTaskPersonalCenter.js'
import { taskProcessVisible } from '../coc/utils/dispatchTaskWorkflow.js'
import { dispatchTaskOperator } from '../coc/utils/dispatchTaskIdentity.js'
import {
  getWarningDetail,
  getProjectLabel,
  disposalTypeLabels,
  batchDisposeWarnings,
  markNotifyWarningRead,
} from './laborWarningList.js'
import {
  SUBCONTRACTOR_APPROVAL_NODES,
  approveSubcontractorApplication,
  findSubcontractorApplication,
  subcontractorList,
  isSubcontractorInApproval,
} from './subcontractorManagement.js'
import { aiAlerts, disposeAiAlert } from './aiApp.js'
import {
  WC_DEMO_MACHINE_ALERT_ID,
  getMachineAlertById,
  disposeMachineAlert,
  machineAlerts,
} from './machineAlert.js'
import {
  WC_DEMO_MAJOR_ALERT_ID,
  ensureWcDemoMajorAlert,
  getMajorAlertById,
  handleAlertRecord,
  getAlertRecords,
} from './majorHazard.js'
import { getAlertPushRules } from './alertRuleConfig.js'
import { findProjectById } from './projectBasicInfo.js'
import { projectTree } from './laborRealName.js'

import {
  notifyBizAlertDisposed,
  registerWarningCenterBizDisposedHook,
  runWithoutBizToWarningCenterSync,
} from './warningCenterBizHook.js'
import { INSPECTION_DEMO_TODAY } from './inspectionDemoData.js'
import { isInspectionRectificationOverdue } from '../utils/inspectionLedgerDates.js'
import { listInspectionHazards } from './inspectionHazardQuery.js'
import { mobileInspectionTasks, registerInspectionTaskListener, inspectionSeedTaskIds } from './mobileInspectionTasks.js'
import { submitRectification, registerInspectionWorkflowListener, mobileRectificationRecords, ensureInspectionWorkflowExamples, ensureInspectionVoidDemo, getMobileRectification } from '../composables/useMobileRectification.js'
import { workflowSteps, currentWorkflowStep, rectificationProcessName, workflowApprovalRecords, rectificationCopyEvents, inspectionVoidRequests, isVoidWorkflowLog } from '../utils/inspectionRectificationWorkflow.js'
import { isInspectionCopyExample } from './inspectionWorkflowExamples.js'
import { canExecuteInspectionStep, isInspectionCopyRecipient, isInspectionRecordInitiator, isInspectionVoidApprover, signedInInspectionUser } from '../utils/inspectionWorkflowIdentity'
import { listSamplingTaskNotices, SAMPLING_NOTICE_MODULE, updateSamplingNoticeStatus } from './hazardSamplingNotices.js'
import { webLoginAccount } from './webSession.js'
import {
  applyMajorHazardWarningDispose,
  createMajorHazardIdentificationTodo as createMajorHazardIdentificationTodoCore,
  handleMajorHazardIdentificationTodo as handleMajorHazardIdentificationTodoCore,
  seedMajorHazardIdentificationPersonalCenter,
  syncMajorHazardWarningCenter as syncMajorHazardWarningCenterCore,
} from './majorHazardPersonalCenter.js'

export const PROCESS_STATUS_OPTIONS = ['待提交', '审批中', '已通过', '已驳回', '已撤回', '已作废']
export const PROCESS_CATEGORY_OPTIONS = [
  '质量验评',
  '品牌报审',
  '样板管理',
  '材料设备进场',
  '实模一致验收',
  '工程作业申报',
  '巡检管理',
  '危大工程管理',
  '人员实名',
  '车辆管理',
  '分包报审',
  'COC调度',
]
export const READ_STATUS_OPTIONS = ['未读', '已读']
export const WARNING_CENTER_TYPE_OPTIONS = ['处置任务', '通知']
export const WARNING_CENTER_STATUS_OPTIONS = ['待处理', '已关闭', '未读', '已读']
export const WARNING_CENTER_MODULE_OPTIONS = ['人员实名', 'AI应用', '机械设备监管', '危大工程监测', '危大工程管理']
export const NOTICE_MODULE_OPTIONS = [
  '待办通知',
  '环境监测',
  '质量验评',
  '品牌报审',
  '巡检管理',
  ...(SHOW_HAZARD_SAMPLING ? [SAMPLING_NOTICE_MODULE] : []),
  '人员实名',
  '风险管理',
  '危大工程监测',
  '机械设备监管',
  '系统通知',
]
export const INSPECTION_BIZ_TYPE_OPTIONS = ['巡检', '整改', '施工验收', '复查', '总监验收', '审批']

/** 处罚单待办业务状态 */
export const PENALTY_TODO_STATUS = {
  PROCESSING: '处理中',
  PENDING_ACCEPTANCE: '待验收',
  APPEALING: '申诉中',
}

/** 调度隐患待办业务类型 */
export const DISPATCH_HAZARD_TODO_BIZ = {
  RECTIFY: '隐患整改',
  ACCEPT: '隐患验收',
}

/** 个人中心流程名称：业务标识过长截断 */
export function clipProcessBizLabel(text, max = 24) {
  const s = String(text || '')
    .trim()
    .replace(/\s+/g, ' ')
  if (!s) return '—'
  return s.length > max ? `${s.slice(0, max)}…` : s
}

export function buildQmInspectProcessName(typeLabel, taskName) {
  return `质量验评·${typeLabel}-${clipProcessBizLabel(taskName, 30)}`
}

export function buildAsbuiltProcessName(title) {
  return `实模一致验收·${clipProcessBizLabel(title, 30)}`
}

export function buildInspectionTaskProcessName(taskName) {
  return `巡检任务·${clipProcessBizLabel(taskName, 30)}`
}

/**
 * 巡检隐患整改待办的流程名称。
 * 需求：流程名称里不再拼接状态（待整改/待验收/待复查），状态由待办/已办分组与详情体现。
 * 保留第二参数以兼容既有调用方。
 */
export function buildHazardRectifyProcessName(hazardDesc) {
  return `隐患整改·${clipProcessBizLabel(hazardDesc)}`
}

export function buildSampleProcessName(bizLabel, title) {
  return `${bizLabel}·${clipProcessBizLabel(title, 30)}`
}

export function buildDispatchHazardProcessName(description, status) {
  const node = dispatchHazardCurrentNode(status)
  return `调度隐患·${clipProcessBizLabel(description)}-${node}`
}

export function buildBrandProcessName(materialName) {
  return `品牌报审·${clipProcessBizLabel(materialName, 30)}`
}

export function buildSubcontractorProcessName(unitName) {
  return `分包单位报审·${clipProcessBizLabel(unitName, 30)}`
}

export function buildMatEntryProcessName(itemName) {
  return `材料设备进场·${clipProcessBizLabel(itemName, 30)}`
}

export function buildPenaltyProcessName(content) {
  return `处罚单·${clipProcessBizLabel(content, 30)}`
}

export function resolveDispatchHazardProcessRecord(todo) {
  if (todo?.type !== 'dispatch_hazard') return null
  if (todo.handleTime && todo.hazard?.statusLogs?.length) return todo.hazard
  return getDispatchHazard(todo.hazardId) || todo.hazard || null
}

export function buildDispatchHazardApprovalFlow(todo) {
  return dispatchHazardFlowRecords(resolveDispatchHazardProcessRecord(todo)).map(row => ({
    title: row.label, time: row.date, user: row.actor, remark: row.comment,
    status: row.current ? 'current' : row.rejected ? 'reject' : 'done',
  }))
}

/** 按业务状态生成审批过程 */
export function buildPenaltyApprovalFlow(todo) {
  const p = todo?.penalty || {}
  const applyTime = todo?.applyTime || '—'
  const issueTime = p.issueTime || applyTime
  if (todo?.bizStatus === PENALTY_TODO_STATUS.PROCESSING) {
    return [
      { title: '指挥部开具处罚单', time: applyTime, user: todo.applicant || '指挥部', remark: '已创建处罚单', status: 'done' },
      { title: '下发至责任单位/指派人', time: issueTime, user: 'COC调度室', remark: `指派人：${p.assignee || '—'}`, status: 'done' },
      { title: '接收人处理（上报结果 / 申诉）', time: '', user: p.assignee || '指派人', remark: '待处理', status: 'current' },
      { title: '验收 / 申诉复核', time: '', user: '验收人', remark: '待流转', status: 'pending' },
      { title: '办结关闭', time: '', user: '—', remark: '', status: 'pending' },
    ]
  }
  if (todo?.bizStatus === PENALTY_TODO_STATUS.PENDING_ACCEPTANCE) {
    return [
      { title: '指挥部开具处罚单', time: applyTime, user: todo.applicant || '指挥部', remark: '已创建处罚单', status: 'done' },
      { title: '下发至责任单位/指派人', time: issueTime, user: 'COC调度室', remark: `指派人：${p.assignee || '—'}`, status: 'done' },
      {
        title: '接收人上报结果',
        time: p.reportTime || applyTime,
        user: p.assignee || '指派人',
        remark: p.reportResult || '已提交上报',
        status: 'done',
      },
      { title: '验收人验收', time: '', user: p.acceptor || '验收人', remark: '待验收', status: 'current' },
      { title: '办结关闭', time: '', user: '—', remark: '', status: 'pending' },
    ]
  }
  if (todo?.bizStatus === PENALTY_TODO_STATUS.APPEALING) {
    return [
      { title: '指挥部开具处罚单', time: applyTime, user: todo.applicant || '指挥部', remark: '已创建处罚单', status: 'done' },
      { title: '下发至责任单位/指派人', time: issueTime, user: 'COC调度室', remark: `指派人：${p.assignee || '—'}`, status: 'done' },
      {
        title: '接收人提交申诉',
        time: p.appealTime || applyTime,
        user: p.assignee || '指派人',
        remark: p.appealReason || '已提交申诉',
        status: 'done',
      },
      { title: '指挥部复核申诉', time: '', user: '指挥部', remark: '待处理', status: 'current' },
      { title: '办结关闭', time: '', user: '—', remark: '', status: 'pending' },
    ]
  }
  return [
    { title: '提交申请', time: applyTime, user: todo?.applicant || '—', remark: '', status: 'done' },
    { title: '待审批', time: '', user: '—', remark: '当前节点', status: 'current' },
  ]
}

function seedTodos() {
  return [
    {
      id: 'todo-brand-1',
      type: 'brand',
      sourceLabel: '品牌报审',
      category: '品牌报审',
      bizType: '监理审',
      brandApplicationId: 'PP-2026-002',
      brandNode: 'supervisor',
      assigneeUserId: 'u-jl-01',
      processName: '品牌报审·防水卷材',
      applicant: '张工',
      dept: '总包项目部',
      applyTime: '2026-07-20 11:00:00',
      detail: {
        project: 'T2航站区配套',
        applicationId: 'PP-2026-002',
        materialName: '防水卷材',
        materialType: '材料',
        specs: 'SBS-3mm',
        brands: '东方雨虹 / 科顺 / 雨中情',
        currentNode: '待监理审',
        usePart: '屋面',
      },
      approvalFlow: [
        {
          title: '施工提交',
          time: '2026-07-20 11:00:00',
          user: '张工',
          remark: '直接提交，进入审批中',
          status: 'done',
        },
        {
          title: '待监理审',
          time: '',
          user: '当前用户',
          remark: '待办理',
          status: 'current',
        },
        {
          title: '待项目经理审',
          time: '',
          user: '项目经理',
          remark: '待流转',
          status: 'pending',
        },
      ],
    },
    {
      id: 'todo-brand-2',
      type: 'brand',
      sourceLabel: '品牌报审',
      category: '品牌报审',
      bizType: '终审',
      brandApplicationId: 'PP-2026-003',
      brandNode: 'pm',
      assigneeUserId: 'u-pm-01',
      processName: '品牌报审·钢筋',
      applicant: '张工',
      dept: '总包项目部',
      applyTime: '2026-07-18 14:30:00',
      detail: {
        project: 'T2航站区配套',
        applicationId: 'PP-2026-003',
        materialName: '钢筋',
        materialType: '材料',
        specs: 'Φ12、Φ16',
        brands: '沙钢 / 河钢 / 宝钢',
        currentNode: '待项目经理审',
        usePart: '梁板',
      },
      brandCandidates: [
        { candidate_id: 'C-021', brand_name: '沙钢', manufacturer: '江苏沙钢集团有限公司' },
        { candidate_id: 'C-022', brand_name: '河钢', manufacturer: '河钢集团有限公司' },
        { candidate_id: 'C-023', brand_name: '宝钢', manufacturer: '中国宝武钢铁集团有限公司' },
      ],
      approvalFlow: [
        {
          title: '施工提交',
          time: '2026-07-18 14:30:00',
          user: '张工',
          remark: '提交钢筋品牌报审',
          status: 'done',
        },
        {
          title: '待监理审',
          time: '2026-07-19 09:00:00',
          user: '王监理',
          remark: '同意报审',
          status: 'done',
        },
        {
          title: '待项目经理审',
          time: '',
          user: '当前用户',
          remark: '待办理',
          status: 'current',
        },
      ],
    },
    {
      id: 'todo-sample-1',
      type: 'sample',
      sourceLabel: '样板管理',
      category: '样板管理',
      bizType: '材料设备定样',
      sampleBizType: 'material',
      sampleApplicationId: 'MS-002',
      sampleNode: 'supervisor',
      processName: '材料设备定样·室内地砖 800×800',
      applicant: '施工-李工',
      dept: '总包项目部',
      applyTime: '2026-07-25 11:05:00',
      detail: {
        project: 'T2航站区配套',
        applicationId: 'MS-002',
        bizType: '材料设备定样',
        title: '室内地砖 800×800',
        usePart: '商业区公区',
        unitName: '商业区',
        sampleDate: '2026-07-24',
        spec: '通体瓷砖 800×800；吸水率≤0.5%；耐磨等级 4 级；表面平整度≤0.5mm。',
        brandName: '海螺',
        manufacturer: '安徽海螺水泥股份有限公司',
        brandLedgerId: 'BL-007',
        ledgerMaterialName: '砂浆',
        brandLedgerLabel: '海螺 · 安徽海螺水泥股份有限公司 · 砂浆',
        materialType: '材料',
        currentNode: '待监理审',
        briefing: '通体瓷砖 800×800；吸水率≤0.5%；耐磨等级 4 级；表面平整度≤0.5mm。',
        indicatorDesc: '通体瓷砖 800×800；吸水率≤0.5%；耐磨等级 4 级；表面平整度≤0.5mm。',
        supplier: '安徽海螺水泥股份有限公司',
        effectImages: [{ name: '地砖样板.jpg', url: '#' }],
        approvalFiles: [{ name: '材料设备送样定板报审签字.pdf', url: '#' }],
        certificateFiles: [{ name: '地砖出厂质量证明.pdf', url: '#' }],
        remark: '',
      },
      approvalFlow: [
        {
          title: '施工提交',
          time: '2026-07-25 11:05:00',
          user: '施工-李工',
          remark: '直接提交',
          status: 'done',
        },
        {
          title: '监理审批',
          time: '',
          user: '当前用户',
          remark: '待审批',
          status: 'current',
        },
        {
          title: '项目经理终审',
          time: '',
          user: '项目经理',
          remark: '待流转',
          status: 'pending',
        },
      ],
    },
    {
      id: 'todo-sample-2',
      type: 'sample',
      sourceLabel: '样板管理',
      category: '样板管理',
      bizType: '工序样板',
      sampleBizType: 'process',
      sampleApplicationId: 'PS-002',
      sampleNode: 'supervisor',
      processName: '工序样板·防水卷材铺贴样板',
      applicant: '施工-李工',
      dept: '总包项目部',
      applyTime: '2026-07-26 09:40:00',
      detail: {
        project: 'T2航站区配套',
        applicationId: 'PS-002',
        bizType: '工序样板',
        title: '防水卷材铺贴样板',
        usePart: '屋面防水层',
        currentNode: '待监理审',
        briefing: '搭接宽度、热熔顺序、节点加强。',
        remark: '',
      },
      approvalFlow: [
        {
          title: '施工提交',
          time: '2026-07-26 09:40:00',
          user: '施工-李工',
          remark: '直接提交',
          status: 'done',
        },
        {
          title: '监理审批（终审）',
          time: '',
          user: '当前用户',
          remark: '待审批',
          status: 'current',
        },
      ],
    },
    {
      id: 'todo-sample-3',
      type: 'sample',
      sourceLabel: '样板管理',
      category: '样板管理',
      bizType: '材料设备定样',
      sampleBizType: 'material',
      sampleApplicationId: 'MS-003',
      sampleNode: 'pm',
      processName: '材料设备定样·铝单板幕墙',
      applicant: '施工-赵工',
      dept: '总包项目部',
      applyTime: '2026-07-20 14:10:00',
      detail: {
        project: '空侧捷运线',
        applicationId: 'MS-003',
        bizType: '材料设备定样',
        title: '铝单板幕墙',
        usePart: '连廊立面',
        unitName: '连廊',
        sampleDate: '2026-07-18',
        spec: '氟碳喷涂铝单板 2.5mm；色号 RAL9006；板面平整度≤2mm。',
        brandName: '兴发',
        manufacturer: '广东兴发铝业有限公司',
        brandLedgerId: 'BL-EQ-P001',
        ledgerMaterialName: '铝单板',
        brandLedgerLabel: '兴发 · 广东兴发铝业有限公司 · 铝单板',
        materialType: '设备',
        currentNode: '待项目经理审',
        briefing: '氟碳喷涂铝单板 2.5mm；色号 RAL9006；板面平整度≤2mm。',
        indicatorDesc: '氟碳喷涂铝单板 2.5mm；色号 RAL9006；板面平整度≤2mm。',
        supplier: '广东兴发铝业有限公司',
        effectImages: [{ name: '铝单板-1.jpg', url: '#' }],
        approvalFiles: [{ name: '材料设备送样定板报审签字.pdf', url: '#' }],
        certificateFiles: [{ name: '铝单板出厂质量证明.pdf', url: '#' }],
        remark: '',
      },
      approvalFlow: [
        {
          title: '施工提交',
          time: '2026-07-20 14:10:00',
          user: '施工-赵工',
          remark: '直接提交',
          status: 'done',
        },
        {
          title: '监理审批',
          time: '2026-07-21 11:00:00',
          user: '监理用户',
          remark: '同意',
          status: 'done',
        },
        {
          title: '项目经理终审',
          time: '',
          user: '当前用户',
          remark: '待审批',
          status: 'current',
        },
      ],
    },
    {
      id: 'todo-sample-4',
      type: 'sample',
      sourceLabel: '样板管理',
      category: '样板管理',
      bizType: '材料设备定样',
      sampleBizType: 'material',
      sampleApplicationId: 'MS-005',
      sampleNode: 'supervisor',
      processName: '材料设备定样·防水卷材',
      applicant: '施工-李工',
      dept: '总包项目部',
      applyTime: '2026-07-22 10:30:00',
      detail: {
        project: 'T2航站区配套',
        applicationId: 'MS-005',
        bizType: '材料设备定样',
        title: '防水卷材',
        usePart: '屋面防水层',
        unitName: '屋面工程',
        sampleDate: '2026-07-22',
        spec: 'SBS 改性沥青防水卷材 3mm；低温柔性 -25℃；拉力≥800N/50mm；不透水性 0.3MPa×30min 不透水；已按驳回意见补全指标说明。',
        brandName: '东方雨虹',
        manufacturer: '北京东方雨虹防水技术股份有限公司',
        brandLedgerId: 'BL-008',
        ledgerMaterialName: '防水卷材',
        brandLedgerLabel: '东方雨虹 · 北京东方雨虹防水技术股份有限公司 · 防水卷材',
        materialType: '材料',
        currentNode: '待监理审',
        briefing:
          'SBS 改性沥青防水卷材 3mm；低温柔性 -25℃；拉力≥800N/50mm；不透水性 0.3MPa×30min 不透水；已按驳回意见补全指标说明。',
        indicatorDesc:
          'SBS 改性沥青防水卷材 3mm；低温柔性 -25℃；拉力≥800N/50mm；不透水性 0.3MPa×30min 不透水；已按驳回意见补全指标说明。',
        supplier: '北京东方雨虹防水技术股份有限公司',
        effectImages: [{ name: '防水卷材样板-补正.jpg', url: '#' }],
        approvalFiles: [{ name: '材料设备送样定板报审签字.pdf', url: '#' }],
        certificateFiles: [{ name: '防水卷材出厂质量证明.pdf', url: '#' }],
        remark: '演示：从已驳回单 MS-004 重新报审',
        copyFromApplicationId: 'MS-004',
      },
      approvalFlow: [
        {
          title: '施工提交',
          time: '2026-07-22 10:30:00',
          user: '施工-李工',
          remark: '从 MS-004 重新申报',
          status: 'done',
        },
        {
          title: '监理审批',
          time: '',
          user: '当前用户',
          remark: '待审批',
          status: 'current',
        },
        {
          title: '项目经理终审',
          time: '',
          user: '项目经理',
          remark: '待流转',
          status: 'pending',
        },
      ],
    },
    {
      id: 'todo-asbuilt-1',
      type: 'asbuilt',
      sourceLabel: '实模一致验收',
      category: '实模一致验收',
      bizType: '监理审批',
      asbuiltAcceptanceId: 'AB-002',
      asbuiltNode: 'supervisor',
      processName: '实模一致验收·防水分项实模一致验收',
      applicant: '施工-李工',
      dept: '总包项目部',
      applyTime: '2026-08-09 14:20:00',
      detail: {
        project: 'T2航站区配套',
        acceptanceId: 'AB-002',
        bizNo: 'AB-202608-002',
        title: '防水分项实模一致验收',
        remark: '地下室防水节点已完成实模对比',
        nodePaths: '飞行区下穿通道单位工程 / 结构主体分部 / 防水分项；飞行区下穿通道单位工程 / 结构主体分部 / 防水分项 / 隧道顶板防水',
        reportNames: '实模一致性报告-防水分项.pdf',
        currentNode: '待监理审',
      },
      approvalFlow: [
        {
          title: '施工提交',
          time: '2026-08-09 14:20:00',
          user: '施工-李工',
          remark: '已提交',
          status: 'done',
        },
        {
          title: '监理审批',
          time: '',
          user: '',
          remark: '待办理',
          status: 'current',
        },
        {
          title: '指挥部项目经理终审',
          time: '',
          user: '',
          remark: '待流转',
          status: 'pending',
        },
      ],
    },
    {
      id: 'todo-penalty-1',
      type: 'penalty',
      sourceLabel: '处罚单',
      category: 'COC调度',
      bizType: '处罚处理',
      bizStatus: PENALTY_TODO_STATUS.PROCESSING,
      penaltyId: 'CF-20260612-001',
      processName: '处罚单·塔吊警戒标识不足',
      applicant: 'COC调度室',
      dept: '指挥部调度中心',
      applyTime: '2026-06-12 10:15:00',
      penalty: {
        id: 'CF-20260612-001',
        project: '捷运线延长段',
        unit: '中建三局（捷运线施工总承包）',
        workType: '安全',
        penaltyReason: '安全',
        penaltyContent:
          '3号塔吊作业区警戒标识不足，存在人员误入风险。限期 24 小时内整改，逾期将按合同条款追加处罚并通报。',
        assignee: '李巡检（巡检工程师）',
        deadline: '2026-06-13',
        issueTime: '2026-06-12 10:15',
        source: '调度指挥会议',
        attachments: [],
      },
    },
    {
      id: 'todo-penalty-2',
      type: 'penalty',
      sourceLabel: '处罚单',
      category: 'COC调度',
      bizType: '处罚处理',
      bizStatus: PENALTY_TODO_STATUS.PROCESSING,
      penaltyId: 'CF-PENDING-001',
      processName: '处罚单·临边防护缺失限期整改',
      applicant: '监理部',
      dept: '工程监理部',
      applyTime: '2026-06-14 09:20:00',
      penalty: {
        id: 'CF-PENDING-001',
        project: '捷运线延长段',
        unit: '中建三局（捷运线施工总承包）',
        workType: '安全',
        penaltyReason: '安全',
        penaltyContent: '基坑周边临边防护缺失（较大隐患），要求今日内完成加固并提交闭环材料。',
        assignee: '王强（项目经理）',
        deadline: '2026-06-18',
        issueTime: '2026-06-14 09:20',
        source: '监理隐患清单',
        attachments: [],
      },
    },
    {
      id: 'todo-penalty-3',
      type: 'penalty',
      sourceLabel: '处罚单',
      category: 'COC调度',
      bizType: '处罚验收',
      bizStatus: PENALTY_TODO_STATUS.PENDING_ACCEPTANCE,
      penaltyId: 'CF-20260612-002',
      processName: '处罚单·混凝土养护措施不到位',
      applicant: '质量部',
      dept: '质量管理部',
      applyTime: '2026-06-12 16:30:00',
      penalty: {
        id: 'CF-20260612-002',
        project: '飞行区5号通道',
        unit: '中建八局',
        workType: '质量',
        penaltyReason: '质量',
        penaltyContent: '浇筑完成后未按规范覆盖养护，存在开裂风险，限期整改。',
        assignee: '陈磊（质量员）',
        deadline: '2026-06-15',
        issueTime: '2026-06-12 10:12',
        penaltyClause: '《文明施工管理办法》处罚条款',
        amount: '2000元',
        reportResult: '已完成覆盖养护整改，提交现场照片及养护记录。',
        acceptor: '陈工（监理工程师）',
        reportTime: '2026-06-12 16:30',
        source: '巡检对讲',
        attachments: [],
        reportAttachments: [],
      },
    },
    {
      id: 'todo-penalty-4',
      type: 'penalty',
      sourceLabel: '处罚单',
      category: 'COC调度',
      bizType: '处罚申诉',
      bizStatus: PENALTY_TODO_STATUS.APPEALING,
      penaltyId: 'CF-20260611-003',
      processName: '处罚单·文明施工违规',
      applicant: '中建二局',
      dept: '总包项目部',
      applyTime: '2026-06-12 09:30:00',
      penalty: {
        id: 'CF-20260611-003',
        project: 'T2主体结构',
        unit: '中建二局',
        workType: '安全',
        penaltyReason: '安全',
        penaltyContent: '材料堆放占用消防通道，违反文明施工管理规定，处以违约金并限期清场。',
        assignee: '赵军（安全员）',
        deadline: '2026-06-14',
        issueTime: '2026-06-11 16:40',
        penaltyClause: '《文明施工管理办法》处罚条款',
        amount: '5000元',
        appealReason: '现场已按要求完成清场，处罚依据与事实不符，申请复核减免。',
        appealTime: '2026-06-12 09:30',
        source: '调度指挥会议',
        attachments: [],
        appealAttachments: [],
      },
    },
    {
      id: 'todo-dispatch-hazard-1',
      type: 'dispatch_hazard',
      sourceLabel: '调度隐患',
      category: 'COC调度',
      bizType: DISPATCH_HAZARD_TODO_BIZ.RECTIFY,
      hazardId: 'DHZ-SEED-000-P',
      processName: '调度隐患·塔吊作业区警戒标识不足，临边防护缺失-施工单位整改',
      applicant: 'COC调度室',
      dept: '指挥部调度中心',
      applyTime: '2026-06-05 09:10:00',
      hazard: {
        id: 'DHZ-SEED-000-P',
        projectName: 'T2航站区配套',
        hazardType: 'safety',
        description: '塔吊作业区警戒标识不足，临边防护缺失',
        hazardLevel: '一般',
        rectifier: '李工',
        hazardDeadline: '2026-06-08',
        cameraName: '枪机-1',
        cameraLocation: '施工现场东侧',
        sourceType: 'live',
        source: '问题截图',
        uploadTime: '2026-06-05 09:10:00',
        rectifyStatus: '待整改',
      },
      approvalFlow: [],
    },
    {
      id: 'todo-dispatch-hazard-2',
      type: 'dispatch_hazard',
      sourceLabel: '调度隐患',
      category: 'COC调度',
      bizType: DISPATCH_HAZARD_TODO_BIZ.RECTIFY,
      hazardId: 'DHZ-SEED-001-P',
      processName: '调度隐患·混凝土浇筑振捣不充分，存在蜂窝麻面风险-施工单位整改',
      applicant: 'COC调度室',
      dept: '指挥部调度中心',
      applyTime: '2026-06-06 09:11:00',
      hazard: {
        id: 'DHZ-SEED-001-P',
        projectName: 'T1航站区配套',
        hazardType: 'quality',
        description: '混凝土浇筑振捣不充分，存在蜂窝麻面风险',
        hazardLevel: '较大',
        rectifier: '周质量',
        hazardDeadline: '2026-06-09',
        cameraName: '球机-2',
        cameraLocation: '作业面 B 区',
        sourceType: 'playback',
        source: '问题截图',
        uploadTime: '2026-06-06 09:11:00',
        rectifyStatus: '待整改',
      },
      approvalFlow: [],
    },
    {
      id: 'todo-dispatch-hazard-3',
      type: 'dispatch_hazard',
      sourceLabel: '调度隐患',
      category: 'COC调度',
      bizType: DISPATCH_HAZARD_TODO_BIZ.ACCEPT,
      hazardId: 'DHZ-SEED-000-R',
      processName: '调度隐患·混凝土浇筑振捣不充分，存在蜂窝麻面风险-监理单位复核',
      applicant: '王安全',
      dept: '总包项目部',
      applyTime: '2026-06-08 15:10:00',
      hazard: {
        id: 'DHZ-SEED-000-R',
        projectName: 'T2航站区配套',
        hazardType: 'quality',
        description: '混凝土浇筑振捣不充分，存在蜂窝麻面风险',
        hazardLevel: '较大',
        rectifier: '王安全',
        hazardDeadline: '2026-06-12',
        cameraName: '球机-1',
        cameraLocation: '作业面 B 区',
        sourceType: 'playback',
        source: '问题截图',
        uploadTime: '2026-06-08 10:10:00',
        rectifyStatus: '待验收',
        rectifyRemark: '已按规范整改并完成复测，请安质部验收',
        rectifyPhotos: ['T2航站区配套-整改照片-R-1.jpg', 'T2航站区配套-整改照片-R-2.jpg'],
      },
      approvalFlow: [],
    },
    {
      id: 'todo-dispatch-hazard-4',
      type: 'dispatch_hazard',
      sourceLabel: '调度隐患',
      category: 'COC调度',
      bizType: DISPATCH_HAZARD_TODO_BIZ.ACCEPT,
      hazardId: 'DHZ-SEED-001-R',
      processName: '调度隐患·材料堆放占用消防通道，文明施工不到位-监理单位复核',
      applicant: '赵班长',
      dept: '总包项目部',
      applyTime: '2026-06-09 15:11:00',
      hazard: {
        id: 'DHZ-SEED-001-R',
        projectName: 'T1航站区配套',
        hazardType: 'safety',
        description: '材料堆放占用消防通道，文明施工不到位',
        hazardLevel: '重大',
        rectifier: '赵班长',
        hazardDeadline: '2026-06-13',
        cameraName: '枪机-2',
        cameraLocation: '临边通道',
        sourceType: 'meeting',
        source: '问题截图',
        uploadTime: '2026-06-09 10:11:00',
        rectifyStatus: '待验收',
        rectifyRemark: '已补齐防护并组织复查，现场照片已上传',
        rectifyPhotos: ['T1航站区配套-整改照片-R-1.jpg', 'T1航站区配套-整改照片-R-2.jpg'],
      },
      approvalFlow: [],
    },
    {
      id: 'todo-dispatch-hazard-5',
      type: 'dispatch_hazard',
      sourceLabel: '调度隐患',
      category: 'COC调度',
      bizType: DISPATCH_HAZARD_TODO_BIZ.RECTIFY,
      hazardId: 'DHZ-SEED-002-P',
      processName: '调度隐患·材料堆放占用消防通道，文明施工不到位-施工单位整改',
      applicant: 'COC调度室',
      dept: '指挥部调度中心',
      applyTime: '2026-06-07 09:12:00',
      hazard: {
        id: 'DHZ-SEED-002-P',
        projectName: 'T1土地整备拆除',
        hazardType: 'safety',
        description: '材料堆放占用消防通道，文明施工不到位',
        hazardLevel: '重大',
        rectifier: '赵班长',
        hazardDeadline: '2026-06-10',
        cameraName: '枪机-3',
        cameraLocation: '临边通道',
        sourceType: 'live',
        source: '问题截图',
        uploadTime: '2026-06-07 09:12:00',
        rectifyStatus: '待整改',
      },
      approvalFlow: [],
    },
    {
      id: 'todo-dispatch-hazard-6',
      type: 'dispatch_hazard',
      sourceLabel: '调度隐患',
      category: 'COC调度',
      bizType: DISPATCH_HAZARD_TODO_BIZ.RECTIFY,
      hazardId: 'DHZ-SEED-003-P',
      processName: '调度隐患·模板拼缝不严，局部漏浆-施工单位整改',
      applicant: 'COC调度室',
      dept: '指挥部调度中心',
      applyTime: '2026-06-08 09:13:00',
      hazard: {
        id: 'DHZ-SEED-003-P',
        projectName: '二跑道FOD探测',
        hazardType: 'quality',
        description: '模板拼缝不严，局部漏浆',
        hazardLevel: '一般',
        rectifier: '赵班长',
        hazardDeadline: '2026-06-11',
        cameraName: '球机-4',
        cameraLocation: '屋面施工区',
        sourceType: 'playback',
        source: '问题截图',
        uploadTime: '2026-06-08 09:13:00',
        rectifyStatus: '待整改',
      },
      approvalFlow: [],
    },
    {
      id: 'todo-dispatch-hazard-7',
      type: 'dispatch_hazard',
      sourceLabel: '调度隐患',
      category: 'COC调度',
      bizType: DISPATCH_HAZARD_TODO_BIZ.ACCEPT,
      hazardId: 'DHZ-SEED-002-R',
      processName: '调度隐患·模板拼缝不严，局部漏浆-监理单位复核',
      applicant: '陈技术',
      dept: '总包项目部',
      applyTime: '2026-06-10 15:12:00',
      hazard: {
        id: 'DHZ-SEED-002-R',
        projectName: 'T1土地整备拆除',
        hazardType: 'quality',
        description: '模板拼缝不严，局部漏浆',
        hazardLevel: '一般',
        rectifier: '陈技术',
        hazardDeadline: '2026-06-14',
        cameraName: '球机-3',
        cameraLocation: '地下室负一层',
        sourceType: 'meeting',
        source: '问题截图',
        uploadTime: '2026-06-10 10:12:00',
        rectifyStatus: '待验收',
        rectifyRemark: '已按规范整改并完成复测，请安质部验收',
        rectifyPhotos: ['T1土地整备拆除-整改照片-R-1.jpg', 'T1土地整备拆除-整改照片-R-2.jpg'],
      },
      approvalFlow: [],
    },
    {
      id: 'todo-dispatch-hazard-approve-1',
      type: 'dispatch_hazard',
      sourceLabel: '调度隐患',
      category: 'COC调度',
      bizType: DISPATCH_HAZARD_TODO_BIZ.ACCEPT,
      hazardId: 'DHZ-DEMO-APPROVE-1',
      processName: '调度隐患·深基坑周边防护栏破损，警示灯未开启-项目经理审批',
      applicant: '监理单位',
      dept: '监理项目部',
      applyTime: '2026-11-23 14:20:00',
      hazard: {
        id: 'DHZ-DEMO-APPROVE-1',
        projectName: 'T2航站区配套',
        hazardType: 'safety',
        hazardCategory: '临边洞口',
        description: '深基坑周边防护栏破损，警示灯未开启',
        hazardLevel: 'Ⅱ重点关注的一般隐患',
        rectifyRequirement: '修复防护栏并补齐警示灯，复查合格后提交审批。',
        rectifier: '刘工（专职安全员）',
        reviewer: '吴工（巡检员）',
        hazardDeadline: '2026-11-26',
        cameraName: '枪机-3',
        cameraLocation: '深基坑北侧',
        sourceType: 'live',
        source: '问题截图',
        uploadTime: '2026-11-20 10:20:00',
        rectifyStatus: '待复查',
        rectifyRemark: '已更换防护栏并加装警示灯，现场复查合格。',
        rectifyPhotos: ['整改照片-防护栏-1.jpg', '整改照片-警示灯-2.jpg'],
        hazardPhotos: ['隐患照片-防护栏破损.jpg'],
        issueCcPersons: '赵工（项目安全负责人）',
        completionCcPersons: '陈工（监理工程师）',
      },
      approvalFlow: [],
    },
    {
      id: 'todo-dispatch-hazard-approve-2',
      type: 'dispatch_hazard',
      sourceLabel: '调度隐患',
      category: 'COC调度',
      bizType: DISPATCH_HAZARD_TODO_BIZ.ACCEPT,
      hazardId: 'DHZ-DEMO-APPROVE-2',
      processName: '调度隐患·钢筋绑扎间距偏差，保护层厚度不足-项目经理审批',
      applicant: '监理单位',
      dept: '监理项目部',
      applyTime: '2026-11-23 16:05:00',
      hazard: {
        id: 'DHZ-DEMO-APPROVE-2',
        projectName: 'T1航站区配套',
        hazardType: 'quality',
        hazardCategory: '结构实体质量',
        description: '钢筋绑扎间距偏差，保护层厚度不足',
        hazardLevel: 'B',
        rectifyRequirement: '按图复核钢筋间距并加设垫块，复测保护层厚度。',
        rectifier: '周质量',
        reviewer: '黄工（专业监理工程师）',
        hazardDeadline: '2026-11-27',
        cameraName: '球机-2',
        cameraLocation: '作业面 B 区',
        sourceType: 'playback',
        source: '问题截图',
        uploadTime: '2026-11-21 09:15:00',
        rectifyStatus: '待复查',
        rectifyRemark: '已调整间距并加设垫块，复测保护层厚度合格。',
        rectifyPhotos: ['整改照片-钢筋间距-1.jpg'],
        hazardPhotos: ['隐患照片-保护层.jpg'],
        issueCcPersons: '郑工（质量巡检人）',
        completionCcPersons: '黄工（专业监理工程师）',
      },
      approvalFlow: [],
    },
  ]
}

const inspectionBaseDetails = {
  巡检: {
    processName: '巡检任务·8月第1周安全巡检',
    applicant: '系统',
    detail: {
      project: '飞行区跑道延长工程',
      inspectionCategory: '安全',
      planNo: 'AQXJ20260801001',
      taskNo: 'AQXJ20260804001',
      planName: '8月第1周安全巡检',
      planType: '周检',
      source: '任务推送',
      status: '未完成',
      currentNode: '巡检人执行',
      executor: '监理',
      inspector: '监理',
      companions: ['刘工（安全员）'],
      deadline: '2026-08-04 18:00:00',
      inspectionDate: '2026-08-04',
      checkItems: ['临时用电配电箱检查', '临边防护设施检查', '消防器材有效期检查'],
      inspectionResult: '',
      normalPhotos: [],
      hazardItems: [],
      summary: '执行临时用电及临边防护专项巡检，逐项填写检查结果。',
    },
  },
  整改: {
    processName: '隐患整改·五芯电缆破损，线路未按规范敷设',
    applicant: '陈工（监理工程师）',
    rectifyId: 'rec-001',
    detail: {
      project: '飞行区跑道延长工程',
      inspectionCategory: '安全',
      taskNo: 'AQXJ20260728001',
      rectifyNo: 'ZG202607001',
      currentNode: '整改人整改',
      status: '待整改',
      hazard: '五芯电缆破损，线路未按规范敷设',
      hazardPhotos: ['隐患照片1.jpg', '隐患照片2.jpg'],
      rectifier: '王工（项目安全员）',
      reviewer: '陈工（监理工程师）',
      deadline: '2026-07-30',
      summary: '请更换合规电缆并按规范重新敷设，整改后上传现场照片。',
    },
  },
  复查: {
    processName: '隐患整改·五芯电缆破损，线路未按规范敷设',
    applicant: '王工（项目安全员）',
    rectifyId: 'rec-002',
    detail: {
      project: '飞行区跑道延长工程',
      inspectionCategory: '安全',
      taskNo: 'AQXJ20260728001',
      rectifyNo: 'ZG202607002',
      currentNode: '复查人复查',
      status: '待验收',
      hazard: '五芯电缆破损，线路未按规范敷设',
      hazardPhotos: ['隐患照片1.jpg'],
      rectifier: '王工（项目安全员）',
      reviewer: '陈工（监理工程师）',
      deadline: '2026-07-28',
      rectificationDate: '2026-07-25',
      rectificationPhotos: ['整改照片1.jpg'],
      rectificationNote: '已更换合规电缆并按规范重新敷设',
      summary: '整改人已完成整改并提交资料，等待现场复查。',
    },
  },
  审批: {
    processName: '隐患整改·临边防护栏杆局部缺失。',
    applicant: '陈工（监理工程师）',
    rectifyId: 'rec-007',
    detail: {
      project: '飞行区跑道延长工程',
      inspectionCategory: '安全',
      taskNo: 'AQXJ20260730001',
      rectifyNo: 'ZG202607007',
      currentNode: '项目经理审批',
      status: '待复查',
      hazard: '临边防护栏杆局部缺失。',
      hazardPhotos: ['临边防护隐患照片.jpg'],
      rectifier: '王工（项目安全员）',
      reviewer: '陈工（监理工程师）',
      manager: '赵经理（项目经理）',
      deadline: '2026-07-31 18:00:00',
      rectificationDate: '2026-07-30',
      rectificationPhotos: ['临边防护整改后照片.jpg'],
      rectificationNote: '已恢复缺失栏杆并加固连接节点。',
      reviewDate: '2026-07-30',
      reviewResult: '通过',
      reviewComment: '整改到位，同意提交项目经理审批。',
      summary: '复查已通过，等待项目经理审批；审批通过后流程关闭。',
    },
  },
}

const inspectionStepMeta = [
  ['巡检', '巡检任务执行', '监理'],
  ['整改', '整改人整改', '整改人'],
  ['复查', '复查人复查', '复查人'],
  ['审批', '项目经理审批', '项目经理'],
  ['关闭', '流程关闭', '系统'],
]

function buildInspectionFlow(bizType, mode = 'todo') {
  const currentIndex = inspectionStepMeta.findIndex(([key]) => key === bizType)
  return inspectionStepMeta.map(([key, title, user], index) => {
    if (mode === 'closed' || (mode === 'done' && index <= currentIndex)) {
      return { title, time: `2026-08-0${Math.min(index + 1, 5)} 10:20:00`, user, remark: '已完成', status: 'done' }
    }
    if (mode === 'done' && index === currentIndex + 1) {
      return { title, time: '', user, remark: '待处理', status: 'current' }
    }
    if (index < currentIndex) {
      return { title, time: `2026-08-0${index + 1} 10:20:00`, user, remark: '已完成', status: 'done' }
    }
    if (index === currentIndex) return { title, time: '', user, remark: '待处理', status: 'current' }
    return { title, time: '', user, remark: '待流转', status: 'pending' }
  })
}

function buildInspectionExample(bizType, listType, index) {
  const base = inspectionBaseDetails[bizType]
  const isClosed = listType === 'done' && bizType === '审批'
  const suffix = listType === 'todo' ? 'todo' : listType === 'done' ? 'done' : 'started'
  const detail = { ...base.detail }
  if (listType === 'done' && bizType === '巡检') {
    Object.assign(detail, {
      inspectionResult: 'normal',
      normalPhotos: ['巡检现场照片1.jpg', '巡检现场照片2.jpg'],
      processResult: '完成巡检',
      inspectionDate: '2026-08-01',
      status: '已完成',
    })
  }
  if (listType === 'done' && bizType === '整改') {
    Object.assign(detail, {
      rectificationDate: '2026-08-02',
      rectificationPhotos: ['配电箱整改照片1.jpg'],
      rectificationNote: '已补设接地连接和临时用电标识。',
      processResult: '提交整改',
      status: '待验收',
    })
  }
  if (listType === 'done' && bizType === '复查') {
    Object.assign(detail, {
      reviewDate: '2026-08-03',
      reviewResult: '通过',
      reviewComment: '现场复查合格，同意提交项目经理审批。',
      processResult: '复查通过',
      status: '待复查',
    })
  }
  if (listType === 'done' && bizType === '审批') {
    Object.assign(detail, {
      status: '已关闭',
      closeDate: '2026-08-04',
      approvalDate: '2026-08-04',
      approvalResult: '通过',
      approvalComment: '复查结论真实有效，同意关闭整改单。',
    })
  }
  return {
    id: `inspection-${suffix}-${index + 1}`,
    type: 'inspection',
    sourceLabel: '巡检管理',
    category: '巡检管理',
    bizType,
    inspectionBizType: bizType,
    rectifyId: base.rectifyId,
    processName: base.processName,
    applicant: listType === 'started' ? '当前用户' : base.applicant,
    dept: '工程管理部',
    applyTime: `2026-08-0${Math.min(index + 1, 4)} 09:30:00`,
    status: listType === 'started' ? (isClosed ? '已通过' : '审批中') : undefined,
    handleTime: listType === 'done' ? `2026-08-0${Math.min(index + 1, 4)} 15:20:00` : undefined,
    handleLabel: listType === 'done' ? `${bizType}已处理` : undefined,
    endTime: isClosed ? '2026-08-04 15:20:00' : '',
    detail,
    approvalFlow: buildInspectionFlow(bizType, isClosed ? 'closed' : listType === 'done' ? 'done' : 'todo'),
  }
}

// 任务执行示例统一使用下方三个真实任务，避免额外的静态待办重复出现。
const inspectionTodoExamples = []
const inspectionDoneExamples = ['巡检'].map((type, index) =>
  buildInspectionExample(type, 'done', index),
)
const inspectionStartedExamples = ['巡检'].map((type, index) =>
  buildInspectionExample(type, 'started', index),
)

/** 人员实名制项目简称（演示口径） */
const LABOR_PROJECT_SHORT_NAME = {
  'p-000': 'T2项目',
  'p-001': 'T1项目',
  'p-003': '三跑道扩建',
  'p-004': '综合配套区',
  'p-005': '捷运延长段',
}

/** 预警中心处理人假数据（直接写姓名） */
const WARNING_CENTER_HANDLER = {
  'w-001': '王建国',
  'w-002': '李安全',
  'w-003': '郑经理',
  'w-004': '陈监理',
  'w-005': '赵敏',
  'w-006': '黄丽',
  'w-008': '刘洋',
  'w-009': '孙涛',
  'w-010': '周杰',
  'w-013': '吴敏',
  'w-017': '马超',
  'w-018': '张明',
}

function getLaborProjectShortName(projectId) {
  if (!projectId) return '—'
  if (LABOR_PROJECT_SHORT_NAME[projectId]) return LABOR_PROJECT_SHORT_NAME[projectId]
  const full = getProjectLabel(projectId) || ''
  return full.replace(/工程$/, '') || projectId
}

/**
 * 人员实名制预警 → 预警中心归一化条目
 * @param {'pending'|'closed'|'notify'} kind
 */
function buildLaborWarningCenterItem(warningId, kind, extra = {}) {
  const w = getWarningDetail(warningId)
  if (!w) return null
  const projectName = getLaborProjectShortName(w.project_id)
  const description = `${w.rule_label}：${w.name}。${w.trigger_reason}`
  const handler = WARNING_CENTER_HANDLER[warningId] || '李安全'

  if (kind === 'notify') {
    if (w.handle_mode !== '通知') return null
    const read =
      w.status === '已读' || extra.readStatus === '已读' ? '已读' : '未读'
    return {
      id: extra.id || `wc-notify-${warningId}`,
      module: '人员实名',
      projectName,
      description,
      handler,
      warnType: '通知',
      status: read,
      time: w.triggered_at,
      laborWarningId: w.id,
      readStatus: read,
      dismissed: false,
    }
  }

  if (w.handle_mode === '通知') return null
  if (kind === 'pending') {
    if (w.status !== '待处理') return null
    if (w.handle_mode !== '手动处理' && w.handle_mode !== '系统自动关闭') return null
    return {
      id: `wc-task-${warningId}`,
      module: '人员实名',
      projectName,
      description,
      handler,
      warnType: '处置任务',
      status: '待处理',
      time: w.triggered_at,
      laborWarningId: w.id,
      dismissed: false,
    }
  }

  // closed
  if (w.status !== '已关闭') return null
  const closeRec = [...(w.disposal_records || [])].reverse().find((r) => r.type === 'close' || r.type === 'auto_close')
  const closeHandler =
    closeRec?.operator && closeRec.operator !== '系统' ? closeRec.operator : handler
  return {
    id: `wc-task-done-${warningId}`,
    module: '人员实名',
    projectName,
    description,
    handler: closeHandler,
    warnType: '处置任务',
    status: '已关闭',
    time: w.closed_at || w.triggered_at,
    laborWarningId: w.id,
    dismissed: false,
  }
}

/**
 * 预警中心种子：任务类（待处理/已关闭）+ 通知类（未读/已读）
 * 不含「任务触发同步通知」重复条，避免与任务类双挂
 */
export function seedLaborWarningCenter() {
  const pendingIds = ['w-002', 'w-005', 'w-009', 'w-017', 'w-004', 'w-008']
  const closedIds = ['w-001', 'w-003', 'w-018']
  const notifySpecs = [
    { id: 'wc-notify-w-006', warningId: 'w-006', readStatus: '未读' },
    { id: 'wc-notify-w-010', warningId: 'w-010', readStatus: '未读' },
    { id: 'wc-notify-w-013', warningId: 'w-013', readStatus: '已读' },
  ]
  return [
    ...pendingIds.map((id) => buildLaborWarningCenterItem(id, 'pending')),
    ...closedIds.map((id) => buildLaborWarningCenterItem(id, 'closed')),
    ...notifySpecs.map((s) =>
      buildLaborWarningCenterItem(s.warningId, 'notify', { id: s.id, readStatus: s.readStatus }),
    ),
  ].filter(Boolean)
}

/** AI、机械设备、危大工程预警中心演示任务（与业务台账通过 bizModule + bizAlertId 关联） */
export function seedModuleWarningCenter() {
  const aiBiz =
    aiAlerts.value.find((a) => a.status === '未处置' && a.alertType === '未戴安全帽') ||
    aiAlerts.value.find((a) => a.status === '未处置')
  const machineBiz = getMachineAlertById(WC_DEMO_MACHINE_ALERT_ID)
  const majorBiz = ensureWcDemoMajorAlert()

  return [
    {
      id: 'wc-ai-alert-001',
      module: 'AI应用',
      bizModule: 'ai',
      bizAlertId: aiBiz?.id || '',
      projectName: aiBiz?.projectName || 'T2项目',
      warningNo: aiBiz?.alertNo || 'AI202608210001',
      alertType: aiBiz?.alertType || '未戴安全帽',
      location: aiBiz?.location || '施工一区',
      sourceName: aiBiz?.camera || '南门枪机01',
      description:
        aiBiz?.content ||
        '未戴安全帽：施工一区识别到作业人员未按要求佩戴安全帽。',
      handler: aiBiz?.handler || '张伟',
      warnType: '处置任务',
      status: '待处理',
      time: aiBiz?.occurredAt || '2026-08-21 09:32:18',
      dismissed: false,
    },
    {
      id: 'wc-machine-alert-001',
      module: '机械设备监管',
      bizModule: 'machine',
      bizAlertId: machineBiz?.id || WC_DEMO_MACHINE_ALERT_ID,
      projectName: machineBiz?.project || 'T2项目',
      warningNo: machineBiz?.id ? `ME-${machineBiz.id}` : 'ME202608210001',
      alertType: machineBiz?.alertType || '塔吊预警',
      location: machineBiz?.region || '施工A区',
      sourceName: machineBiz?.deviceName || '塔吊 QTZ160（#1）',
      description:
        machineBiz?.content ||
        '塔吊力矩超限：塔吊 QTZ160（#1）起重力矩超过预警阈值。',
      handler: '王工',
      warnType: '处置任务',
      status: machineBiz?.status === '已处置' ? '已关闭' : '待处理',
      time: machineBiz?.alertTime || '2026-08-21 09:18:36',
      dismissed: false,
    },
    {
      id: 'wc-major-hazard-alert-001',
      module: '危大工程监测',
      bizModule: 'major',
      bizAlertId: majorBiz?.id || WC_DEMO_MAJOR_ALERT_ID,
      projectName: '飞行区跑道延长工程',
      warningNo: majorBiz?.id ? `MH-${majorBiz.id}` : 'MH202608210001',
      alertType: majorBiz?.alertType || '深基坑水平位移超限预警',
      location: majorBiz?.region || '基坑东侧',
      sourceName: majorBiz?.deviceName || '位移监测点 JC-03',
      description:
        majorBiz?.detail ||
        '深基坑水平位移超限：基坑东侧监测点当前数值超过预警阈值。',
      handler: majorBiz?.handler || '李强',
      warnType: '处置任务',
      status: majorBiz?.status === '已处置' ? '已关闭' : '待处理',
      time: majorBiz?.time || '2026-08-21 08:56:42',
      dismissed: false,
    },
  ]
}

/** 工作台统一列的展示值与详情字段直接取业务台账，内部处置状态仍独立保存。 */
export function getWarningCenterBusinessView(row) {
  if (!row) return null
  const item = { ...row }
  const field = (label, value) => ({ label, value: value ?? '' })
  if (row.bizModule === 'ai') {
    const biz = aiAlerts.value.find((alert) => String(alert.id) === String(row.bizAlertId))
    if (!biz) return item
    item.business = {
      type: biz.alertType, status: biz.status, time: biz.occurredAt,
      handler: biz.status === '已处置' ? (biz.disposedBy || biz.handler || '') : '',
      snapshot: { alertType: biz.alertType, camera: biz.camera },
      fields: [field('预警编号', biz.alertNo), field('预警类型', biz.alertType),
        field('预警状态', biz.status), field('所属项目', biz.projectName),
        field('预警时间', biz.occurredAt), field('发生位置', biz.location),
        field('摄像头名称', biz.camera), field('预警内容', biz.content)],
      disposalFields: biz.status === '已处置' ? [field('处置结果', biz.disposition),
        field('处置人', biz.disposedBy || biz.handler), field('处置时间', biz.disposedAt),
        field('处置说明', biz.disposalNote),
        field('处置附件', (biz.disposalAttachments || []).map((file) =>
          typeof file === 'string' ? file : file?.name || '').filter(Boolean).join('、'))] : [],
    }
    item.projectName = biz.projectName
    item.description = biz.content
  } else if (row.bizModule === 'machine') {
    const biz = getMachineAlertById(row.bizAlertId)
    if (!biz) return item
    item.business = {
      type: biz.alertType, status: biz.status, time: biz.alertTime,
      handler: biz.status === '已处置' ? (biz.handler || '') : '',
      fields: [field('预警类型', biz.alertType), field('设备名称', biz.deviceName),
        field('预警内容', biz.content), field('预警区域', biz.region),
        field('预警等级', biz.level), field('预警状态', biz.status),
        field('预警时间', biz.alertTime)],
      disposalFields: biz.status === '已处置' ? [field('处理结果', biz.result),
        field('预警说明', biz.remark), field('处理人', biz.handler),
        field('处理时间', biz.handleTime)] : [],
    }
    item.projectName = biz.project
    item.description = biz.content
  } else if (row.bizModule === 'major') {
    const biz = getMajorAlertById(row.bizAlertId)
    if (!biz) return item
    const measure = (value) => value == null || value === '' ? '' : `${value} ${biz.unit || ''}`.trim()
    item.business = {
      type: biz.alertType, status: biz.status, time: biz.time,
      handler: biz.status === '已处置' ? (biz.handler || '') : '',
      fields: [field('预警类型', biz.alertType), field('监测区域', biz.region),
        field('监测点位', biz.point), field('设备名称', biz.deviceName),
        field('超限指标', biz.indicatorName), field('当前值', measure(biz.currentValue)),
        field('预警阈值', measure(biz.threshold)), field('预警等级', biz.level),
        field('发生时间', biz.time), field('处置状态', biz.status),
        field('预警内容', biz.detail)],
      disposalFields: biz.status === '已处置' ? [field('处置结果', biz.handlingResult || '已处置'),
        field('处置人', biz.handler), field('处置时间', biz.handlingTime),
        field('处置说明', biz.handlingContent),
        field('处置附件', (biz.handlingAttachments || []).join('、'))] : [],
    }
    item.description = biz.detail
  } else if (row.module === '危大工程管理') {
    const suffix = `（${row.sourceName} / ${row.location === '—' ? '未填写施工部位' : row.location}）`
    const content = String(row.description || '').endsWith(suffix)
      ? row.description.slice(0, -suffix.length) : row.description
    item.business = {
      type: row.alertType, status: row.status, time: row.time, handler: row.handler,
      fields: [field('危大工程名称', row.sourceName), field('施工部位', row.location),
        field('异常类型', row.alertType), field('异常内容', content),
        field('处置人', row.handler), field('处理状态', row.status),
        field('产生时间', row.time)],
      disposalFields: row.status === '已关闭' ? [field('处置结果', row.disposalResult),
        field('处置说明', row.disposalNote), field('处置时间', row.disposalTime),
        field('处置附件', (row.disposalAttachments || []).map((file) =>
          typeof file === 'string' ? file : file?.name || '').filter(Boolean).join('、'))] : [],
    }
    item.description = content
  }
  return item
}

/**
 * 预警中心处置 → 回写业务台账
 */
function syncBizAlertFromWarningCenter(row, { content, attachments = [], operator, disposal_result }) {
  if (!row?.bizAlertId || !row?.bizModule) return
  runWithoutBizToWarningCenterSync(() => {
    if (row.bizModule === 'ai') {
      const disposition = disposal_result === '误报' ? '误报' : '已处理'
      const files = (attachments || []).map((item) =>
        typeof item === 'string' ? { name: item } : { ...item },
      )
      const assignedHandler = aiAlerts.value.find((item) => String(item.id) === String(row.bizAlertId))?.handler
      disposeAiAlert(row.bizAlertId, disposition, content || '', assignedHandler || operator, files)
      return
    }
    if (row.bizModule === 'machine') {
      disposeMachineAlert(row.bizAlertId, {
        result: disposal_result === '误报' ? '误报' : '已处置',
        remark: content || '',
        handler: operator || '系统',
      })
      return
    }
    if (row.bizModule === 'major') {
      handleAlertRecord(row.bizAlertId, {
        result: disposal_result === '误报' ? '误报' : '已处置',
        content: content || '', attachments, handler: operator || '系统',
      })
    }
  })
}

/**
 * 业务台账处置 → 反向同步预警中心（按 bizModule + bizAlertId）
 */
export function markModuleWarningCenterByBizDispose(
  bizModule,
  bizAlertId,
  { operator = '系统', disposalResult = '已处置', disposalNote = '', attachments = [] } = {},
) {
  if (!bizModule || !bizAlertId) return 0
  const now = nowStr()
  let n = 0
  for (const row of personalWarningCenterStore.items) {
    if (row.dismissed) continue
    if (row.bizModule !== bizModule) continue
    if (String(row.bizAlertId) !== String(bizAlertId)) continue
    if (row.warnType !== '处置任务') continue
    if (row.status !== '待处理' && row.status !== '待处置') continue
    row.status = '已关闭'
    row.handler = row.bizModule === 'ai'
      ? aiAlerts.value.find((item) => String(item.id) === String(row.bizAlertId))?.disposedBy || operator
      : operator
    row.disposalTime = now
    row.disposalResult = disposalResult
    row.disposalNote = disposalNote || ''
    row.disposalAttachments = [...attachments]
    n += 1
  }
  return n
}

function seedAllWarningCenter() {
  return [...seedModuleWarningCenter(), ...seedLaborWarningCenter()]
}

/**
 * 人员实名制预警 → 个人中心待办/已办（已迁出至预警中心，保留函数供兼容，默认不再写入待办）
 * @param {'todo'|'done'} listType
 */
function buildLaborWarningProcess(warningId, listType = 'todo') {
  const w = getWarningDetail(warningId)
  if (!w) return null
  if (w.handle_mode === '通知') return null
  if (listType === 'todo') {
    if (w.status !== '待处理') return null
    if (w.handle_mode !== '手动处理' && w.handle_mode !== '系统自动关闭') return null
  }
  if (listType === 'done') {
    if (w.handle_mode !== '手动处理' || w.status !== '已关闭') return null
  }

  const project = getProjectLabel(w.project_id) || w.project_id || '—'
  const timeline = (w.disposal_records || []).map((r) => ({
    title: disposalTypeLabels[r.type] || r.type,
    time: r.time,
    user: r.operator,
    remark: r.content + (r.attachments?.length ? `（附件：${r.attachments.join('、')}）` : ''),
    status: 'done',
  }))
  if (listType === 'todo') {
    const isAuto = w.handle_mode === '系统自动关闭'
    timeline.push({
      title: isAuto ? '引导处理' : '责任人处置',
      time: '',
      user: '当前用户',
      remark: isAuto
        ? '待前往人员实名制引导处理（条件满足后次日自动关闭）'
        : '待处理并关闭（预警清单详情）',
      status: 'current',
    })
  }
  return {
    id: `${listType === 'done' ? 'done' : 'todo'}-labor-warning-${warningId}`,
    type: 'labor_warning',
    sourceLabel: '人员实名制',
    category: '人员实名',
    bizType: '预警处置',
    laborWarningId: w.id,
    processName: `人员预警·${w.rule_label}（${w.warning_no}）`,
    applicant: '系统',
    dept: '人员实名制管理',
    applyTime: w.triggered_at,
    handleTime: listType === 'done' ? w.closed_at || w.triggered_at : undefined,
    handleLabel: listType === 'done' ? '处置并关闭' : undefined,
    detail: {
      project,
      warningNo: w.warning_no,
      ruleLabel: w.rule_label,
      ruleKey: w.rule_key,
      status: w.status,
      handleMode: w.handle_mode,
      triggerReason: w.trigger_reason,
      name: w.name,
      personnelNo: w.personnel_no,
      personnelId: w.personnel_id,
      unitName: w.unit_name,
      workType: w.work_type,
      currentLevel: w.current_level,
      closedAt: w.closed_at,
      summary: w.trigger_reason,
      disposalTimeline: w.disposal_records || [],
    },
    approvalFlow: timeline,
  }
}

/**
 * 预警中心「详情」→ 个人中心 handle 页解析（通知只读 / 处置任务可办 / 已关闭只读）
 * @param {string} warningId
 */
export function resolveWarningCenterHandle(warningId) {
  const w = getWarningDetail(warningId)
  if (!w) return null

  if (w.handle_mode === '通知') {
    const project = getProjectLabel(w.project_id) || w.project_id || '—'
    return {
      id: `wc-notify-${warningId}`,
      type: 'labor_warning',
      sourceLabel: '人员实名制',
      category: '人员实名',
      bizType: '预警通知',
      laborWarningId: w.id,
      processName: `人员预警通知·${w.rule_label}（${w.warning_no}）`,
      applicant: '系统',
      dept: '人员实名制管理',
      applyTime: w.triggered_at,
      warnCenterReadonly: true,
      detail: {
        project,
        warningNo: w.warning_no,
        ruleLabel: w.rule_label,
        status: w.status,
        handleMode: w.handle_mode,
        triggerReason: w.trigger_reason,
        name: w.name,
        summary: w.trigger_reason,
      },
      approvalFlow: [],
    }
  }

  const listType = w.status === '已关闭' ? 'done' : 'todo'
  const row = buildLaborWarningProcess(warningId, listType)
  if (!row) return null
  row.warnCenterReadonly = listType === 'done'
  return row
}

/**
 * AI / 机械 / 危大等非人员实名预警中心条目 → handle 页上下文
 * @param {string} warningCenterId 预警中心条目 id（如 wc-ai-alert-001）
 */
export function resolveModuleWarningCenterHandle(warningCenterId) {
  const item = getPersonalWarningCenterItem(warningCenterId)
  if (!item) return null
  // 人员实名制预警中心条目：走原有 labor 解析，避免仅传 WC id 时空白页
  if (item.laborWarningId) {
    return resolveWarningCenterHandle(item.laborWarningId)
  }

  const canDispose = item.warnType === '处置任务' && item.status === '待处理'
  return {
    id: item.id,
    type: 'module_warning',
    sourceLabel: item.module || '预警中心',
    category: item.module || '预警中心',
    bizType: item.warnType || '处置任务',
    warningCenterId: item.id,
    processName: `${item.alertType || '预警'}（${item.warningNo || item.id}）`,
    applicant: item.handler || '系统',
    dept: item.module || '预警中心',
    applyTime: item.time,
    warnCenterReadonly: !canDispose,
    detail: {
      project: item.projectName || '—',
      warningNo: item.warningNo || '',
      alertType: item.alertType || '',
      location: item.location || '',
      sourceName: item.sourceName || '',
      description: item.description || '',
      status: item.status || '',
      warnType: item.warnType || '',
      handler: item.handler || '',
      disposalResult: item.disposalResult || '',
      disposalNote: item.disposalNote || '',
      disposalAttachments: item.disposalAttachments || [],
      summary: item.description || '',
    },
    approvalFlow: [],
  }
}

/** 质量验评：个人中心待办种子 */
export function seedQmInspectTodos() {
  return [
    {
      id: 'todo-qm-1',
      type: 'qm_inspect',
      sourceLabel: '质量验评',
      category: '质量验评',
      bizType: '检验批验收',
      processName: '质量验评·检验批验收-三层梁板钢筋检验批-轴1~5',
      applicant: '张工',
      dept: '总包项目部',
      applyTime: '2026-07-15 10:30:00',
      qmTaskId: 'tk-001',
      approvePath: '/qm/inspect/batch/approve',
      detail: {
        project: 'T2航站区配套',
        taskNo: 'YS-2026-001',
        nodeName: '三层梁板钢筋检验批-轴1~5',
        specialty: '结构',
        summary: '检验批已提交报验，请按本系统配置的审批链完成审批。',
      },
      approvalFlow: [
        { title: '施工报验', time: '2026-07-15 10:30:00', user: '张工', remark: '提交报验', status: 'done' },
        { title: '一级审批人', time: '', user: '当前用户', remark: '待审批', status: 'current' },
        { title: '二级审批人', time: '', user: '—', remark: '', status: 'pending' },
      ],
    },
    {
      id: 'todo-qm-2',
      type: 'qm_inspect',
      sourceLabel: '质量验评',
      category: '质量验评',
      bizType: '单位工程验收',
      processName: '质量验评·单位工程验收-机电单位工程',
      applicant: '李工',
      dept: '总包项目部',
      applyTime: '2026-07-16 14:20:00',
      qmTaskId: 'tk-unit-2',
      approvePath: '/qm/inspect/unit/approve',
      detail: {
        project: 'T2航站区配套',
        taskNo: 'DW-2026-002',
        nodeName: '机电单位工程',
        specialty: '机电',
        summary: '单位工程验收已提交，等待审批。',
      },
      approvalFlow: [
        { title: '施工报验', time: '2026-07-16 14:20:00', user: '李工', remark: '提交报验', status: 'done' },
        { title: '一级审批人', time: '', user: '当前用户', remark: '待审批', status: 'current' },
      ],
    },
    {
      id: 'todo-qm-3',
      type: 'qm_inspect',
      sourceLabel: '质量验评',
      category: '质量验评',
      bizType: '分项工程验收',
      processName: '质量验评·分项工程验收-模板分项工程',
      applicant: '王工',
      dept: '总包项目部',
      applyTime: '2026-07-17 09:10:00',
      qmTaskId: 'tk-007',
      approvePath: '/qm/inspect/part/approve',
      detail: {
        project: 'T2航站区配套',
        taskNo: 'YS-2026-007',
        nodeName: '模板分项工程',
        specialty: '结构',
        summary: '分项工程已报验，请在个人中心完成审批。',
      },
      approvalFlow: [
        { title: '施工报验', time: '2026-07-17 09:10:00', user: '王工', remark: '提交报验', status: 'done' },
        { title: '一级审批人', time: '', user: '当前用户', remark: '待审批', status: 'current' },
      ],
    },
  ]
}

export function seedQmInspectDone() {
  return [
    {
      id: 'done-qm-1',
      type: 'qm_inspect',
      sourceLabel: '质量验评',
      category: '质量验评',
      bizType: '检验批验收',
      processName: '质量验评·检验批验收-YS-2026-008',
      applicant: '张工',
      dept: '总包项目部',
      applyTime: '2026-07-08 10:00:00',
      handleTime: '2026-07-09 16:20:00',
      handleLabel: '审批通过',
      qmTaskId: 'tk-008',
      approvePath: '/qm/inspect/batch/approve',
      detail: {
        project: 'T2航站区配套',
        taskNo: 'YS-2026-008',
        summary: '检验批审批已通过（演示已办）。',
      },
      approvalFlow: [
        { title: '施工报验', time: '2026-07-08 10:00:00', user: '张工', remark: '提交', status: 'done' },
        { title: '一级审批人', time: '2026-07-09 16:20:00', user: '当前用户', remark: '通过', status: 'done' },
      ],
    },
  ]
}

export function seedQmInspectStarted() {
  return [
    {
      id: 'start-qm-1',
      type: 'qm_inspect',
      sourceLabel: '质量验评',
      category: '质量验评',
      bizType: '检验批验收',
      processName: '质量验评·检验批验收-三层梁板钢筋检验批-轴1~5',
      status: '审批中',
      applicant: '当前用户',
      dept: '总包项目部',
      applyTime: '2026-07-15 10:30:00',
      endTime: '',
      qmTaskId: 'tk-001',
      detail: {
        project: 'T2航站区配套',
        taskNo: 'YS-2026-001',
        summary: '本人提交的检验批报验，审批进行中。',
      },
      approvalFlow: [
        { title: '施工报验', time: '2026-07-15 10:30:00', user: '当前用户', remark: '已提交', status: 'done' },
        { title: '一级审批人', time: '', user: '审批人', remark: '待审批', status: 'current' },
      ],
    },
  ]
}

/** 共享响应式：预警中心（人员实名制任务类 + 通知类） */
export const personalWarningCenterStore = reactive({
  items: seedAllWarningCenter(),
})

registerWarningCenterBizDisposedHook(markModuleWarningCenterByBizDispose)

const majorHazardIdentificationPersonalCenterSeeds = seedMajorHazardIdentificationPersonalCenter()

/** 共享响应式：待办 / 已办（人员预警已迁出至预警中心） */
export const personalTodoStore = reactive({
  todos: [
    ...seedQmInspectTodos(),
    ...majorHazardIdentificationPersonalCenterSeeds.todos,
    ...inspectionTodoExamples,
    {
      id: 'todo-inspection-reread-rectify-1',
      type: 'inspection',
      sourceLabel: '巡检管理',
      category: '巡检管理',
      bizType: '整改',
      inspectionBizType: '整改',
      rectifyId: 'rec-006',
      processName: '隐患整改·脚手架施工方案未报审即施工',
      applicant: '王工（项目安全员）',
      dept: '工程管理部',
      applyTime: '2026-07-22 09:20:00',
      detail: {
        project: 'T3航站楼扩建工程',
        inspectionCategory: '安全',
        taskNo: 'AQXJ20260721003',
        rectifyNo: 'ZG202607006',
        currentNode: '整改人重新整改',
        status: '待整改',
        hazard: '脚手架施工方案未报审即施工',
        hazardPhotos: ['隐患照片1.jpg'],
        rectifier: '刘工（专职安全员）',
        reviewer: '陈工（监理工程师）',
        deadline: '2026-07-22',
        rectificationDate: '2026-07-20',
        rectificationPhotos: ['整改照片1.jpg'],
        rectificationNote: '已补报脚手架专项施工方案',
        reviewDate: '2026-07-22',
        reviewResult: '不通过',
        reviewComment: '整改不彻底，脚手架专项方案仍未按要求补报并通过审核',
        summary: '复查不通过，整改人需重新整改后再次提交复查。',
      },
      approvalFlow: [
        { title: '下发整改单', time: '2026-07-20 14:00:00', user: '陈工（监理工程师）', remark: '已下发整改任务', status: 'done' },
        { title: '整改人提交整改结果', time: '2026-07-20 16:30:00', user: '刘工（专职安全员）', remark: '已提交整改', status: 'done' },
        { title: '复查人复查', time: '2026-07-22 10:00:00', user: '陈工（监理工程师）', remark: '复查不通过：方案仍未按要求补报', status: 'done' },
        { title: '整改人重新整改', time: '', user: '当前用户', remark: '待重新整改并提交', status: 'current' },
      ],
    },
    ...seedTodos(),
  ],
  done: [
    ...seedQmInspectDone(),
    ...majorHazardIdentificationPersonalCenterSeeds.done,
    ...inspectionDoneExamples,
    {
      id: 'done-1',
      type: 'common',
      sourceLabel: '巡检管理',
      category: '巡检管理',
      bizType: '整改验收',
      processName: '隐患整改·3号塔吊警戒区隐患整改',
      applicant: '王强',
      dept: '总包项目部',
      applyTime: '2026-07-10 11:20:00',
      handleTime: '2026-07-11 16:45:22',
      handleLabel: '验收通过',
      detail: {
        project: '捷运线延长段',
        nodeName: '3号塔吊警戒区隐患整改',
        summary: '警戒标识已补齐并完成现场复核，申请验收关闭。',
      },
      approvalFlow: [
        { title: '提交整改验收', time: '2026-07-10 11:20:00', user: '王强', remark: '提交验收申请', status: 'done' },
        { title: '安监验收', time: '2026-07-11 16:45:22', user: '当前用户', remark: '现场复核通过', status: 'done' },
        { title: '办结关闭', time: '2026-07-11 16:45:22', user: '系统', remark: '流程已关闭', status: 'done' },
      ],
    },
    {
      id: 'done-dispatch-hazard-1',
      type: 'dispatch_hazard',
      sourceLabel: '调度隐患',
      category: 'COC调度',
      bizType: DISPATCH_HAZARD_TODO_BIZ.ACCEPT,
      hazardId: 'DHZ-SEED-000-C',
      processName: '调度隐患·材料堆放占用消防通道，文明施工不到位-已关闭',
      applicant: '赵班长',
      dept: '总包项目部',
      applyTime: '2026-06-09 14:10:00',
      handleTime: '2026-06-10 10:30:00',
      handleLabel: '验收通过',
      hazard: {
        id: 'DHZ-SEED-000-C',
        projectName: 'T2航站区配套',
        hazardType: 'safety',
        description: '材料堆放占用消防通道，文明施工不到位',
        hazardLevel: '重大',
        rectifier: '赵班长',
        hazardDeadline: '2026-06-11',
        cameraName: '枪机-1',
        cameraLocation: '临边通道',
        sourceType: 'meeting',
        source: '问题截图',
        uploadTime: '2026-06-08 11:10:00',
        rectifyStatus: '已关闭',
        rectifyRemark: '已补齐防护并组织复查，现场照片已上传',
        rectifyPhotos: ['T2航站区配套-整改照片-C-1.jpg', 'T2航站区配套-整改照片-C-2.jpg'],
      },
      approvalFlow: [],
    },
    {
      id: 'done-dispatch-hazard-2',
      type: 'dispatch_hazard',
      sourceLabel: '调度隐患',
      category: 'COC调度',
      bizType: DISPATCH_HAZARD_TODO_BIZ.RECTIFY,
      hazardId: 'DHZ-SEED-001-C',
      processName: '调度隐患·防水卷材搭接宽度不足，阴阳角未做附加层-已关闭',
      applicant: '李工',
      dept: '总包项目部',
      applyTime: '2026-06-10 09:11:00',
      handleTime: '2026-06-10 16:20:00',
      handleLabel: '提交整改',
      hazard: {
        id: 'DHZ-SEED-001-C',
        projectName: 'T1航站区配套',
        hazardType: 'quality',
        description: '防水卷材搭接宽度不足，阴阳角未做附加层',
        hazardLevel: '重大',
        rectifier: '李工',
        hazardDeadline: '2026-06-14',
        cameraName: '球机-2',
        cameraLocation: '地下室负一层',
        sourceType: 'live',
        source: '问题截图',
        uploadTime: '2026-06-09 11:11:00',
        rectifyStatus: '已关闭',
        rectifyRemark: '已按规范整改并完成复测，请安质部验收',
        rectifyPhotos: ['T1航站区配套-整改照片-C-1.jpg', 'T1航站区配套-整改照片-C-2.jpg'],
      },
      approvalFlow: [],
    },
    {
      id: 'done-2',
      type: 'common',
      sourceLabel: '质量验评',
      category: '质量验评',
      bizType: '计划变更',
      processName: '验收计划变更·空侧捷运线',
      applicant: '赵敏',
      dept: '计划部',
      applyTime: '2026-07-12 08:15:33',
      handleTime: '2026-07-12 17:02:10',
      handleLabel: '审批通过',
      detail: {
        project: '空侧捷运线',
        planName: 'YS-2026-015 验收计划',
        summary: '因工序交叉调整，申请将计划完成日期顺延 3 天。',
      },
      approvalFlow: [
        { title: '提交变更', time: '2026-07-12 08:15:33', user: '赵敏', remark: '提交计划变更', status: 'done' },
        { title: '计划部复核', time: '2026-07-12 17:02:10', user: '当前用户', remark: '同意变更', status: 'done' },
      ],
    },
  ],
})

/** 兼容旧引用 */
export const personalTodos = personalTodoStore.todos
export const personalDone = personalTodoStore.done

const dispatchHazardTodoSeeds = personalTodoStore.todos.filter(row => row.type === 'dispatch_hazard')
const dispatchHazardDemoIds = new Set(dispatchHazardTodoSeeds.map(row => row.hazardId))
const dispatchHazardProcessTemplates = dispatchHazardTodoSeeds
  .filter(row => row.hazardId.startsWith('DHZ-DEMO-APPROVE-'))
  .map(row => ({ ...row.hazard, ...(row.hazardId === 'DHZ-DEMO-APPROVE-2' ? { hazardLevel: 'A' } : {}) }))

export function upsertDispatchHazardTodo(hazard) {
  if (!hazard?.id || hazard.rectifyStatus === '已关闭') return
  const existing = personalTodoStore.todos.find(row => row.type === 'dispatch_hazard' && row.hazardId === hazard.id)
  const isRectify = hazard.currentNode === '施工单位整改'
  const seed = dispatchHazardTodoSeeds.find(item => item.hazardId === hazard.id)
  const fields = {
    type: 'dispatch_hazard', sourceLabel: '调度隐患', category: 'COC调度',
    bizType: isRectify ? DISPATCH_HAZARD_TODO_BIZ.RECTIFY : DISPATCH_HAZARD_TODO_BIZ.ACCEPT,
    hazardId: hazard.id, hazard,
    processName: buildDispatchHazardProcessName(hazard.description || hazard.id, hazard),
    applicant: hazard.registrant || seed?.applicant || 'COC调度室',
    dept: hazard.projectName || seed?.dept || '调度中心',
    applyTime: hazard.statusLogs?.[0]?.time || hazard.uploadTime || '',
    approvalFlow: [],
  }
  if (existing) Object.assign(existing, fields)
  else personalTodoStore.todos.unshift({
    id: `todo-dispatch-hazard-${hazard.id}-${hazard.statusLogs?.length || 0}`, ...fields,
  })
}

export function ensurePersonalDispatchHazardExamples() {
  const rows = ensureDispatchHazardProcessExamples(dispatchHazardProcessTemplates)
  const seen = new Set()
  for (const row of rows) {
    if ((!dispatchHazardDemoIds.has(row.id) && !row.id.startsWith('DHZ-FLOW-')) || seen.has(row.id)) continue
    seen.add(row.id)
    if (row.rectifyStatus === '已关闭') {
      const index = personalTodoStore.todos.findIndex(item => item.type === 'dispatch_hazard' && item.hazardId === row.id)
      if (index >= 0) personalTodoStore.todos.splice(index, 1)
    } else upsertDispatchHazardTodo(row)
  }
}


/* ---------------- 待办转交（全模块通用） ---------------- */
const TODO_TRANSFER_KEY = 'airport-todo-transfers-v1'

function readTodoTransfers() {
  try {
    const raw = localStorage.getItem(TODO_TRANSFER_KEY)
    const parsed = raw ? JSON.parse(raw) : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeTodoTransfers(map) {
  try {
    localStorage.setItem(TODO_TRANSFER_KEY, JSON.stringify(map))
  } catch {
    /* 存储受限时静默失败：转交仅在本次会话生效 */
  }
}

/** 读取某条待办的转交信息 */
export function getTodoTransfer(todoId) {
  return readTodoTransfers()[todoId] || null
}

/** 当前用户可见的待办（转交后原用户不可见、被转交用户可见） */
export function applyTodoTransfers(rows = [], operator = dispatchTaskOperator()) {
  const map = readTodoTransfers()
  return (Array.isArray(rows) ? rows : [])
    .filter((row) => {
      const transfer = map[row?.id]
      if (!transfer || !transfer.toUserName) return true
      const user = row.type === 'inspection' ? signedInInspectionUser() : operator
      const recipients = [transfer.toUserId, transfer.toUserName].filter(Boolean)
      return !user?.id || [user.id, user.name, user.label].some(value => recipients.includes(value))
    })
    .map((row) => {
      const transfer = map[row?.id]
      return transfer
        ? { ...row, transferredTo: transfer.toUserName, transferFrom: transfer.fromUserName, transferNote: transfer.note }
        : row
    })
}

/**
 * 将待办转交给其他用户：原用户待办移除并生成一条「转交」已办记录，
 * 被转交用户在待办列表中可见同一待办。
 */
export function transferPersonalTodo({ todo, toUser, note, operator = dispatchTaskOperator() } = {}) {
  if (!todo?.id) return { ok: false, message: '待办不存在' }
  const toName = toUser?.value || toUser?.label || ''
  if (!toName) return { ok: false, message: '请选择转交人' }
  const reason = String(note || '').trim()
  if (!reason) return { ok: false, message: '请填写说明' }
  const time = nowStr()
  const map = readTodoTransfers()
  map[todo.id] = {
    toUserId: toUser.userId || '',
    toUserName: toName,
    fromUserId: operator?.id || '',
    fromUserName: operator?.name || '',
    note: reason,
    time,
  }
  writeTodoTransfers(map)
  const doneRow = {
    ...todo,
    id: `done-transfer-${todo.id}`,
    status: '已完成',
    handleTime: time,
    assignee: operator?.label || operator?.name || '当前用户',
    handleLabel: '转交',
    transferNote: reason,
    transferredTo: toName,
  }
  if (!personalTodoStore.done.some((row) => row.id === doneRow.id)) {
    personalTodoStore.done.unshift(doneRow)
  }
  return { ok: true, done: doneRow }
}

/** 我发起的 */
export const personalStarted = reactive([
  ...seedQmInspectStarted(),
  ...majorHazardIdentificationPersonalCenterSeeds.started,
  ...inspectionStartedExamples,
  {
    id: 'start-1',
    type: 'common',
    sourceLabel: '施工填报',
    category: 'COC调度',
    bizType: '作业填报',
    processName: '每日施工作业填报确认',
    status: '审批中',
    applicant: '当前用户',
    dept: '工程管理部',
    applyTime: '2026-07-19 08:00:12',
    endTime: '',
    detail: {
      project: 'T2主体结构',
      summary: '2026-07-19 日施工作业内容确认，请项目经理审核。',
    },
    approvalFlow: [
      { title: '提交填报', time: '2026-07-19 08:00:12', user: '当前用户', remark: '已提交', status: 'done' },
      { title: '项目经理确认', time: '', user: '李经理', remark: '待确认', status: 'current' },
    ],
  },
  {
    id: 'start-2',
    type: 'common',
    sourceLabel: '巡检管理',
    category: '巡检管理',
    bizType: '整改申请',
    processName: '隐患整改·电缆敷设区临边防护缺失',
    status: '已通过',
    applicant: '当前用户',
    dept: '安监部',
    applyTime: '2026-07-08 10:22:05',
    endTime: '2026-07-09 15:40:18',
    detail: {
      project: '飞行区供电配套',
      summary: '电缆敷设区临边防护缺失，申请下发整改并跟踪闭环。',
    },
    approvalFlow: [
      { title: '提交申请', time: '2026-07-08 10:22:05', user: '当前用户', remark: '提交整改申请', status: 'done' },
      { title: '安监审批', time: '2026-07-09 11:10:00', user: '安监负责人', remark: '同意下发', status: 'done' },
      { title: '办结', time: '2026-07-09 15:40:18', user: '系统', remark: '已通过', status: 'done' },
    ],
  },
  {
    id: 'start-inspection-rejected-1',
    type: 'inspection',
    sourceLabel: '巡检管理',
    category: '巡检管理',
    bizType: '整改',
    inspectionBizType: '整改',
    rectifyId: 'rec-006',
    processName: '隐患整改·脚手架施工方案未报审即施工',
    status: '已驳回',
    applicant: '当前用户',
    dept: '工程管理部',
    applyTime: '2026-07-20 16:30:00',
    endTime: '2026-07-22 10:00:00',
    rejectTime: '2026-07-22 10:00:00',
    rejectReason: '复查不通过：整改不彻底，脚手架专项方案仍未按要求补报并通过审核',
    editable: true,
    detail: {
      project: 'T3航站楼扩建工程',
      inspectionCategory: '安全',
      taskNo: 'AQXJ20260721003',
      rectifyNo: 'ZG202607006',
      currentNode: '整改人重新整改',
      status: '待整改',
      hazard: '脚手架施工方案未报审即施工',
      hazardPhotos: ['隐患照片1.jpg'],
      rectifier: '刘工（专职安全员）',
      reviewer: '陈工（监理工程师）',
      deadline: '2026-07-22',
      rectificationDate: '2026-07-20',
      rectificationPhotos: ['整改照片1.jpg'],
      rectificationNote: '已补报脚手架专项施工方案',
      reviewDate: '2026-07-22',
      reviewResult: '不通过',
      reviewComment: '整改不彻底，脚手架专项方案仍未按要求补报并通过审核',
      summary: '复查不通过，整改人需重新整改后再次提交复查。',
    },
    approvalFlow: [
      { title: '下发整改单', time: '2026-07-20 14:00:00', user: '陈工（监理工程师）', remark: '已下发整改任务', status: 'done' },
      { title: '整改人提交整改结果', time: '2026-07-20 16:30:00', user: '刘工（专职安全员）', remark: '已提交整改', status: 'done' },
      { title: '复查人复查', time: '2026-07-22 10:00:00', user: '陈工（监理工程师）', remark: '复查不通过：方案仍未按要求补报', status: 'done' },
      { title: '整改人重新整改', time: '', user: '当前用户', remark: '待重新整改并提交', status: 'current' },
    ],
  },
])

/**
 * 已驳回巡检发起记录：编辑后重新提交
 * 更新「我发起的」状态为审批中，并生成「复查」待办，继续流程流转。
 */
export function resubmitInspectionStarted(id, payload = {}) {
  const row = personalStarted.find((item) => String(item.id) === String(id))
  if (!row) return null
  if (row.status !== '已驳回') return null

  const now = new Date().toLocaleString('zh-CN', { hour12: false }).replace(/\//g, '-')
  const rectificationDate = payload.rectDate || row.detail?.rectificationDate || ''
  const rectificationNote = payload.rectNote || row.detail?.rectificationNote || ''
  const rectificationPhotos = Array.isArray(payload.rectPhotos) && payload.rectPhotos.length
    ? payload.rectPhotos.map((item) => (typeof item === 'string' ? item : item.name || item.url || ''))
    : [...(row.detail?.rectificationPhotos || [])]
  const detail = {
    ...(row.detail || {}),
    rectificationDate,
    rectificationNote,
    rectificationPhotos,
    reviewDate: '',
    reviewResult: '',
    reviewComment: '',
    status: '待验收',
    currentNode: '复查人复查',
  }

  const rectifyId = row.rectifyId || payload.rectifyId || ''
  if (rectifyId) {
    submitRectification(rectifyId, {
      rectificationDate,
      rectificationNote,
      rectificationPhotos,
    })
  }

  const flow = (row.approvalFlow || []).map((step) => {
    if (step.status === 'current') {
      return { ...step, status: 'done', time: now, user: '当前用户', remark: '已重新提交整改' }
    }
    return { ...step }
  })
  flow.push({
    title: '复查人复查',
    time: '',
    user: detail.reviewer || '复查人',
    remark: '待验收',
    status: 'current',
  })

  Object.assign(row, {
    status: '审批中',
    endTime: '',
    rejectTime: '',
    rejectReason: '',
    applyTime: now,
    rectifyId: rectifyId || row.rectifyId,
    processName:
      payload.processName ||
      buildHazardRectifyProcessName(detail.hazard || detail.rectifyNo || '隐患', '待验收'),
    detail,
    approvalFlow: flow,
  })

  const rectifyNo = detail.rectifyNo || row.detail?.rectifyNo || row.rectifyId || 'ZG'
  const hazardDesc = detail.hazard || rectifyNo
  const todo = {
    id: `todo-inspection-rereview-${Date.now()}`,
    type: 'inspection',
    sourceLabel: '巡检管理',
    category: '巡检管理',
    bizType: '复查',
    inspectionBizType: '复查',
    rectifyId: rectifyId || undefined,
    processName: buildHazardRectifyProcessName(hazardDesc, '待验收'),
    applicant: '当前用户',
    dept: '工程管理部',
    applyTime: now,
    detail: {
      ...detail,
      currentNode: '复查人复查',
      status: '待验收',
    },
    approvalFlow: flow.map((step) => ({ ...step })),
  }
  personalTodoStore.todos.unshift(todo)
  return row
}

/** 热更新/办理后若缺失，补回质量验评 / 人员实名制预警假数据（不重复插入） */
export function ensureQmPersonalCenterSeeds() {
  for (const row of [...seedQmInspectTodos()].reverse()) {
    if (!personalTodoStore.todos.some((t) => t.id === row.id)) {
      personalTodoStore.todos.unshift(row)
    }
  }
  for (const row of seedQmInspectDone()) {
    if (!personalTodoStore.done.some((t) => t.id === row.id)) {
      personalTodoStore.done.unshift(row)
    }
  }
  for (const row of seedQmInspectStarted()) {
    if (!personalStarted.some((t) => t.id === row.id)) {
      personalStarted.unshift(row)
    }
  }
}

/**
 * 补齐预警中心种子（热更新/办理后缺失时不重复插入；已有条目同步描述/项目简称等展示字段）
 */
export function ensureLaborWarningCenterSeeds() {
  for (const row of [...seedAllWarningCenter()].reverse()) {
    const existing = personalWarningCenterStore.items.find((t) => t.id === row.id)
    if (!existing) {
      personalWarningCenterStore.items.unshift(row)
      continue
    }
    if (row.laborWarningId) {
      existing.module = row.module
      existing.projectName = row.projectName
      existing.description = row.description
      existing.warnType = row.warnType
      if (existing.status === '待处理' || existing.status === '未读' || existing.status === '已读') {
        if (existing.status !== '已读' || existing.warnType === '通知') {
          existing.handler = row.handler
        }
      }
    } else {
      existing.module = existing.module || row.module
      existing.projectName = row.projectName || existing.projectName
      existing.description = existing.description || row.description
      existing.warnType = existing.warnType || row.warnType
      existing.warningNo = existing.warningNo || row.warningNo
      existing.alertType = existing.alertType || row.alertType
      existing.location = existing.location || row.location
      existing.sourceName = existing.sourceName || row.sourceName
      existing.bizModule = existing.bizModule || row.bizModule
      existing.bizAlertId = existing.bizAlertId || row.bizAlertId
    }
    if (existing.status === '待处置') existing.status = '待处理'
    if (existing.status === '已处置') existing.status = '已关闭'
  }
  syncMajorHazardWarningCenterCore(personalWarningCenterStore)
}

/** 预警中心列表（未消除） */
export function listPersonalWarningCenter({ includeAllMajorHazardExamples = false } = {}) {
  ensureLaborWarningCenterSeeds()
  const rows = personalWarningCenterStore.items.filter((row) => !row.dismissed)
  if (includeAllMajorHazardExamples) return rows.map(getWarningCenterBusinessView)
  const selectedExamples = new Set()
  const types = new Set()
  for (const row of rows) {
    if (row.module !== '危大工程管理' || !row.isExample || types.has(row.alertType)) continue
    if (selectedExamples.size >= 5) break
    selectedExamples.add(row.id)
    types.add(row.alertType)
  }
  return rows.filter((row) => row.module !== '危大工程管理' || !row.isExample || selectedExamples.has(row.id))
    .map(getWarningCenterBusinessView)
}

export function getPersonalWarningCenterItem(id) {
  let row = personalWarningCenterStore.items.find(
    (item) => !item.dismissed && String(item.id) === String(id),
  )
  if (!row) {
    ensureLaborWarningCenterSeeds()
    row = personalWarningCenterStore.items.find(
      (item) => !item.dismissed && String(item.id) === String(id),
    )
  }
  return row ? getWarningCenterBusinessView(row) : null
}

export function disposePersonalWarningCenterItem(
  id,
  { disposalResult = '已处置', disposalNote = '', attachments = [], operator = '张明' } = {},
) {
  const count = batchDisposeWarningCenter([id], {
    disposal_result: disposalResult,
    content: disposalNote,
    attachments,
    operator,
  })
  return count ? getPersonalWarningCenterItem(id) : null
}

/** 批量已读：仅「通知」且状态为「未读」的条目（同步业务预警） */
export function markWarningCenterRead(ids) {
  const idSet = new Set((ids || []).map(String))
  let n = 0
  for (const row of personalWarningCenterStore.items) {
    if (!idSet.has(String(row.id))) continue
    if (row.dismissed) continue
    if (row.warnType !== '通知') continue
    if (row.status !== '未读') continue
    row.status = '已读'
    row.readStatus = '已读'
    if (row.laborWarningId) markNotifyWarningRead(row.laborWarningId)
    n += 1
  }
  return n
}

/**
 * 批量处置预警：弹窗填报说明+附件后，
 * 仅「待处理」处置任务关闭为「已关闭」（同步业务预警，不软删）
 */
export function batchDisposeWarningCenter(ids, { content, attachments = [], operator = '张明', disposal_result } = {}) {
  const idSet = new Set((ids || []).map(String))
  const targets = personalWarningCenterStore.items.filter(
    (row) =>
      idSet.has(String(row.id)) &&
      !row.dismissed &&
      row.warnType === '处置任务' &&
      row.status === '待处理',
  )
  if (!targets.length) return 0
  if (disposal_result === '误报' && targets.some((row) =>
    row.module === '危大工程管理')) return 0

  const warningIds = targets.map((row) => row.laborWarningId).filter(Boolean)
  if (warningIds.length) {
    batchDisposeWarnings(warningIds, { content, attachments, operator, disposal_result })
  }

  const now = nowStr()
  let n = 0
  for (const row of targets) {
    if (!row.laborWarningId) {
      const handledMajor = applyMajorHazardWarningDispose(row, {
        content,
        attachments,
        operator,
        disposal_result,
      })
      if (!handledMajor) {
        syncBizAlertFromWarningCenter(row, {
          content,
          attachments,
          operator,
          disposal_result,
        })
      }
    }
    row.status = '已关闭'
    row.handler = row.bizModule === 'ai'
      ? aiAlerts.value.find((item) => String(item.id) === String(row.bizAlertId))?.disposedBy || operator
      : operator
    if (row.laborWarningId) row.time = now
    else row.disposalTime = now
    row.disposalResult =
      row.module === '危大工程管理' ? '已关闭' : disposal_result || '已处置'
    row.disposalNote = content || ''
    row.disposalAttachments = [...attachments]
    n += 1
  }
  return n
}

/**
 * 业务侧处置关闭后，同步预警中心任务类为「已关闭」
 */
export function markWarningCenterDisposed(laborWarningId, handler = '张明') {
  if (!laborWarningId) return null
  const now = nowStr()
  const row = personalWarningCenterStore.items.find(
    (item) =>
      !item.dismissed &&
      item.laborWarningId === laborWarningId &&
      item.warnType === '处置任务' &&
      (item.status === '待处理' || item.status === '待处置'),
  )
  if (!row) return null
  row.status = '已关闭'
  row.handler = handler || '张明'
  row.time = now
  return row
}

/** 抄送我的 */
export const personalCc = reactive([
  {
    id: 'cc-1',
    type: 'qm_inspect',
    sourceLabel: '质量验评',
    category: '质量验评',
    bizType: '分部验收',
    processName: '质量验评·分部工程验收-主体结构分部验收',
    projectName: 'T2航站区配套',
    applicant: '陈志明',
    dept: '工程管理部',
    readStatus: '未读',
    applyTime: '2026-07-17 13:26:40',
    endTime: '',
    qmTaskId: 'tk-001',
    approvePath: '/qm/inspect/batch/approve',
    detail: {
      project: 'T2航站区配套',
      nodeName: '主体结构分部验收',
      specialty: '结构',
      summary: '主体结构分部验收材料已齐备，抄送相关责任人知悉。',
    },
    approvalFlow: [
      { title: '提交验收', time: '2026-07-17 13:26:40', user: '陈志明', remark: '提交分部验收', status: 'done' },
      { title: '监理组织验收', time: '', user: '监理工程师', remark: '进行中', status: 'current' },
      { title: '建设单位确认', time: '', user: '建设方代表', remark: '', status: 'pending' },
    ],
  },
  {
    id: 'cc-2',
    type: 'inspection_dispatch_cc',
    sourceLabel: '巡检管理',
    category: '巡检管理',
    bizType: '任务下发抄送',
    processName: '巡检任务·巡检任务下发',
    projectName: 'T1航站区配套',
    applicant: 'admin',
    dept: '安监部',
    readStatus: '已读',
    applyTime: '2026-07-18 16:30:00',
    inspectionPlanId: 'plan-003',
    detail: {
      taskNo: 'AQXJ20260718001',
      taskName: '雨季临时用电检查',
      project: 'T1航站区配套',
    },
  },
])

export function isDispatchTaskReplyExample(row) {
  return row.type === 'dispatch_notice' && row.taskId?.startsWith('GZ-REPLY-DEMO-')
}

export function inspectionProcessHint(row) {
  if (row.type !== 'inspection') return ''
  return [row.detail?.inspectionCategory, row.detail?.hazardLevel, row.detail?.currentNode].filter(Boolean).join(' · ')
}

export function matchesPersonalProcessName(row, keyword, extraFields = []) {
  const normalize = value => value.replaceAll('复查', '复核')
  const fields = [
    row.processName, row.handleLabel, row.rectifyNo || row.detail?.rectifyNo, row.from, row.to,
    inspectionProcessHint(row), row.type === 'inspection' ? row.inspectionBizType : '',
    ...extraFields,
  ]
  return normalize(fields.filter(Boolean).join(' ')).includes(normalize(keyword))
}

export function listPersonalCenterTodos() {
  const operator = dispatchTaskOperator()
  const rows = listLaborPersonalTodos().filter(row => taskProcessVisible(row, operator))
  return prioritizeStageExamples(applyTodoTransfers(rows, operator))
}

export function listPersonalCenterDone() {
  const operator = dispatchTaskOperator()
  const rows = listLaborPersonalDone().filter(row => taskProcessVisible(row, operator))
  return [...rows.filter(isDispatchTaskReplyExample), ...rows.filter(row => !isDispatchTaskReplyExample(row))]
}

/**
 * 待办排序：COC 任务单优先；巡检整改各流程节点各保留一条靠前，
 * 避免同类示例过多把某个节点（如施工方项目经理验收）挤到第 2 页。
 */
function prioritizeStageExamples(rows = []) {
  const taskRows = rows.filter((row) => row.type === 'dispatch_notice')
  const others = rows.filter((row) => row.type !== 'dispatch_notice')
  const seen = new Set()
  const first = []
  const rest = []
  for (const row of others) {
    const stage = row.liveInspectionWorkflow ? (row.expectedWorkflowStage || row.id) : row.id
    if (!seen.has(stage)) {
      seen.add(stage)
      first.push(row)
    } else {
      rest.push(row)
    }
  }
  return [...taskRows, ...first, ...rest]
}

export function findPersonalTodo(id) {
  return personalTodoStore.todos.find((item) => item.id === id && taskProcessVisible(item, dispatchTaskOperator()) && canExecuteInspectionStep(item.detail, item.expectedWorkflowStage)) || null
}

/** 同步危大工程管理异常到预警中心 */
export function syncMajorHazardWarningCenter() {
  syncMajorHazardWarningCenterCore(personalWarningCenterStore)
}

/** 危大辨识提交 → 个人中心待办 / 我发起的 */
export function createMajorHazardIdentificationTodo(args = {}) {
  return createMajorHazardIdentificationTodoCore(args, {
    personalTodoStore,
    personalStarted,
    findPersonalTodo,
  })
}

/** 个人中心审批危大辨识 */
export function handleMajorHazardIdentificationTodo(id, opts = {}) {
  return handleMajorHazardIdentificationTodoCore(id, opts, {
    findPersonalTodo,
    personalStarted,
  })
}

/** 质量验评旧 approve 深链 → 个人中心 handle（按任务 id + approve 路径匹配待办） */
export function resolveQmInspectHandleRedirect(to) {
  const taskId = String(to.query?.id || '')
  const approvePath = String(to.path || '').replace(/\/+$/, '') || String(to.path || '')

  const matchRow = (list) =>
    list.find(
      (item) =>
        item.type === 'qm_inspect' &&
        item.qmTaskId === taskId &&
        (!item.approvePath || item.approvePath === approvePath),
    )

  const todoHit = matchRow(personalTodoStore.todos)
  if (todoHit) {
    return { path: '/personal-center/todo/handle', query: { id: todoHit.id, from: 'todo' } }
  }
  const doneHit = matchRow(personalTodoStore.done)
  if (doneHit) {
    return { path: '/personal-center/todo/handle', query: { id: doneHit.id, from: 'done' } }
  }
  const startedHit = matchRow(personalStarted)
  if (startedHit) {
    return { path: '/personal-center/todo/handle', query: { id: startedHit.id, from: 'started' } }
  }
  const ccHit = matchRow(listLaborPersonalCc())
  if (ccHit) {
    return { path: '/personal-center/todo/handle', query: { id: ccHit.id, from: 'cc' } }
  }
  return { path: '/personal-center', query: { tab: 'todo' } }
}

/** 按来源查找个人中心流程记录 */
export function findPersonalProcess(id, from = 'todo') {
  const key = String(id || '')
  if (!key) return null
  if (from === 'done') return listLaborPersonalDone().find((item) => item.id === key && taskProcessVisible(item, dispatchTaskOperator())) || null
  if (from === 'started') return listLaborPersonalStarted().find((item) => item.id === key) || null
  if (from === 'cc') return listLaborPersonalCc().find((item) => item.id === key) || null
  return findPersonalTodo(key)
}

export function finishPersonalTodo(id, handleLabel) {
  const idx = personalTodoStore.todos.findIndex((item) => item.id === id)
  if (idx < 0) return null
  const [row] = personalTodoStore.todos.splice(idx, 1)
  const now = nowStr()
  const flow = row.type === 'dispatch_hazard'
    ? buildDispatchHazardApprovalFlow({ ...row, handleTime: now })
    : row.type === 'inspection' && Array.isArray(row.approvalFlow)
    ? row.approvalFlow.map((step) => ({ ...step }))
    : Array.isArray(row.approvalFlow)
    ? row.approvalFlow.map((step) =>
        step.status === 'current' || step.status === 'pending'
          ? {
              ...step,
              status: 'done',
              time: step.time || now,
              user: step.user || '当前用户',
              remark: step.remark || handleLabel || '已处理',
            }
          : step,
      )
    : row.type === 'penalty'
      ? [
          ...buildPenaltyApprovalFlow(row)
            .filter((s) => s.status === 'done')
            .map((s) => ({ ...s })),
          {
            title: handleLabel || '已处理',
            time: now,
            user: '当前用户',
            remark: handleLabel || '',
            status: 'done',
          },
          { title: '办结关闭', time: now, user: '系统', remark: '流程已关闭', status: 'done' },
        ]
      : []
  personalTodoStore.done.unshift({
    id: `done-${row.id}-${Date.now()}`,
    type: row.type || 'common',
    sourceLabel: row.sourceLabel,
    category: row.category,
    bizType: row.bizType || row.inspectionBizType,
    processName: row.processName,
    applicant: row.applicant,
    dept: row.dept,
    applyTime: row.applyTime,
    handleTime: now,
    handleLabel,
    detail: row.detail,
    penalty: row.penalty,
    penaltyId: row.penaltyId,
    hazardId: row.hazardId,
    hazard: row.hazard,
    bizStatus: row.bizStatus,
    brandApplicationId: row.brandApplicationId,
    brandNode: row.brandNode,
    brandCandidates: row.brandCandidates,
    sampleBizType: row.sampleBizType,
    sampleApplicationId: row.sampleApplicationId,
    sampleNode: row.sampleNode,
    asbuiltAcceptanceId: row.asbuiltAcceptanceId,
    asbuiltNode: row.asbuiltNode,
    matEntryId: row.matEntryId,
    eqEntryId: row.eqEntryId,
    laborWarningId: row.laborWarningId,
    inspectionBizType: row.inspectionBizType,
    inspectionTaskId: row.inspectionTaskId,
    rectifyId: row.rectifyId,
    approvalFlow: flow,
  })
  return row
}

/** —— 品牌报审：审批入口仅个人中心待办 —— */
let brandTodoSeq = 10

function removeOpenBrandTodos(applicationId, { onlyNode } = {}) {
  for (let i = personalTodoStore.todos.length - 1; i >= 0; i -= 1) {
    const t = personalTodoStore.todos[i]
    if (t.type !== 'brand' || t.brandApplicationId !== applicationId) continue
    if (onlyNode && t.brandNode !== onlyNode) continue
    personalTodoStore.todos.splice(i, 1)
  }
}

function buildBrandTodo(payload) {
  const node = payload.brandNode === 'pm' ? 'pm' : 'supervisor'
  const isPm = node === 'pm'
  brandTodoSeq += 1
  return {
    id: `todo-brand-${brandTodoSeq}`,
    type: 'brand',
    sourceLabel: '品牌报审',
    category: '品牌报审',
    bizType: isPm ? '终审' : '监理审',
    brandApplicationId: payload.applicationId,
    brandNode: node,
    assigneeUserId:
      payload.assigneeUserId ||
      (isPm ? payload.pmApproverUserId : payload.supervisorApproverUserId) ||
      '',
    processName: buildBrandProcessName(payload.materialName),
    applicant: payload.applicantName || '当前用户',
    dept: payload.dept || '总包项目部',
    applyTime: payload.applyTime || '',
    detail: {
      project: payload.projectLabel || payload.projectId || '—',
      applicationId: payload.applicationId,
      materialName: payload.materialName || '—',
      materialType: payload.materialType || '—',
      specs: payload.specsText || '—',
      brands: payload.brandsText || '—',
      currentNode: isPm ? '待项目经理审' : '待监理审',
      usePart: payload.usePart || '',
      copyFromApplicationId: payload.copyFromApplicationId || '',
    },
    brandCandidates: payload.candidates || [],
    approvalFlow: isPm
      ? [
          {
            title: '施工提交',
            time: payload.applyTime || '',
            user: payload.applicantName || '施工',
            remark: '直接提交',
            status: 'done',
          },
          {
            title: '待监理审',
            time: payload.supervisorTime || '',
            user: payload.supervisorName || '监理',
            remark: '同意报审',
            status: 'done',
          },
          {
            title: '待项目经理审',
            time: '',
            user: payload.assigneeName || payload.pmApproverName || '项目经理',
            remark: '待办理',
            status: 'current',
          },
        ]
      : [
          {
            title: '施工提交',
            time: payload.applyTime || '',
            user: payload.applicantName || '施工',
            remark: '直接提交，进入审批中',
            status: 'done',
          },
          {
            title: '待监理审',
            time: '',
            user: payload.assigneeName || payload.supervisorName || '监理',
            remark: '待办理',
            status: 'current',
          },
          {
            title: '待项目经理审',
            time: '',
            user: payload.pmApproverName || '项目经理',
            remark: '待流转',
            status: 'pending',
          },
        ],
  }
}

/** 新建/重提：生成监理待办（会清掉该单未办品牌待办） */
export function createBrandSupervisorTodo(payload) {
  if (!payload?.applicationId) return null
  removeOpenBrandTodos(payload.applicationId)
  const row = buildBrandTodo({ ...payload, brandNode: 'supervisor' })
  personalTodoStore.todos.unshift(row)
  return row
}

/** 监理同意后：生成项目经理终审待办（不清监理待办，由个人中心办结） */
export function createBrandPmTodo(payload) {
  if (!payload?.applicationId) return null
  removeOpenBrandTodos(payload.applicationId, { onlyNode: 'pm' })
  const row = buildBrandTodo({ ...payload, brandNode: 'pm' })
  personalTodoStore.todos.unshift(row)
  return row
}

/** 撤回等：丢弃该报审单未办待办 */
export function discardBrandTodos(applicationId) {
  if (!applicationId) return
  removeOpenBrandTodos(applicationId)
}

function mapBrandStartedStatus(status) {
  if (status === 'draft') return '待提交'
  if (status === 'in_approval' || status === 'pending') return '审批中'
  if (status === 'approved') return '已通过'
  if (status === 'rejected' || status === 'withdrawn') return '已驳回'
  return status || '—'
}

export function upsertBrandStarted(app) {
  if (!app?.application_id) return null
  const exist = personalStarted.find(
    (item) => item.type === 'brand' && item.brandApplicationId === app.application_id,
  )
  const status = mapBrandStartedStatus(app.status)
  const payload = {
    id: exist?.id || `start-brand-${app.application_id}`,
    type: 'brand',
    sourceLabel: '品牌报审',
    category: '品牌报审',
    bizType: '品牌报审',
    processName: buildBrandProcessName(app.material_name),
    status,
    applicant: app.applicant_name || '当前用户',
    dept: '总包项目部',
    applyTime: app.submit_time || '',
    endTime: status === '已通过' || status === '已驳回' ? app.finish_time || '' : '',
    brandApplicationId: app.application_id,
    editable: status === '待提交',
    detail: {
      project: getProjectLabel(app.project_id) || app.project_id || '—',
      applicationId: app.application_id,
      materialName: app.material_name || '—',
      materialType: app.material_type || '—',
      usePart: app.use_part || '',
      copyFromApplicationId: app.copy_from_application_id || '',
      summary: `${app.material_name || '—'} · ${status}`,
    },
    approvalFlow: [],
  }
  if (exist) Object.assign(exist, payload)
  else personalStarted.unshift(payload)
  return payload
}

export function seedBrandStartedFromApps(apps = []) {
  for (const app of apps) upsertBrandStarted(app)
}

function pushBrandDoneIfNeeded(app) {
  if (!app?.application_id) return
  const id = `done-brand-${app.application_id}`
  if (personalTodoStore.done.some((t) => t.id === id)) return
  if (app.status !== 'approved' && app.status !== 'rejected') return
  personalTodoStore.done.unshift({
    id,
    type: 'brand',
    sourceLabel: '品牌报审',
    category: '品牌报审',
    bizType: app.status === 'approved' ? '终审通过' : '审批驳回',
    processName: buildBrandProcessName(app.material_name),
    applicant: app.applicant_name || '施工方',
    dept: '总包项目部',
    applyTime: app.submit_time || '',
    handleTime: app.finish_time || '',
    handleLabel: app.status === 'approved' ? '审批通过' : '驳回',
    brandApplicationId: app.application_id,
    detail: {
      project: getProjectLabel(app.project_id) || app.project_id || '—',
      applicationId: app.application_id,
      materialName: app.material_name || '—',
      summary: `${app.material_name || '—'} · ${mapBrandStartedStatus(app.status)}`,
    },
    approvalFlow: [],
  })
}

export function seedBrandDoneFromApps(apps = []) {
  const approved = apps.filter((a) => a.status === 'approved').slice(0, 3)
  const rejected = apps.filter((a) => a.status === 'rejected').slice(0, 3)
  ;[...approved, ...rejected].forEach((app) => pushBrandDoneIfNeeded(app))
}

/** —— 样板管理：个人中心待办（模块 approve 路由已 redirect 至个人中心） —— */
let sampleTodoSeq = 20

function removeOpenSampleTodos(bizType, applicationId, { onlyNode } = {}) {
  for (let i = personalTodoStore.todos.length - 1; i >= 0; i -= 1) {
    const t = personalTodoStore.todos[i]
    if (t.type !== 'sample') continue
    if (t.sampleBizType !== bizType || t.sampleApplicationId !== applicationId) continue
    if (onlyNode && t.sampleNode !== onlyNode) continue
    personalTodoStore.todos.splice(i, 1)
  }
}

function buildSampleTodo(payload) {
  const node = payload.sampleNode === 'pm' ? 'pm' : 'supervisor'
  const isPm = node === 'pm'
  const isMaterial = payload.bizType === 'material'
  const isProcess = payload.bizType === 'process'
  const bizLabel = isMaterial ? '材料设备定样' : '工序样板'
  sampleTodoSeq += 1

  const supervisorFlow = isProcess
    ? [
        {
          title: '施工提交',
          time: payload.applyTime || '',
          user: payload.applicantName || '施工',
          remark: '直接提交',
          status: 'done',
        },
        {
          title: '监理审批（终审）',
          time: '',
          user: '当前用户',
          remark: '待审批',
          status: 'current',
        },
      ]
    : [
        {
          title: '施工提交',
          time: payload.applyTime || '',
          user: payload.applicantName || '施工',
          remark: '直接提交',
          status: 'done',
        },
        {
          title: '监理审批',
          time: '',
          user: '当前用户',
          remark: '待审批',
          status: 'current',
        },
        {
          title: '项目经理终审',
          time: '',
          user: '项目经理',
          remark: '待流转',
          status: 'pending',
        },
      ]

  return {
    id: `todo-sample-${sampleTodoSeq}`,
    type: 'sample',
    sourceLabel: '样板管理',
    category: '样板管理',
    bizType: bizLabel,
    sampleBizType: payload.bizType,
    sampleApplicationId: payload.applicationId,
    sampleNode: node,
    processName: buildSampleProcessName(bizLabel, payload.title),
    applicant: payload.applicantName || '当前用户',
    dept: payload.dept || '总包项目部',
    applyTime: payload.applyTime || '',
    detail: {
      project: payload.projectLabel || payload.projectId || '—',
      applicationId: payload.applicationId,
      bizType: bizLabel,
      title: payload.title || '—',
      usePart: payload.usePart || '—',
      unitName: payload.unitName || '',
      sampleDate: payload.sampleDate || '',
      spec: payload.spec || '',
      brandName: payload.brandName || '',
      manufacturer: payload.manufacturer || payload.supplier || '',
      brandLedgerId: payload.brandLedgerId || '',
      ledgerMaterialName: payload.ledgerMaterialName || '',
      brandLedgerLabel: payload.brandLedgerLabel || '',
      currentNode: isPm ? '待项目经理审' : isProcess ? '待监理审（终审）' : '待监理审',
      status: 'in_approval',
      briefing: payload.briefing || '',
      indicatorDesc: payload.indicatorDesc || payload.briefing || '',
      supplier: payload.manufacturer || payload.supplier || '',
      materialType: payload.materialType || '',
      material_type: payload.material_type || '',
      effectImages: payload.effectImages || [],
      approvalFiles: payload.approvalFiles || [],
      certificateFiles: payload.certificateFiles || [],
      remark: payload.remark || '',
      copyFromApplicationId: payload.copyFromApplicationId || '',
    },
    approvalFlow: isPm
      ? [
          {
            title: '施工提交',
            time: payload.applyTime || '',
            user: payload.applicantName || '施工',
            remark: '直接提交',
            status: 'done',
          },
          {
            title: '监理审批',
            time: payload.supervisorTime || '',
            user: payload.supervisorName || '监理',
            remark: '同意',
            status: 'done',
          },
          {
            title: '项目经理终审',
            time: '',
            user: '当前用户',
            remark: '待审批',
            status: 'current',
          },
        ]
      : supervisorFlow,
  }
}

export function createSampleSupervisorTodo(payload) {
  if (!payload?.applicationId || !payload?.bizType) return null
  removeOpenSampleTodos(payload.bizType, payload.applicationId)
  const row = buildSampleTodo({ ...payload, sampleNode: 'supervisor' })
  personalTodoStore.todos.unshift(row)
  return row
}

export function createSamplePmTodo(payload) {
  if (!payload?.applicationId || !payload?.bizType) return null
  // 监理节点已办结：清掉该单监理待办，再挂项目经理待办
  removeOpenSampleTodos(payload.bizType, payload.applicationId, { onlyNode: 'supervisor' })
  removeOpenSampleTodos(payload.bizType, payload.applicationId, { onlyNode: 'pm' })
  const row = buildSampleTodo({ ...payload, sampleNode: 'pm' })
  personalTodoStore.todos.unshift(row)
  return row
}

export function discardSampleTodos(bizType, applicationId) {
  if (!bizType || !applicationId) return
  removeOpenSampleTodos(bizType, applicationId)
}

function mapSampleStartedStatus(status) {
  if (status === 'in_approval' || status === 'pending') return '审批中'
  if (status === 'approved') return '已通过'
  if (status === 'rejected') return '已驳回'
  return status || '—'
}

export function upsertSampleStarted(bizType, app) {
  if (!app?.application_id || !bizType) return null
  const bizLabel = bizType === 'process' ? '工序样板' : '材料设备定样'
  const title = bizType === 'process' ? app.process_name : app.sample_name || app.material_name
  const exist = personalStarted.find(
    (item) =>
      item.type === 'sample' &&
      item.sampleBizType === bizType &&
      item.sampleApplicationId === app.application_id,
  )
  const status = mapSampleStartedStatus(app.status)
  const payload = {
    id: exist?.id || `start-sample-${bizType}-${app.application_id}`,
    type: 'sample',
    sourceLabel: '样板管理',
    category: '样板管理',
    bizType: bizLabel,
    sampleBizType: bizType,
    sampleApplicationId: app.application_id,
    processName: buildSampleProcessName(bizLabel, title),
    status,
    applicant: app.applicant_name || '当前用户',
    dept: '总包项目部',
    applyTime: app.submit_time || '',
    endTime: status === '已通过' || status === '已驳回' ? app.finish_time || '' : '',
    detail: {
      project: getProjectLabel(app.project_id) || app.project_id || '—',
      applicationId: app.application_id,
      bizType: bizLabel,
      title: title || '—',
      copyFromApplicationId: app.copy_from_application_id || '',
      summary: `${title || '—'} · ${status}`,
    },
    approvalFlow: [],
  }
  if (exist) Object.assign(exist, payload)
  else personalStarted.unshift(payload)
  return payload
}

export function seedSampleStartedFromApps(materials = [], processes = []) {
  for (const app of materials) upsertSampleStarted('material', app)
  for (const app of processes) upsertSampleStarted('process', app)
}

function pushSampleDoneIfNeeded(bizType, app) {
  if (!app?.application_id) return
  if (app.status !== 'approved' && app.status !== 'rejected') return
  const id = `done-sample-${bizType}-${app.application_id}`
  if (personalTodoStore.done.some((t) => t.id === id)) return
  const bizLabel = bizType === 'process' ? '工序样板' : '材料设备定样'
  const title = bizType === 'process' ? app.process_name : app.sample_name || app.material_name
  personalTodoStore.done.unshift({
    id,
    type: 'sample',
    sourceLabel: '样板管理',
    category: '样板管理',
    bizType: bizLabel,
    sampleBizType: bizType,
    sampleApplicationId: app.application_id,
    processName: buildSampleProcessName(bizLabel, title),
    applicant: app.applicant_name || '施工方',
    dept: '总包项目部',
    applyTime: app.submit_time || '',
    handleTime: app.finish_time || '',
    handleLabel: app.status === 'approved' ? '审批通过' : '驳回',
    detail: {
      project: getProjectLabel(app.project_id) || app.project_id || '—',
      applicationId: app.application_id,
      title: title || '—',
      summary: `${title || '—'} · ${mapSampleStartedStatus(app.status)}`,
    },
    approvalFlow: [],
  })
}

export function seedSampleDoneFromApps(materials = [], processes = []) {
  materials
    .filter((a) => a.status === 'approved' || a.status === 'rejected')
    .slice(0, 4)
    .forEach((app) => pushSampleDoneIfNeeded('material', app))
  processes
    .filter((a) => a.status === 'approved' || a.status === 'rejected')
    .slice(0, 4)
    .forEach((app) => pushSampleDoneIfNeeded('process', app))
}

/**
 * 模块审批办理后：将该单对应节点未办待办移入已办（双入口同步）
 */
export function finishSampleOpenTodos(bizType, applicationId, node, handleLabel) {
  if (!bizType || !applicationId) return
  const ids = personalTodoStore.todos
    .filter(
      (t) =>
        t.type === 'sample' &&
        t.sampleBizType === bizType &&
        t.sampleApplicationId === applicationId &&
        (!node || t.sampleNode === node),
    )
    .map((t) => t.id)
  ids.forEach((id) => finishPersonalTodo(id, handleLabel))
}

/** —— 材料进场：仅个人中心监理待办 —— */
let matEntryTodoSeq = 30

function removeOpenMatEntryTodos(entryId) {
  for (let i = personalTodoStore.todos.length - 1; i >= 0; i -= 1) {
    const t = personalTodoStore.todos[i]
    if (t.type !== 'mat_entry' && t.type !== 'eq_entry') continue
    const linkedId = t.matEntryId || t.eqEntryId
    if (linkedId !== entryId) continue
    personalTodoStore.todos.splice(i, 1)
  }
}

function buildMatEntryTodo(payload) {
  matEntryTodoSeq += 1
  const isEq = payload.entryType === 'equipment'
  const itemName = isEq
    ? payload.equipmentName || payload.materialName || '—'
    : payload.materialName || '—'
  return {
    id: `todo-mat-${matEntryTodoSeq}`,
    type: 'mat_entry',
    sourceLabel: '材料设备进场',
    category: '材料设备进场',
    bizType: '进场审批',
    matEntryId: payload.entryId,
    entryType: payload.entryType || 'material',
    processName: buildMatEntryProcessName(itemName),
    applicant: payload.applicantName || '当前用户',
    dept: payload.dept || '总包项目部',
    applyTime: payload.applyTime || '',
    detail: {
      project: payload.projectLabel || payload.projectId || '—',
      entryId: payload.entryId,
      entryType: payload.entryType || 'material',
      materialName: payload.materialName || '—',
      equipmentName: payload.equipmentName || payload.materialName || '—',
      brandName: payload.brandName || '—',
      sampleId: payload.sampleId || '—',
      quantity: payload.quantity || '—',
      currentNode: '监理审批',
      copyFromEntryNo: payload.copyFromEntryNo || '',
    },
    approvalFlow: [
      {
        title: '施工提交进场',
        time: payload.applyTime || '',
        user: payload.applicantName || '施工',
        remark: '直接提交，进入监理审批',
        status: 'done',
      },
      {
        title: '监理审批',
        time: '',
        user: payload.supervisorName || '当前用户',
        remark: '待审批',
        status: 'current',
      },
    ],
  }
}

export function createMatEntrySupervisorTodo(payload) {
  if (!payload?.entryId) return null
  removeOpenMatEntryTodos(payload.entryId)
  const row = buildMatEntryTodo(payload)
  personalTodoStore.todos.unshift(row)
  return row
}

export function discardMatEntryTodos(entryId) {
  if (!entryId) return
  removeOpenMatEntryTodos(entryId)
}

function mapMatStartedStatus(status) {
  if (status === 'reviewing') return '审批中'
  if (status === 'approved') return '已通过'
  if (status === 'rejected') return '已驳回'
  return status || '—'
}

export function upsertMatEntryStarted(entry) {
  if (!entry?.entry_no) return null
  const isEq = entry.entry_type === 'equipment'
  const itemName = isEq ? entry.equipment_name || entry.material_name : entry.material_name
  const exist = personalStarted.find(
    (item) => item.type === 'mat_entry' && item.matEntryId === entry.entry_no,
  )
  const status = mapMatStartedStatus(entry.status)
  const payload = {
    id: exist?.id || `start-mat-${entry.entry_no}`,
    type: 'mat_entry',
    sourceLabel: '材料设备进场',
    category: '材料设备进场',
    bizType: '进场报审',
    matEntryId: entry.entry_no,
    entryType: entry.entry_type || 'material',
    processName: buildMatEntryProcessName(itemName),
    status,
    applicant: entry.applicant_name || '当前用户',
    dept: '总包项目部',
    applyTime: entry.submit_time || '',
    endTime: status === '已通过' || status === '已驳回' ? entry.finish_time || '' : '',
    detail: {
      project: getProjectLabel(entry.project_id) || entry.project_id || '—',
      entryId: entry.entry_no,
      materialName: itemName || '—',
      brandName: entry.brand_name || '—',
      copyFromEntryNo: entry.copy_from_entry_no || '',
      summary: `${itemName || '—'} · ${status}`,
    },
    approvalFlow: [],
  }
  if (exist) Object.assign(exist, payload)
  else personalStarted.unshift(payload)
  return payload
}

export function seedMatEntryStartedFromEntries(entries = []) {
  for (const entry of entries) upsertMatEntryStarted(entry)
}

function pushMatDoneIfNeeded(entry) {
  if (!entry?.entry_no) return
  if (entry.status !== 'approved' && entry.status !== 'rejected') return
  const id = `done-mat-${entry.entry_no}`
  if (personalTodoStore.done.some((t) => t.id === id)) return
  const isEq = entry.entry_type === 'equipment'
  const itemName = isEq ? entry.equipment_name || entry.material_name : entry.material_name
  personalTodoStore.done.unshift({
    id,
    type: 'mat_entry',
    sourceLabel: '材料设备进场',
    category: '材料设备进场',
    bizType: '进场审批',
    matEntryId: entry.entry_no,
    processName: buildMatEntryProcessName(itemName),
    applicant: entry.applicant_name || '施工方',
    dept: '总包项目部',
    applyTime: entry.submit_time || '',
    handleTime: entry.finish_time || '',
    handleLabel: entry.status === 'approved' ? '审批通过' : '驳回',
    detail: {
      project: getProjectLabel(entry.project_id) || entry.project_id || '—',
      entryId: entry.entry_no,
      materialName: itemName || '—',
      summary: `${itemName || '—'} · ${mapMatStartedStatus(entry.status)}`,
    },
    approvalFlow: [],
  })
}

export function seedMatEntryDoneFromEntries(entries = []) {
  entries
    .filter((e) => e.status === 'approved' || e.status === 'rejected')
    .slice(0, 6)
    .forEach((entry) => pushMatDoneIfNeeded(entry))
}

/** @deprecated 统一走 mat_entry 待办；保留兼容转调 */
export function createEqEntrySupervisorTodo(payload) {
  return createMatEntrySupervisorTodo({ ...payload, entryType: 'equipment' })
}

/** @deprecated 统一走 mat_entry 待办；保留兼容转调 */
export function discardEqEntryTodos(entryId) {
  discardMatEntryTodos(entryId)
}

/** —— 工程作业申报：仅个人中心监理待办 —— */
let engineeringWorkTodoSeq = 40

function summarizeEngineeringWorkLabel(row) {
  const works = Array.isArray(row?.works) && row.works.length
    ? row.works
    : row?.snapshot
      ? [row.snapshot]
      : []
  if (!works.length) return '危险作业'
  const cats = [...new Set(works.map((w) => w.dangerWorkCategory).filter(Boolean))]
  if (cats.length <= 1) {
    const cat = cats[0] || '危险作业'
    const area = works[0]?.workArea || ''
    return area ? `${cat}·${area}` : cat
  }
  return `${cats[0]}等${works.length}项`
}

export function buildEngineeringWorkProcessName(category, workArea) {
  const label = [category, workArea].filter(Boolean).join('·') || '危险作业'
  return `工程作业申报·${clipProcessBizLabel(label, 30)}`
}

function removeOpenEngineeringWorkTodos(applicationId) {
  for (let i = personalTodoStore.todos.length - 1; i >= 0; i -= 1) {
    const t = personalTodoStore.todos[i]
    if (t.type !== 'engineering_work') continue
    if (t.engineeringWorkId !== applicationId) continue
    personalTodoStore.todos.splice(i, 1)
  }
}

function mapEngineeringWorkStartedStatus(status) {
  if (status === 'reviewing') return '审批中'
  if (status === 'approved') return '已通过'
  if (status === 'rejected') return '已驳回'
  return status || '--'
}

function buildEngineeringWorkTodo(payload) {
  engineeringWorkTodoSeq += 1
  return {
    id: `todo-ew-${engineeringWorkTodoSeq}`,
    type: 'engineering_work',
    sourceLabel: '工程作业申报',
    category: '工程作业申报',
    bizType: '监理审批',
    engineeringWorkId: payload.applicationId,
    processName: buildEngineeringWorkProcessName(payload.category, payload.workArea),
    applicant: payload.applicantName || '施工',
    dept: '总包项目部',
    applyTime: payload.applyTime || '',
    detail: {
      project: payload.projectLabel || payload.projectId || '--',
      bizNo: payload.bizNo,
      applicationId: payload.applicationId,
      category: payload.category || '--',
      workArea: payload.workArea || '--',
      currentNode: '监理审批',
      copyFromBizNo: payload.copyFromBizNo || '',
    },
    approvalFlow: [
      {
        title: '施工提交',
        time: payload.applyTime || '',
        user: payload.applicantName || '施工',
        remark: '提交工程作业申报，进入监理审批',
        status: 'done',
      },
      {
        title: '监理审批',
        time: '',
        user: payload.supervisorName || '当前用户',
        remark: '待办理',
        status: 'current',
      },
    ],
  }
}

export function createEngineeringWorkSupervisorTodo(payload) {
  if (!payload?.applicationId) return null
  removeOpenEngineeringWorkTodos(payload.applicationId)
  const row = buildEngineeringWorkTodo(payload)
  personalTodoStore.todos.unshift(row)
  return row
}

let riskControlTodoSeq = 80

export function removeOpenRiskControlTodos(controlId) {
  for (let i = personalTodoStore.todos.length - 1; i >= 0; i -= 1) {
    const t = personalTodoStore.todos[i]
    if (t.type !== 'risk_control') continue
    if (t.riskControlId !== controlId) continue
    personalTodoStore.todos.splice(i, 1)
  }
}

export function createRiskControlSupervisorTodo(payload) {
  if (!payload?.controlId) return null
  removeOpenRiskControlTodos(payload.controlId)
  riskControlTodoSeq += 1
  const row = {
    id: `todo-risk-${riskControlTodoSeq}`,
    type: 'risk_control',
    sourceLabel: '风险管理',
    category: '风险管控审批',
    bizType: '监理审批',
    riskControlId: payload.controlId,
    processName: `风险辨识·${payload.riskPoint || '风险点'}`,
    applicant: payload.applicantName || '项目安全员',
    dept: '项目部',
    applyTime: payload.applyTime || '',
    detail: {
      project: payload.projectLabel || payload.projectId || '--',
      controlId: payload.controlId,
      riskPoint: payload.riskPoint || '--',
      currentNode: '监理审批',
    },
    approvalFlow: [
      {
        title: '项目提交',
        time: payload.applyTime || '',
        user: payload.applicantName || '项目安全员',
        remark: '提交风险辨识，进入监理审批',
        status: 'done',
      },
      {
        title: '监理审批',
        time: '',
        user: payload.supervisorName || '当前用户',
        remark: '待办理',
        status: 'current',
      },
    ],
  }
  personalTodoStore.todos.unshift(row)
  return row
}

export function discardEngineeringWorkTodos(applicationId) {
  if (!applicationId) return
  removeOpenEngineeringWorkTodos(applicationId)
}

export function upsertEngineeringWorkStarted(row) {
  if (!row?.id) return null
  const exist = personalStarted.find(
    (item) => item.type === 'engineering_work' && item.engineeringWorkId === row.id,
  )
  const status = mapEngineeringWorkStartedStatus(row.status)
  const label = summarizeEngineeringWorkLabel(row)
  const payload = {
    id: exist?.id || `start-ew-${row.id}`,
    type: 'engineering_work',
    sourceLabel: '工程作业申报',
    category: '工程作业申报',
    bizType: '工程作业申报',
    engineeringWorkId: row.id,
    processName: buildEngineeringWorkProcessName(label, ''),
    status,
    applicant: row.applicant_name || '当前用户',
    dept: '总包项目部',
    applyTime: row.submit_time || '',
    endTime: status === '已通过' || status === '已驳回' ? row.finish_time || '' : '',
    detail: {
      project: getProjectLabel(row.project_id) || row.project_id || '--',
      bizNo: row.biz_no,
      applicationId: row.id,
      category: label,
      workArea: '--',
      copyFromBizNo: row.copy_from_biz_no || '',
      summary: `${label} · ${status}`,
    },
    approvalFlow: [],
  }
  if (exist) Object.assign(exist, payload)
  else personalStarted.unshift(payload)
  return payload
}

export function seedEngineeringWorkStartedFromList(list = []) {
  for (const row of list) upsertEngineeringWorkStarted(row)
}

function pushEngineeringWorkDoneIfNeeded(row) {
  if (!row?.id) return
  if (row.status !== 'approved' && row.status !== 'rejected') return
  const id = `done-ew-${row.id}`
  if (personalTodoStore.done.some((t) => t.id === id)) return
  const label = summarizeEngineeringWorkLabel(row)
  personalTodoStore.done.unshift({
    id,
    type: 'engineering_work',
    sourceLabel: '工程作业申报',
    category: '工程作业申报',
    bizType: '监理审批',
    engineeringWorkId: row.id,
    processName: buildEngineeringWorkProcessName(label, ''),
    applicant: row.applicant_name || '施工方',
    dept: '总包项目部',
    applyTime: row.submit_time || '',
    handleTime: row.finish_time || '',
    handleLabel: row.status === 'approved' ? '审批通过' : '驳回',
    detail: {
      project: getProjectLabel(row.project_id) || row.project_id || '--',
      bizNo: row.biz_no,
      applicationId: row.id,
      category: label,
      summary: `${label} · ${mapEngineeringWorkStartedStatus(row.status)}`,
    },
    approvalFlow: [],
  })
}

export function seedEngineeringWorkDoneFromList(list = []) {
  list
    .filter((row) => row.status === 'approved' || row.status === 'rejected')
    .slice(0, 6)
    .forEach((row) => pushEngineeringWorkDoneIfNeeded(row))
}

/** —— 实模一致验收：仅个人中心待办（监理 → 指挥部项目经理） —— */
let asbuiltTodoSeq = 50

/** 项目经理终审环节：待办/落库统一 `hq_pm`；可读兼容旧种子 `pm` */
export function isAsbuiltPmNode(node) {
  return node === 'hq_pm' || node === 'pm'
}

function matchesAsbuiltOnlyNode(todoNode, onlyNode) {
  if (!onlyNode) return true
  if (todoNode === onlyNode) return true
  return onlyNode === 'hq_pm' && todoNode === 'pm'
}

function removeOpenAsbuiltTodos(acceptanceId, { onlyNode } = {}) {
  for (let i = personalTodoStore.todos.length - 1; i >= 0; i -= 1) {
    const t = personalTodoStore.todos[i]
    if (t.type !== 'asbuilt' || t.asbuiltAcceptanceId !== acceptanceId) continue
    if (!matchesAsbuiltOnlyNode(t.asbuiltNode, onlyNode)) continue
    personalTodoStore.todos.splice(i, 1)
  }
}

function buildAsbuiltTodo(payload) {
  const isPm = isAsbuiltPmNode(payload.asbuiltNode)
  const node = isPm ? 'hq_pm' : 'supervisor'
  asbuiltTodoSeq += 1
  return {
    id: `todo-asbuilt-${asbuiltTodoSeq}`,
    type: 'asbuilt',
    sourceLabel: '实模一致验收',
    category: '实模一致验收',
    bizType: isPm ? '项目经理终审' : '监理审批',
    asbuiltAcceptanceId: payload.acceptanceId,
    asbuiltNode: node,
    processName: buildAsbuiltProcessName(payload.title || ''),
    applicant: payload.applicantName || '当前用户',
    dept: payload.dept || '总包项目部',
    applyTime: payload.applyTime || '',
    detail: {
      project: payload.projectLabel || payload.projectId || '—',
      acceptanceId: payload.acceptanceId,
      bizNo: payload.bizNo || '—',
      title: payload.title || '—',
      remark: payload.remark || '',
      nodePaths: payload.nodePaths || '—',
      reportNames: payload.reportNames || '—',
      currentNode: isPm ? '待项目经理终审' : '待监理审',
      supervisorTime: payload.supervisorTime || '',
      supervisorName: payload.supervisorName || '',
      copyFromId: payload.copyFromId || '',
      copyFromBizNo: payload.copyFromBizNo || '',
    },
    approvalFlow: isPm
      ? [
          {
            title: '施工提交',
            time: payload.applyTime || '',
            user: payload.applicantName || '施工方',
            remark: '已提交',
            status: 'done',
          },
          {
            title: '监理审批',
            time: payload.supervisorTime || '',
            user: payload.supervisorName || '监理',
            remark: '已通过',
            status: 'done',
          },
          {
            title: '指挥部项目经理终审',
            time: '',
            user: '',
            remark: '待办理',
            status: 'current',
          },
        ]
      : [
          {
            title: '施工提交',
            time: payload.applyTime || '',
            user: payload.applicantName || '施工方',
            remark: '已提交',
            status: 'done',
          },
          {
            title: '监理审批',
            time: '',
            user: '',
            remark: '待办理',
            status: 'current',
          },
          {
            title: '指挥部项目经理终审',
            time: '',
            user: '',
            remark: '待流转',
            status: 'pending',
          },
        ],
  }
}

export function createAsbuiltSupervisorTodo(payload) {
  if (!payload?.acceptanceId) return null
  const exist = personalTodoStore.todos.find(
    (t) =>
      t.type === 'asbuilt' &&
      t.asbuiltAcceptanceId === payload.acceptanceId &&
      t.asbuiltNode === 'supervisor',
  )
  if (exist) return exist
  removeOpenAsbuiltTodos(payload.acceptanceId)
  const row = buildAsbuiltTodo({ ...payload, asbuiltNode: 'supervisor' })
  personalTodoStore.todos.unshift(row)
  return row
}

export function createAsbuiltPmTodo(payload) {
  if (!payload?.acceptanceId) return null
  const exist = personalTodoStore.todos.find(
    (t) =>
      t.type === 'asbuilt' &&
      t.asbuiltAcceptanceId === payload.acceptanceId &&
      isAsbuiltPmNode(t.asbuiltNode),
  )
  if (exist) return exist
  removeOpenAsbuiltTodos(payload.acceptanceId, { onlyNode: 'supervisor' })
  removeOpenAsbuiltTodos(payload.acceptanceId, { onlyNode: 'hq_pm' })
  const row = buildAsbuiltTodo({ ...payload, asbuiltNode: 'hq_pm' })
  personalTodoStore.todos.unshift(row)
  return row
}

export function discardAsbuiltTodos(acceptanceId) {
  if (!acceptanceId) return
  removeOpenAsbuiltTodos(acceptanceId)
}

export function finishAsbuiltOpenTodos(acceptanceId, handleLabel) {
  if (!acceptanceId) return
  const ids = personalTodoStore.todos
    .filter((t) => t.type === 'asbuilt' && t.asbuiltAcceptanceId === acceptanceId)
    .map((t) => t.id)
  ids.forEach((id) => finishPersonalTodo(id, handleLabel))
}

function mapAsbuiltStartedStatus(status) {
  if (status === 'pending_approval') return '审批中'
  if (status === 'approved') return '已通过'
  if (status === 'rejected') return '已驳回'
  return status || '—'
}

export function upsertAsbuiltStarted(row) {
  if (!row?.id) return null
  const exist = personalStarted.find(
    (item) => item.type === 'asbuilt' && item.asbuiltAcceptanceId === row.id,
  )
  const status = mapAsbuiltStartedStatus(row.status)
  const payload = {
    id: exist?.id || `start-asbuilt-${row.id}`,
    type: 'asbuilt',
    sourceLabel: '实模一致验收',
    category: '实模一致验收',
    bizType: '实模一致验收',
    processName: buildAsbuiltProcessName(row.title),
    status,
    applicant: row.submitter_name || '当前用户',
    dept: '总包项目部',
    applyTime: row.submitted_at || '',
    endTime: status === '已通过' || status === '已驳回' ? row.updated_at || '' : '',
    asbuiltAcceptanceId: row.id,
    detail: {
      project: getProjectLabel(row.project_id) || row.project_id || '—',
      acceptanceId: row.id,
      bizNo: row.biz_no || '—',
      title: row.title || '—',
      copyFromId: row.copy_from_id || '',
      copyFromBizNo: row.copy_from_biz_no || '',
      summary: `${row.title || '—'} · ${status}`,
    },
    approvalFlow: [],
  }
  if (exist) Object.assign(exist, payload)
  else personalStarted.unshift(payload)
  return payload
}

export function seedAsbuiltStartedFromList(list = []) {
  for (const row of list) upsertAsbuiltStarted(row)
}

function pushAsbuiltDoneIfNeeded(row) {
  if (!row?.id) return
  if (row.status !== 'approved' && row.status !== 'rejected') return
  const id = `done-asbuilt-${row.id}`
  if (personalTodoStore.done.some((t) => t.id === id)) return
  personalTodoStore.done.unshift({
    id,
    type: 'asbuilt',
    sourceLabel: '实模一致验收',
    category: '实模一致验收',
    bizType: row.status === 'approved' ? '终审通过' : '审批驳回',
    processName: buildAsbuiltProcessName(row.title),
    applicant: row.submitter_name || '施工方',
    dept: '总包项目部',
    applyTime: row.submitted_at || '',
    handleTime: row.updated_at || '',
    handleLabel: row.status === 'approved' ? '审批通过' : '驳回',
    asbuiltAcceptanceId: row.id,
    detail: {
      project: getProjectLabel(row.project_id) || row.project_id || '—',
      acceptanceId: row.id,
      bizNo: row.biz_no || '—',
      title: row.title || '—',
      summary: `${row.title || '—'} · ${mapAsbuiltStartedStatus(row.status)}`,
    },
    approvalFlow: [],
  })
}

export function seedAsbuiltDoneFromList(list = []) {
  list
    .filter((r) => r.status === 'approved' || r.status === 'rejected')
    .slice(0, 6)
    .forEach((row) => pushAsbuiltDoneIfNeeded(row))
}

/** 通知信息（人员预警已迁出至预警中心） */
export const personalNotices = reactive([
  {
    id: 'nt-qm-1',
    module: '质量验评',
    title: '检验批验收待办提醒',
    content: '您有检验批验收审批待办：YS-2026-001 三层梁板钢筋，项目：T2航站区配套，请到「我的待办」处理。',
    time: '2026-07-15 10:35:00',
    readStatus: '未读',
  },
  {
    id: 'nt-qm-2',
    module: '质量验评',
    title: '验收驳回提醒',
    content: '验收单 YS-2026-003 柱钢筋机械连接已驳回并存档，可在列表「重新申报」复制建新单。',
    time: '2026-07-12 17:05:00',
    readStatus: '未读',
  },
  {
    id: 'nt-1',
    module: '待办通知',
    title: '流程待办企业微信通知',
    content: '您有一条检验批验收审批待办，项目：T2航站区配套，请及时处理。2026-07-18 09:32',
    time: '2026-07-18 09:32:20',
    readStatus: '已读',
  },
  {
    id: 'nt-brand-1',
    module: '品牌报审',
    title: '品牌报审待办提醒',
    content: '您有品牌报审待办：防水卷材（PP-2026-002）待监理审、钢筋（PP-2026-003）待项目经理终审，请及时处理。',
    time: '2026-07-20 11:05:00',
    readStatus: '未读',
  },
  {
    id: 'nt-2',
    module: '环境监测',
    title: '环境告警',
    content: 'T2主体施工区扬尘瞬时值超标，请现场复核并落实降尘措施。',
    time: '2026-07-17 16:18:07',
    readStatus: '未读',
  },
  {
    id: 'nt-3',
    module: '质量验评',
    title: '验收计划逾期提醒',
    content: '计划 YS-2026-003 计划完成日期已过，请关注执行进度。',
    time: '2026-07-16 10:05:33',
    readStatus: '已读',
  },
  {
    id: 'nt-4',
    module: '巡检管理',
    title: '隐患整改到期提醒',
    content: '隐患单 YH-2026-021 整改期限将至，请督促责任单位闭环。',
    time: '2026-07-15 08:40:11',
    readStatus: '未读',
  },
  {
    id: 'nt-5',
    module: '系统通知',
    title: '系统维护公告',
    content: '本周六 02:00-04:00 进行系统例行维护，期间部分功能可能短暂不可用。',
    time: '2026-07-14 18:00:00',
    readStatus: '已读',
  },
])
// ===== 分级预警推送 → 通知信息（用户 2026-11-02：推一次留档，仅查看）=====
let alertPushNoticesGenerated = false

/** 消息正文模板：XXX项目，XX设备触发XX预警，XX指标当前值X，阈值X，请及时处理 */
function buildAlertPushContent({ projectName, deviceName, alertType, indicatorName, currentValue, threshold, unit }) {
  const u = unit ? String(unit) : ''
  const value = currentValue === undefined || currentValue === null || currentValue === '' ? '--' : currentValue
  const limit = threshold === undefined || threshold === null || threshold === '' ? '--' : threshold
  return `${projectName || '—'}，${deviceName || '—'}触发${alertType || '预警'}，${indicatorName || '监测指标'}当前值${value}${u}，阈值${limit}${u}，请及时处理`
}

/** 生成分级推送通知（只生成「推送工程指挥部=是」的等级；每个模块最多 5 条；同一进程内只生成一次） */
export function ensureAlertPushNotices() {
  if (alertPushNoticesGenerated) return
  alertPushNoticesGenerated = true
  const rules = getAlertPushRules() || []
  const ruleByLevel = new Map(rules.map((r) => [r.alertLevel, r]))
  const pushTime = nowStr()
  const added = []

  // 机械设备预警（未处置优先）
  const machineRows = (machineAlerts.value || [])
    .filter((a) => a.status !== '已处置')
    .sort((a, b) => String(b.alertTime).localeCompare(String(a.alertTime)))
    .slice(0, 5)
  for (const a of machineRows) {
    const rule = ruleByLevel.get(a.level)
    if (!rule || rule.pushToHq !== '是') continue
    added.push({
      id: `nt-push-machine-${a.id}`,
      module: '机械设备监管',
      title: `${a.level}提醒`,
      content: buildAlertPushContent({
        projectName: a.project,
        deviceName: a.deviceName,
        alertType: a.alertType,
        indicatorName: a.indicatorName,
        currentValue: a.currentValue,
        threshold: a.threshold,
        unit: a.unit,
      }),
      time: pushTime,
      readStatus: '未读',
    })
  }

  // 危大监测预警（跨项目、三类工程）
  const projectIds = [...new Set(projectTree.flatMap((g) => (g.children?.length ? g.children.map((c) => c.id) : [g.id])))]
  const majorPool = []
  for (const pid of projectIds) for (const type of ['pit', 'subway', 'formwork']) {
    for (const r of getAlertRecords(pid, type, {})) {
      if (r.status !== '未处置') continue
      majorPool.push(r)
    }
  }
  majorPool.sort((a, b) => String(b.time).localeCompare(String(a.time)))
  for (const r of majorPool.slice(0, 5)) {
    const rule = ruleByLevel.get(r.level)
    if (!rule || rule.pushToHq !== '是') continue
    added.push({
      id: `nt-push-major-${r.id}`,
      module: '危大工程监测',
      title: `${r.level}提醒`,
      content: buildAlertPushContent({
        projectName: findProjectById(r.projectId)?.projectName || "",
        deviceName: r.deviceName,
        alertType: r.alertType,
        indicatorName: r.indicatorName,
        currentValue: r.currentValue,
        threshold: r.threshold,
        unit: r.unit,
      }),
      time: pushTime,
      readStatus: '未读',
    })
  }

  if (added.length) personalNotices.unshift(...added)
}

let riskNoticeSeq = 1

/** 审批通过后，把管控措施推送给管控责任人、实施责任人（同一人只推一条） */
export function pushRiskControlMeasureNotices({ controlId, riskSourceNo, riskPoint, controlMeasure, receivers = [] }) {
  const seen = new Set()
  receivers.forEach((item) => {
    const key = item?.id || item?.name
    if (!key || seen.has(key)) return
    seen.add(key)
    riskNoticeSeq += 1
    personalNotices.unshift({
      id: `nt-risk-${controlId}-${key}-${riskNoticeSeq}`,
      module: '风险管理',
      title: '管控措施推送',
      content: `${item.name || '责任人'}：风险源 ${riskSourceNo || riskPoint || '--'} 已审批通过。管控措施：${controlMeasure || '--'}`,
      time: nowStr(),
      readStatus: '未读',
      receiverId: item.id || '',
    })
  })
}

/** 巡检/整改逾期提醒：同一批逾期数据只生成一次，避免重复提醒。 */
export const inspectionOverdueReminders = reactive([])
const inspectionReminderKeys = new Set()

function isInspectionOverdue(item, doneStatuses = []) {
  if (!item?.deadline || doneStatuses.includes(item.status)) return false
  return new Date(item.deadline) < new Date(INSPECTION_DEMO_TODAY)
}

function buildInspectionReminder(type, rows) {
  if (!rows.length) return null
  const freshRows = rows.filter((row) => !inspectionReminderKeys.has(`${type}:${row.id}`))
  if (!freshRows.length) return null
  const keys = freshRows.map((row) => `${type}:${row.id}`)
  keys.forEach((key) => inspectionReminderKeys.add(key))
  const sample = freshRows.slice(0, 3).map((row) =>
    type === 'task' ? `${row.taskNo}（${row.project}）` : `${row.rectifyNo}（${row.project}）`,
  )
  const more = freshRows.length > sample.length ? `等${freshRows.length}项` : ''
  return {
    id: `inspection-overdue-${type}-${inspectionOverdueReminders.length + 1}`,
    module: '巡检管理',
    title: type === 'task' ? '巡检逾期提醒' : '整改逾期提醒',
    content: `${type === 'task' ? '巡检任务' : '隐患整改'}新增逾期${freshRows.length}项：${sample.join('、')}${more}，请及时处理。`,
    time: nowStr(),
    readStatus: '未读',
    reminderKey: keys.join(','),
  }
}

export function ensureInspectionOverdueReminders() {
  const overdueTasks = mobileInspectionTasks.filter((item) => isInspectionOverdue(item, ['已完成']))
  const overdueRectifications = listInspectionHazards().filter((item) => isInspectionRectificationOverdue(item) === true)
  for (const [type, rows] of [
    ['task', overdueTasks],
    ['rectify', overdueRectifications],
  ]) {
    const reminder = buildInspectionReminder(type, rows)
    if (!reminder) continue
    personalNotices.unshift(reminder)
    inspectionOverdueReminders.unshift(reminder)
  }
  return inspectionOverdueReminders
}

/**
 * —— 分包单位报审：个人中心待办 / 发起 / 抄送 ——
 */
let subcontractorTodoSeq = 100

function removeOpenSubcontractorTodos(applicationId, { onlyNode } = {}) {
  for (let i = personalTodoStore.todos.length - 1; i >= 0; i -= 1) {
    const t = personalTodoStore.todos[i]
    if (t.type !== 'subcontractor') continue
    if (t.subcontractorApplicationId !== applicationId) continue
    if (onlyNode && t.subcontractorNode !== onlyNode) continue
    personalTodoStore.todos.splice(i, 1)
  }
}

function buildSubcontractorTodo(row, nodeKey) {
  const node = SUBCONTRACTOR_APPROVAL_NODES.find((item) => item.key === nodeKey)
  if (!node) return null
  subcontractorTodoSeq += 1
  return {
    id: `todo-sc-${subcontractorTodoSeq}`,
    type: 'subcontractor',
    sourceLabel: '分包报审',
    category: '分包报审',
    bizType: node.title,
    subcontractorApplicationId: row.id,
    subcontractorNode: nodeKey,
    processName: buildSubcontractorProcessName(row.name),
    applicant: row.submitter || '施工单位',
    dept: '施工单位',
    applyTime: row.submitTime || row.updatedAt || '',
    detail: {
      project: row.projectName,
      applicationId: row.id,
      unitName: row.name,
      unitType: row.unitType,
      currentNode: node.title,
      projectLeaderContact: row.projectLeaderContact,
      safetyManagerContact: row.safetyManagerContact,
      safetyLicenseNo: row.safetyLicense?.licenseNo || '',
      rejectedFromId: row.rejectedFromId || '',
    },
    approvalFlow: (row.approvalFlow || []).map((step) => ({ ...step })),
  }
}

function upsertSubcontractorStarted(row) {
  const exist = personalStarted.find(
    (item) => item.type === 'subcontractor' && item.subcontractorApplicationId === row.id,
  )
  const payload = {
    id: exist?.id || `start-sc-${row.id}`,
    type: 'subcontractor',
    sourceLabel: '分包报审',
    category: '分包报审',
    bizType: '分包单位报审',
    processName: buildSubcontractorProcessName(row.name),
    status: row.status,
    applicant: row.submitter || '当前用户',
    dept: '施工单位',
    applyTime: row.submitTime || row.createdAt || '',
    endTime: row.status === '已通过' || row.status === '已驳回' ? row.updatedAt : '',
    subcontractorApplicationId: row.id,
    detail: {
      project: row.projectName,
      unitName: row.name,
      unitType: row.unitType,
      rejectedFromId: row.rejectedFromId || '',
      summary: `${row.unitType} · ${row.name}`,
    },
    approvalFlow: (row.approvalFlow || []).map((step) => ({ ...step })),
  }
  if (exist) Object.assign(exist, payload)
  else personalStarted.unshift(payload)
}

function pushSubcontractorCc(row) {
  const exist = personalCc.find(
    (item) => item.type === 'subcontractor' && item.subcontractorApplicationId === row.id,
  )
  if (exist) return exist
  const item = {
    id: `cc-sc-${row.id}`,
    type: 'subcontractor',
    sourceLabel: '分包报审',
    category: '分包报审',
    bizType: '抄送知悉',
    processName: buildSubcontractorProcessName(row.name),
    projectName: row.projectName,
    applicant: row.submitter || '施工单位',
    dept: '施工单位',
    readStatus: '未读',
    applyTime: row.submitTime || '',
    endTime: row.updatedAt || '',
    subcontractorApplicationId: row.id,
    detail: {
      project: row.projectName,
      unitName: row.name,
      unitType: row.unitType,
      summary: `分包单位「${row.name}」报审已通过，抄送${
        row.approvers?.ccUserName || '相关人员'
      }知悉。`,
    },
    approvalFlow: (row.approvalFlow || []).map((step) => ({ ...step })),
  }
  personalCc.unshift(item)
  return item
}

export function discardSubcontractorTodos(applicationId) {
  removeOpenSubcontractorTodos(applicationId)
}

/** 提交报审后生成首个审批待办 */
export function createSubcontractorApprovalTodo(applicationId) {
  const row = findSubcontractorApplication(applicationId)
  if (!row) return null
  removeOpenSubcontractorTodos(applicationId)
  upsertSubcontractorStarted(row)
  const nodeKey = row.currentNodeKey || 'pm'
  const todo = buildSubcontractorTodo(row, nodeKey)
  if (!todo) return null
  personalTodoStore.todos.unshift(todo)
  return todo
}

/** 个人中心办理分包报审 */
export function handleSubcontractorTodo(todoId, { action, opinion } = {}) {
  const todo = findPersonalTodo(todoId)
  if (!todo || todo.type !== 'subcontractor') return { ok: false, msg: '待办不存在' }
  const applicationId = todo.subcontractorApplicationId
  const r = approveSubcontractorApplication(applicationId, { action, opinion })
  if (!r.ok) return r

  const row = findSubcontractorApplication(applicationId)
  if (row) upsertSubcontractorStarted(row)

  if (r.finished && !r.rejected && r.needCc && row) {
    pushSubcontractorCc(row)
  }
  if (!r.finished && r.nextNodeKey && row) {
    const nextTodo = buildSubcontractorTodo(row, r.nextNodeKey)
    if (nextTodo) personalTodoStore.todos.unshift(nextTodo)
  }
  return { ok: true, ...r }
}

/** 为审批中单据补待办（列表页挂载时调用） */
export function seedOpenSubcontractorTodosFromStore(list = []) {
  for (const row of list) {
    upsertSubcontractorStarted(row)
    if (!isSubcontractorInApproval(row.status) || !row.currentNodeKey) continue
    const exists = personalTodoStore.todos.some(
      (t) => t.type === 'subcontractor' && t.subcontractorApplicationId === row.id,
    )
    if (exists) continue
    const todo = buildSubcontractorTodo(row, row.currentNodeKey)
    if (todo) personalTodoStore.todos.unshift(todo)
  }
}

function pushSubcontractorDoneIfNeeded(row) {
  if (!row?.id) return
  if (row.status !== '已通过' && row.status !== '已驳回') return
  const id = `done-sc-${row.id}`
  if (personalTodoStore.done.some((t) => t.id === id)) return
  personalTodoStore.done.unshift({
    id,
    type: 'subcontractor',
    sourceLabel: '分包报审',
    category: '分包报审',
    bizType: row.status === '已通过' ? '审批通过' : '审批驳回',
    processName: buildSubcontractorProcessName(row.name),
    applicant: row.submitter || '施工单位',
    dept: '施工单位',
    applyTime: row.submitTime || '',
    handleTime: row.updatedAt || '',
    handleLabel: row.status === '已通过' ? '审批通过' : '驳回',
    subcontractorApplicationId: row.id,
    detail: {
      project: row.projectName,
      unitName: row.name,
      unitType: row.unitType,
      summary: `${row.unitType} · ${row.name} · ${row.status}`,
    },
    approvalFlow: (row.approvalFlow || []).map((step) => ({ ...step })),
  })
}

export function seedSubcontractorDoneFromList(list = []) {
  list
    .filter((r) => r.status === '已通过' || r.status === '已驳回')
    .slice(0, 6)
    .forEach((row) => pushSubcontractorDoneIfNeeded(row))
}

// 模块加载时补种审批中分包报审待办（避免必须先打开列表页）
seedOpenSubcontractorTodosFromStore(subcontractorList)
seedSubcontractorDoneFromList(subcontractorList)

/**
 * 劳务移动端个人中心：流程中心与 Web 个人中心同源（personalTodoStore 等）
 */
export function listLaborPersonalTodos() {
  return personalTodoStore.todos.filter(row => canExecuteInspectionStep(row.detail, row.expectedWorkflowStage))
}

export function listLaborPersonalDone() {
  return personalTodoStore.done.filter(row => inspectionHistoryVisible(row, 'done'))
}

export function deletedInspectionProcess(row) {
  if (!['inspection', 'inspection_rectification_cc'].includes(row?.type) || !row.rectifyId) return null
  const record = getMobileRectification(row.rectifyId)
  return record?.deletion ? record : null
}

function inspectionHistoryVisible(row, tab) {
  const record = deletedInspectionProcess(row)
  if (row.voidProcess && tab === 'done' && row.detail?.voidRequest?.approverId) {
    return isInspectionVoidApprover(row.detail)
  }
  if (!record) return true
  if (tab === 'started') return isInspectionRecordInitiator(record)
  return tab === 'done' && row.voidProcess && isInspectionVoidApprover(row.detail)
}

export function listLaborPersonalNotices(context = { account: webLoginAccount.value }) {
  ensureAlertPushNotices()
  if (!SHOW_HAZARD_SAMPLING) return personalNotices.filter(notice => notice.module !== SAMPLING_NOTICE_MODULE)
  return [...listSamplingTaskNotices(context), ...personalNotices]
}

/** 通知信息批量已读 */
export function markPersonalNoticesRead(ids = []) {
  const set = new Set((ids || []).map(String))
  let n = updateSamplingNoticeStatus(set, 'read')
  for (const row of personalNotices) {
    if (!set.has(String(row.id))) continue
    if (row.readStatus === '未读') {
      row.readStatus = '已读'
      n += 1
    }
  }
  return n
}

export function listLaborPersonalStarted() {
  return personalStarted.filter(row => {
    if (row.liveInspectionWorkflow && row.rectifyId && !row.detail?.workflowExample) {
      return isInspectionRecordInitiator(getMobileRectification(row.rectifyId))
    }
    return inspectionHistoryVisible(row, 'started')
  })
}

export function listLaborPersonalCc() {
  return personalCc.filter(row => inspectionHistoryVisible(row, 'cc') && (
    row.type !== 'inspection_rectification_cc'
    || isInspectionCopyExample(row.detail)
    || isInspectionCopyRecipient(row.recipient, row.detail?.projectId || row.detail?.project_id)
  ))
}
/** 质量验评：个人中心待办（提交报验 / 一级通过后推进） */
let qmInspectTodoSeq = 100

function removeOpenQmInspectTodos(taskId, { onlyLevel } = {}) {
  if (!taskId) return
  for (let i = personalTodoStore.todos.length - 1; i >= 0; i -= 1) {
    const t = personalTodoStore.todos[i]
    if (t.type !== 'qm_inspect' || t.qmTaskId !== taskId) continue
    if (onlyLevel != null && Number(t.qmFlowLevel) !== Number(onlyLevel)) continue
    personalTodoStore.todos.splice(i, 1)
  }
}

function resolveQmApprovePath(task) {
  const tt = Number(task?.task_type)
  if (tt === 6) return '/qm/inspect/special/approve'
  if (tt === 7) return '/qm/inspect/complete/approve'
  if (tt === 5) return '/qm/inspect/unit/approve'
  if (tt === 2) return '/qm/inspect/part/approve'
  if (tt === 4) return '/qm/inspect/division/approve'
  return '/qm/inspect/batch/approve'
}

function buildQmInspectTodo(task, flowNode, { applicantName = '施工方', projectLabel = '' } = {}) {
  const level = Number(flowNode?.level) || 1
  const typeLabel = ({
    1: '检验批验收',
    2: '分项工程验收',
    3: '子分部工程验收',
    4: '分部工程验收',
    5: '单位工程验收',
    6: '专项验收',
    7: '竣工验收',
    8: '子单位工程验收',
  })[Number(task.task_type)] || '质量验评'
  const who = (flowNode?.approver_names && flowNode.approver_names[0]) || '审批人'
  const submitTime = task.submit_time || ''
  qmInspectTodoSeq += 1
  return {
    id: `todo-qm-dyn-${task.id}-L${level}-${qmInspectTodoSeq}`,
    type: 'qm_inspect',
    sourceLabel: '质量验评',
    category: '质量验评',
    bizType: typeLabel,
    processName: buildQmInspectProcessName(
      typeLabel,
      task.node_name || task.task_name || task.task_no || task.id,
    ),
    applicant: applicantName,
    dept: '总包项目部',
    applyTime: submitTime,
    qmTaskId: task.id,
    qmFlowLevel: level,
    qmFlowLabel: flowNode?.label || '审批',
    approvePath: resolveQmApprovePath(task),
    detail: {
      project: projectLabel || task.project_id || '',
      taskNo: task.task_no || '',
      nodeName: flowNode?.label || '',
      specialty: task.specialty || '',
      summary: `请办理「${flowNode?.label || '审批'}」（${who}）。`,
    },
    approvalFlow: [
      {
        title: '施工报验',
        time: submitTime,
        user: applicantName,
        remark: '提交报验',
        status: 'done',
      },
      {
        title: flowNode?.label || '审批',
        time: '',
        user: who,
        remark: '待审批',
        status: 'current',
      },
    ],
  }
}

/** 提交报验：生成当前级（通常监理）待办 */
export function createQmInspectTodo(task, flowNode, opts = {}) {
  if (!task?.id || !flowNode) return null
  removeOpenQmInspectTodos(task.id)
  const row = buildQmInspectTodo(task, flowNode, opts)
  personalTodoStore.todos.unshift(row)
  return row
}

/** 一级通过后：生成下一级待办 */
export function createQmInspectNextTodo(task, flowNode, opts = {}) {
  if (!task?.id || !flowNode) return null
  removeOpenQmInspectTodos(task.id)
  const row = buildQmInspectTodo(task, flowNode, opts)
  personalTodoStore.todos.unshift(row)
  return row
}

/** 驳回/办结：清掉该任务未办验评待办 */
export function discardQmInspectTodos(taskId) {
  removeOpenQmInspectTodos(taskId)
}

/** 工程作业申报种子：延后加载，避免与本文件循环依赖 */
queueMicrotask(() => {
  import('./engineeringWork.js')
})

// 与既有单据同步解耦，避免存储模块反向依赖个人中心。
queueMicrotask(() => installDispatchTaskPersonalCenter(personalTodoStore))

/** 新产生的巡检整改单按实际节点同步个人中心，不影响其他业务待办。 */
function syncInspectionWorkflowTodo(record, handledStep = null) {
  for (const event of rectificationCopyEvents(record)) {
    for (const recipient of event.recipients) {
      const key = event.key === 'issue' ? record.id : 'completion-' + record.id
      const id = 'inspection-rectification-cc-' + key + '-' + recipient
      let copied = personalCc.find(item => item.id === id)
      if (!copied) {
        copied = { id, type: 'inspection_rectification_cc', sourceLabel: '巡检管理', category: '巡检管理', bizType: '整改单抄送', rectifyId: record.id, recipient, readStatus: '未读', applyTime: event.date }
        personalCc.unshift(copied)
      }
      Object.assign(copied, {
        processName: event.title + ' · ' + record.rectifyNo,
        projectName: record.project,
        applicant: record.inspector || record.applicant,
        detail: record,
      })
    }
  }
  const related = personalTodoStore.todos.filter(item => item.rectifyId === record.id && (item.liveInspectionWorkflow || handledStep?.voidRequest))
  for (const item of related) {
    if (handledStep?.assignment || handledStep?.voidRequest || item.expectedWorkflowStage === 'voidApproval') {
      personalTodoStore.todos.splice(personalTodoStore.todos.indexOf(item), 1)
      continue
    }
    item.detail = JSON.parse(JSON.stringify(record))
    item.approvalFlow = workflowApprovalRecords(record)
    const outcome = record.isRejected ? '不通过，退回整改' : handledStep?.label
    finishPersonalTodo(item.id, outcome || '已流转')
  }
  const step = currentWorkflowStep(record)
  if (record.exampleHidden) return
  const detail = JSON.parse(JSON.stringify({
    ...record, voidRequest: undefined, workflowHistory: (record.workflowHistory || []).filter(log => !isVoidWorkflowLog(log)),
  }))
  const voidRequests = inspectionVoidRequests(record)
  const processName = record.deletion || voidRequests.length
    ? ['隐患整改', record.rectifyNo].filter(Boolean).join(' · ')
    : record.rectifyProcessName && record.rectifyProcessName !== '整改单作废审批'
      ? record.rectifyProcessName
      : `隐患整改·${record.hazard}`
  const base = {
    type: 'inspection', sourceLabel: '巡检管理', category: '巡检管理', rectifyId: record.id,
    liveInspectionWorkflow: true, processName, applicant: record.inspector || record.applicant,
    dept: record.project, applyTime: record.registeredAt || record.applyDate,
  }
  const flow = workflowApprovalRecords(record)
  if (step && step.key !== 'voidApproval') {
    personalTodoStore.todos.unshift({
      ...base, detail, approvalFlow: flow, processName: rectificationProcessName(record, step.key),
      id: `inspection-live-${record.id}-${record.workflowHistory?.length || 0}`,
      bizType: step.biz, inspectionBizType: step.biz, expectedWorkflowStage: step.key, assignee: step.actor,
    })
  }
  upsertInspectionProcess(personalStarted, 'inspection-started-' + record.id, {
    ...base, detail, approvalFlow: flow,
    inspectionBizType: step && step.key !== 'voidApproval' ? step.biz : '整改',
    status: record.status === '已作废' ? '已作废' : step ? '审批中' : '已通过',
    endTime: record.closeDate || '',
  })
  syncInspectionVoidProcesses(record, base, detail, voidRequests)
}
registerInspectionWorkflowListener(syncInspectionWorkflowTodo)

function upsertInspectionProcess(list, id, fields) {
  const row = list.find(item => item.id === id)
  if (row) Object.assign(row, fields)
  else list.unshift({ id, ...fields })
}

function syncInspectionVoidProcesses(record, base, recordDetail, requests) {
  for (const [index, request] of requests.entries()) {
    const sequence = index + 1
    const suffix = sequence === 1 ? record.id : record.id + '-' + sequence
    const status = { pending: '审批中', approved: '已通过', rejected: '已驳回' }[request.status]
    const item = {
      ...base, voidProcess: true, voidSequence: sequence,
      processName: ['整改单作废审批', record.rectifyNo].filter(Boolean).join(' · '),
      inspectionBizType: '作废审批', bizType: '作废审批',
      applicant: request.applicant, applyTime: request.requestedAt,
      status, endTime: request.decidedAt || '',
      assignee: request.approver || currentWorkflowStep(record)?.actor,
      detail: {
        // 作废申请页也要能看到整改单本身：沿用整单详情，再叠加本次作废申请。
        ...recordDetail,
        rectifyNo: record.rectifyNo, project: record.project, projectId: record.projectId,
        inspectionCategory: record.inspectionCategory, hazardLevel: record.hazardLevel,
        voidDemoScope: record.voidDemoScope, workflowExample: record.workflowExample,
        currentNode: request.status === 'pending' ? '作废审批' : '已关闭',
        status: record.status, voidRequest: request,
      },
      approvalFlow: workflowApprovalRecords(record, request),
    }
    upsertInspectionProcess(personalStarted, 'inspection-void-started-' + suffix, item)
    if (request.status === 'pending') {
      personalTodoStore.todos.unshift({
        ...item, id: `inspection-live-${record.id}-${record.workflowHistory?.length || 0}`,
        expectedWorkflowStage: 'voidApproval',
      })
    } else {
      upsertInspectionProcess(personalTodoStore.done, 'inspection-void-done-' + suffix, {
        ...item, handleTime: request.decidedAt,
        handleLabel: request.status === 'approved' ? '作废审批通过' : '作废审批不通过',
      })
    }
  }
}


/** 进入或搜索原型示例时补齐可办理节点，避免热更新期间投影遗漏。 */
export function ensurePersonalInspectionExamples() {
  ensureInspectionVoidDemo('hq')
  for (const record of ensureInspectionWorkflowExamples()) {
    const stage = currentWorkflowStep(record)?.key
    if (!personalTodoStore.todos.some(item => item.liveInspectionWorkflow && item.rectifyId === record.id && item.expectedWorkflowStage === stage)) syncInspectionWorkflowTodo(record)
  }
}

/** 巡检任务与两端共用同一任务身份，完成后同步待办、已办与发起记录。 */
function syncInspectionTaskTodo(task) {
  if (task.source !== '任务下发') return
  const completed = task.status === '已完成'
  const detail = JSON.parse(JSON.stringify({ ...task, inspectionResult: task.result || '', inspectionDate: task.inspectionDate || task.inspDate || '' }))
  const base = {
    type: 'inspection', sourceLabel: '巡检管理', category: '巡检管理',
    inspectionBizType: '巡检', bizType: '巡检', inspectionTaskId: task.id,
    businessNo: task.taskNo, processName: `巡检任务·${task.taskName || task.taskNo}`,
    applicant: task.createdBy || '系统', assignee: task.executor || task.inspector,
    dept: task.project, applyTime: task.createdAt || '', detail,
    approvalFlow: [{ title: '巡检任务执行', user: task.executor || task.inspector, time: completed ? task.submittedAt || '' : '', remark: completed ? '巡检已完成' : '', status: completed ? 'done' : 'current' }],
  }
  const pending = personalTodoStore.todos.find(item => item.inspectionTaskId === task.id && item.inspectionBizType === '巡检')
  if (pending) {
    Object.assign(pending, base)
    if (completed) finishPersonalTodo(pending.id, '完成巡检')
  } else if (!completed) {
    personalTodoStore.todos.unshift({ ...base, id: `inspection-task-${task.id}` })
  }
  let started = personalStarted.find(item => item.inspectionTaskId === task.id && item.inspectionBizType === '巡检')
  if (!started) { started = { id: `inspection-task-started-${task.id}` }; personalStarted.unshift(started) }
  Object.assign(started, base, { status: completed ? '已通过' : '审批中', endTime: completed ? task.submittedAt || '' : '' })
}
registerInspectionTaskListener(syncInspectionTaskTodo)
const personalInspectionTaskExampleIds = new Set(['mt-001', 'mt-demo-000-1', 'mt-demo-000-2'])
for (const task of mobileInspectionTasks) {
  if (!inspectionSeedTaskIds.has(task.id) || (task.status !== '已完成' && personalInspectionTaskExampleIds.has(task.id))) {
    syncInspectionTaskTodo(task)
  }
}

// 待办、已办、发起各保留各类节点示例；已办使用独立的已完成快照。
for (const record of mobileRectificationRecords.filter(item =>
  item.workflowExample || item.voidRequest || (item.inspectionTaskId && !item.legacyWorkflowExample)
  || item.workflowHistory?.some(log => log.actorId),
)) {
  syncInspectionWorkflowTodo(record)
  if (!record.workflowExample || record.exampleHidden) continue
  const steps = workflowSteps(record)
  const step = currentWorkflowStep(record)
  if (!step || step.key === 'voidApproval') continue
  const completed = JSON.parse(JSON.stringify(record))
  completed.id = 'inspection-completed-snapshot-' + record.id
  const date = String(record.applyDate || record.issuedAt).slice(0, 10)
  const comment = {
    rectify: '已按整改要求完成现场处理，整改照片和复测资料已提交。',
    contractorAcceptance: '施工单位项目经理已核验整改资料及现场情况，验收通过。',
    review: '监理已现场复查整改结果，复查通过。',
    directorAcceptance: '项目总监已核验监理复核资料及现场整改情况，验收通过。',
    approval: '整改资料及前序验收结论齐全，项目经理验收通过。',
    departmentConfirmation: '项目部长已确认整改和验收结果，同意关闭整改单。',
  }[step.key]
  completed[step.date] = date
  completed[step.note] = comment
  const result = '通过'
  if (step.result) completed[step.result] = result
  if (step.key === 'rectify') {
    completed.rectificationPhotos = ['整改完成现场.jpg', '复测记录.jpg']
    completed.submitDate = date
  }
  completed.workflowHistory.push({ stage: step.key, label: step.label, actor: step.actor, date, comment, result })
  const next = steps[steps.findIndex(item => item.key === step.key) + 1]
  completed.status = next?.status || '已关闭'
  completed.currentNode = next?.label || '流程结束'
  completed.closeDate = next ? '' : date
  personalTodoStore.done.push({
    id: 'inspection-example-done-' + record.id + '-' + step.key,
    type: 'inspection', sourceLabel: '巡检管理', category: '巡检管理',
    bizType: step.biz, inspectionBizType: step.biz, rectifyId: completed.id,
    sourceRectifyId: record.id, inspectionCompletedExample: true,
    processName: rectificationProcessName(record, step.key),
    applicant: record.inspector, assignee: step.actor, dept: record.project,
    applyTime: record.issuedAt || record.registeredAt, handleTime: date, handleLabel: step.label + '已处理', endTime: completed.closeDate,
    detail: completed, approvalFlow: workflowApprovalRecords(completed),
  })
}
