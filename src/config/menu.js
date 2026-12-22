import { SHOW_HAZARD_SAMPLING } from './hazardSamplingVisibility.js'
import { resolveQmInspectHandleRedirect } from '../mock/personalCenter.js'
import { PHASE1_MENU_GROUPS, PHASE1_CATALOGS } from './phase1Menu.js'

/**
 * 菜单配置 —— 唯一数据源（单文件）
 *
 * 侧栏菜单 / 路由 / 角色授权树 全部从这里派生，不再散落多个文件。
 *
 * 约定：
 * - 每个菜单项自带 `levels`：'both' | 'hq'(仅指挥部) | 'project'(仅项目部)，两级各自过滤、互不干扰。
 * - 同一项可在两级分别配置 `labelByLevel`（名称）与 `sortByLevel`（排序）。
 * - `key` 在同一层级内唯一；指挥部与项目部**不同 path**（L11 已拆：指挥部 `/hq/...` 前缀，项目部保留原 path）。
 * - L11 已拆 path 对：`/hq/machine-supervise/ledger`↔`/machine-supervise/ledger`、`/hq/machine-supervise/alert-record`↔`/machine-supervise/alert-record`、
 *   `/hq/major-hazard/alert-record`↔`/major-hazard/alert-record`、`/hq/qm/sample/ledger`↔`/qm/sample/ledger`。
 * - 等价 path 双向 redirect 见 `src/router/hqLevelPathRedirect.js`（含 `?from=hq` 台账下钻例外）。
 * - 侧栏高亮以 `meta.sidebarKey` 为准。
 * - `component` 为内容组件名（字符串）；`routeComponent` 仅在需要包装组件时使用（调度后台 / 视频监控）。
 * - 页面 import 全部集中在 `viewLoaders`。
 */

/** 层级标记 */
export const MENU_SCOPE_HQ = 'hq'
export const MENU_SCOPE_PROJECT = 'project'

/* ============================================================================
 * 1. 侧栏菜单树（唯一展示数据源）
 *    rawMenuTree 为二期原有菜单；export 的 menuTree 由 `buildFusedMenuTree`
 *    重排为「二期能力 + 一期系统跳转入口」融合结构（见 §1.5）。
 * ==========================================================================*/
const rawMenuTree = [
  { key: 'workbench', label: '工作台', icon: 'Monitor', path: '/workbench', name: 'Workbench', component: 'WorkbenchView', levels: 'both', preserveTabQuery: true },
  /** 建管 APP：顶层全屏壳（router/index.js），不进 AdminLayout；buildRoutes 跳过 /app */
  {
    key: 'jg-app',
    label: '建管APP',
    icon: 'Cellphone',
    path: '/app/login',
    name: 'JgAppEntry',
    component: 'AppLoginView',
    levels: 'project',
    description: '项目级建管 APP 演示入口（登录后进入底栏三 Tab）。',
  },

  /** 指挥部 · 安全看板 */
  {
    key: 'safety-board', label: '安全看板', icon: 'Safety', levels: 'hq',
    children: [
      { key: 'safety-dashboard', label: '巡检看板', icon: 'DataAnalysis', path: '/safety-inspection/dashboard', name: 'SafetyDashboard', component: 'SafetyDashboardView', levels: 'hq' },
      { key: 'major-hazard-dashboard', label: '危大工程看板', icon: 'DataAnalysis', path: '/major-hazard/dashboard', name: 'MajorHazardDashboard', component: 'HazardDashboardView', levels: 'hq', description: '指挥部汇总各项目危大辨识、在施管控、异常跟踪与过程完成情况。' },
      { key: 'video-monitor-stats', label: '视频监控统计', icon: 'DataAnalysis', path: '/video-monitor/stats', name: 'VideoMonitorStats', component: 'VideoMonitorStatsView', routeComponent: 'VideoMonitorPageView', levels: 'hq', description: '指挥部级视频监控统计。' },
      { key: 'video-monitor-offline-notify-hq', label: '监控离线通知', icon: 'Bell', path: '/hq/video-monitor/offline-notify', name: 'VideoMonitorOfflineNotifyHq', component: 'OfflineNotifyConfigView', routeComponent: 'VideoMonitorPageView', levels: 'hq', description: '指挥部层级配置视频离线分级通知规则与指挥部层级通知人员。' },
      { key: 'machine-entry-manage', label: '机械设备台账', icon: 'SuitcaseLine', path: '/hq/machine-supervise/ledger', name: 'MachineEntryManageHq', component: 'MachineryLedgerView', levels: 'hq' },
    ],
  },

  /** 指挥部 · AI 预警统计看板（自定义屏内 AI 图标） */
  { key: 'ai-alert-dashboard', label: 'AI 预警统计看板', icon: 'AI', path: '/ai-alert-dashboard', name: 'AiAlertDashboard', component: 'AiDashboardView', levels: 'hq' },

  /** 指挥部 · 质量看板 */
  {
    key: 'quality-board', label: '质量看板', icon: 'DataAnalysis', levels: 'hq',
    children: [
      { key: 'qm-dashboard', label: '质量验评看板', icon: 'DataLine', path: '/qm/inspect/dashboard', name: 'QmDashboard', component: 'QmDashboardView', levels: 'hq' },
      { key: 'brand-approval-stats', label: '品牌报审', icon: 'CollectionTag', path: '/qm/quality-board/brand-stats', name: 'BrandApprovalStats', component: 'BrandApprovalStatsView', levels: 'hq' },
      { key: 'sample-ledger', label: '样板台账', icon: 'Picture', path: '/hq/qm/sample/ledger', name: 'SampleLedgerHq', component: 'SampleLedgerView', levels: 'hq' },
      { key: 'mat-dashboard', label: '材料设备进场', icon: 'ShoppingBag', path: '/qm/mat/dashboard', name: 'MatDashboard', component: 'MatDashboardView', levels: 'hq' },
    ],
  },

  /** 智慧工地监管（两级共用，子项按 levels 区分） */
  {
    key: 'smart-site', label: '智慧工地监管', icon: 'Monitor', levels: 'both',
    children: [
      {
        key: 'labor', label: '人员实名制管理', icon: 'User', levels: 'both',
        children: [
          { key: 'labor-realname-stats', label: '实名制统计', icon: 'DataLine', path: '/labor/realname-stats', name: 'LaborRealNameStats', component: 'LaborRealNameStatsView', levels: 'hq', sortByLevel: { hq: 0 } },
          { key: 'labor-track-system', label: '人员轨迹系统', icon: 'Guide', path: '/labor/track-system', name: 'LaborTrackSystem', component: 'TrackSystemListView', levels: 'hq', trackKind: 'labor', sortByLevel: { hq: 1 } },
          { key: 'labor-warning-config', label: '实名制配置', icon: 'Tools', path: '/labor/warning-config', name: 'LaborWarningConfig', component: 'LaborWarningConfigView', levels: 'hq', sortByLevel: { hq: 2 } },
          { key: 'labor-blacklist', label: '劳务黑名单', icon: 'CircleClose', path: '/labor/blacklist', name: 'LaborBlacklist', component: 'LaborBlacklistView', levels: 'hq', sortByLevel: { hq: 3 } },
          { key: 'labor-dashboard', label: '人员实名制看板', icon: 'Compass', path: '/labor/dashboard', name: 'LaborDashboard', component: 'LaborDashboardView', levels: 'project', sortByLevel: { project: 2 } },
          { key: 'labor-realname', label: '人员实名制', icon: 'Document', path: '/labor/realname', name: 'RealNamePersonnel', component: 'RealNamePersonnelView', levels: 'project', sortByLevel: { project: 3 } },
          { key: 'labor-personnel-track', label: '人员轨迹', icon: 'Location', path: '/labor/personnel-track', name: 'LaborPersonnelTrack', component: 'LaborPersonnelTrackView', levels: 'project', sortByLevel: { project: 4 } },
          { key: 'labor-attendance-detail', label: '考勤明细', icon: 'Calendar', path: '/labor/attendance-detail', name: 'LaborAttendanceDetail', component: 'LaborAttendanceDetailView', levels: 'project', sortByLevel: { project: 5 } },
          { key: 'labor-warning-list', label: '预警清单', icon: 'Bell', path: '/labor/warning-list', name: 'LaborWarningList', component: 'LaborWarningListView', levels: 'project', sortByLevel: { project: 6 } },
          { key: 'labor-mobile-personal-center', label: '个人中心（移动端）', icon: 'Iphone', path: '/labor/mobile/personal-center', name: 'LaborMobilePersonalCenter', component: 'LaborMobilePersonalCenterView', levels: 'both', sortByLevel: { hq: 4, project: 7 } },
        ],
      },
      {
        key: 'vehicle', label: '车辆管理', icon: 'Van', levels: 'both',
        children: [
          { key: 'vehicle-dashboard', label: '车辆管理看板', icon: 'DataAnalysis', path: '/vehicle/dashboard', name: 'VehicleDashboard', component: 'VehicleDashboardView', levels: 'hq' },
          { key: 'vehicle-track-system', label: '车辆轨迹系统', icon: 'Compass', path: '/vehicle/track-system', name: 'VehicleTrackSystem', component: 'TrackSystemListView', levels: 'hq', trackKind: 'vehicle' },
          { key: 'vehicle-track-config', label: '车辆轨迹配置', icon: 'Operation', path: '/vehicle/track-config', name: 'VehicleTrackConfig', component: 'VehicleTrackConfigView', levels: 'hq' },
          { key: 'vehicle-access', label: '进出场记录', icon: 'Switch', path: '/vehicle/access', name: 'VehicleAccess', component: 'VehicleAccessView', levels: 'project' },
          { key: 'vehicle-track', label: '车辆轨迹监管', icon: 'Location', path: '/vehicle/track', name: 'VehicleTrack', component: 'VehicleTrackView', levels: 'project' },
        ],
      },
      {
        key: 'machine-supervise', label: '机械设备监管', icon: 'SetUp', levels: 'both',
        children: [
          { key: 'device-manage', label: '监测设备管理', icon: 'SetUp', path: '/machine-supervise/device', name: 'DeviceManage', component: 'DeviceManageView', levels: 'project' },
          { key: 'crane-monitor', label: '塔吊运行监管', icon: 'Rank', path: '/machine-supervise/crane', name: 'CraneMonitor', component: 'CraneMonitorView', levels: 'both' },
          { key: 'lift-monitor', label: '升降机监管', icon: 'Rank', path: '/machine-supervise/lift', name: 'LiftMonitor', component: 'LiftMonitorView', levels: 'both' },
          { key: 'pile-monitor', label: '桩基机械施工监管', icon: 'Place', path: '/machine-supervise/pile', name: 'PileMonitor', component: 'PileMonitorView', levels: 'both' },
          { key: 'composite-monitor', label: '复合地基机械施工监管', icon: 'SetUp', path: '/machine-supervise/composite', name: 'CompositeMonitor', component: 'CompositeMonitorView', levels: 'both' },
          { key: 'alert-record', label: '预警记录', icon: 'AlarmClock', path: '/machine-supervise/alert-record', name: 'AlertRecord', component: 'AlertRecordView', levels: 'project' },
          { key: 'alert-record', label: '机械设备预警', icon: 'Bell', path: '/hq/machine-supervise/alert-record', name: 'AlertRecordHq', component: 'AlertRecordView', levels: 'hq' },
        ],
      },
      {
        key: 'major-hazard', label: '危大工程监测', icon: 'Warning', levels: 'both',
        children: [
          { key: 'deep-foundation-pit', label: '深基坑安全监管', icon: 'Bottom', path: '/hq/major-hazard/deep-foundation-pit', name: 'DeepFoundationPitHq', component: 'DeepFoundationPitHqView', levels: 'hq' },
          { key: 'deep-foundation-pit', label: '深基坑监测台账', icon: 'Bottom', path: '/major-hazard/deep-foundation-pit', name: 'DeepFoundationPit', component: 'DeepFoundationPitView', levels: 'project' },
          { key: 'subway-protection', label: '地铁铁路安全监管', icon: 'Van', path: '/major-hazard/subway-protection', name: 'SubwayProtection', component: 'SubwayProtectionView', levels: 'both' },
          { key: 'high-formwork', label: '高支模变形监管', icon: 'School', path: '/major-hazard/high-formwork', name: 'HighFormwork', component: 'HighFormworkView', levels: 'both' },
          { key: 'hazard-manage', label: '监测区域管理', icon: 'MapLocation', path: '/major-hazard/hazard-manage', name: 'HazardManage', component: 'HazardManageView', levels: 'project' },
          { key: 'device-binding', label: '监测设备管理', icon: 'Link', path: '/major-hazard/device-binding', name: 'DeviceBinding', component: 'DeviceBindingView', levels: 'project' },
          { key: 'alert-record-major', label: '预警记录', icon: 'Bell', path: '/major-hazard/alert-record', name: 'AlertRecordMajor', component: 'AlertRecordMajorView', levels: 'project' },
          { key: 'alert-record-major', label: '危大监测预警', icon: 'Bell', path: '/hq/major-hazard/alert-record', name: 'AlertRecordMajorHq', component: 'AlertRecordMajorView', levels: 'hq' },
        ],
      },
      { key: 'alert-config', label: '预警配置', icon: 'Tools', path: '/machine-supervise/alert-config', name: 'AlertConfig', component: 'AlertConfigView', levels: 'project' },
      {
        key: 'video-monitor', label: '视频监控', icon: 'VideoCamera', levels: 'project',
        children: [
          { key: 'video-monitor-preview', label: '视频预览', icon: 'VideoPlay', path: '/video-monitor/preview', name: 'VideoMonitorPreview', component: 'VideoPreviewView', routeComponent: 'VideoMonitorPageView', levels: 'project', description: '项目级视频预览。' },
          { key: 'video-monitor-ledger', label: '设备台账', icon: 'Files', path: '/video-monitor/device-ledger', name: 'VideoMonitorLedger', component: 'DeviceLedgerView', routeComponent: 'VideoMonitorPageView', levels: 'project', description: '项目级设备台账。' },
          { key: 'video-monitor-group', label: '分组管理', icon: 'Folder', path: '/video-monitor/group', name: 'VideoMonitorGroup', component: 'DeviceGroupManageView', routeComponent: 'VideoMonitorPageView', levels: 'project', description: '项目级设备分组。' },
          { key: 'video-monitor-offline-notify', label: '离线通知配置', icon: 'Bell', path: '/video-monitor/offline-notify', name: 'VideoMonitorOfflineNotify', component: 'OfflineNotifyConfigView', routeComponent: 'VideoMonitorPageView', levels: 'project', description: '项目层级配置本项目视频离线分级通知规则与项目层级通知人员。' },
        ],
      },
    ],
  },

  /** 施工现场管理（两级共用） */
  {
    key: 'site-construction', label: '施工现场管理', icon: 'Position', levels: 'both',
    children: [
      {
        key: 'work-manage', label: '施工作业管理', labelByLevel: { hq: '施工作业管理', project: '施工作业申报' }, icon: 'Calendar', levels: 'both',
        children: [
          { key: 'major-hazard-daily-work', label: '每日施工作业', icon: 'Sunrise', path: '/major-hazard/daily-work', name: 'MajorHazardDailyWork', component: 'DailyWorkView', levels: 'both' },
          { key: 'major-work-register', label: '危大工程信息登记', icon: 'DocumentAdd', path: '/major-hazard/major-work', name: 'MajorWorkRegister', component: 'MajorWorkRegisterView', levels: 'both', description: '项目层级登记危大工程作业信息（管理单位、施工单位、危大工程作业类别、起止时间、三方现场安全监管人、风险管控措施），支持新增/编辑/删除与 Excel 导入导出；指挥部层级只读汇总。' },
          { key: 'engineering-work', label: '工程作业申报', icon: 'EditPen', path: '/site-construction/engineering-work', name: 'EngineeringWorkList', component: 'EngineeringWorkListView', levels: 'project' },
        ],
      },
      {
        key: 'risk-manage-group', label: '风险管理', icon: 'Compass', levels: 'project',
        children: [
          { key: 'risk-point-ledger', label: '风险点台账', icon: 'Notebook', path: '/site-construction/risk-point-ledger', name: 'RiskPointLedger', component: 'RiskPointLedgerView', levels: 'project' },
          { key: 'risk-point-control', label: '风险点申报', icon: 'Compass', path: '/site-construction/risk-point-control', name: 'RiskPointControl', component: 'RiskPointControlView', levels: 'project' },
          { key: 'risk-point-config', label: '风险配置库', icon: 'CollectionTag', path: '/site-construction/risk-point-config', name: 'RiskPointConfig', component: 'RiskPointConfigView', levels: 'project' },
          { key: 'airport-risk-source', label: '风险类型配置', icon: 'Memo', path: '/site-construction/airport-risk-source', name: 'AirportRiskSource', component: 'AirportRiskSourceView', levels: 'project' },
        ],
      },
      {
        key: 'major-hazard-management', label: '危大工程管理', icon: 'Warning', levels: 'project',
        children: [
          { key: 'major-hazard-dictionary', label: '危大字典配置', icon: 'Notebook', path: '/major-hazard/dictionary', name: 'MajorHazardDictionary', component: 'HazardDictionaryView', levels: 'project' },
          { key: 'major-hazard-identification', label: '危大辨识', icon: 'DocumentChecked', path: '/major-hazard/identification', name: 'MajorHazardIdentification', component: 'HazardIdentificationView', levels: 'project' },
          { key: 'major-hazard-list', label: '危大清单', icon: 'Notebook', path: '/major-hazard/hazard-list', name: 'MajorHazardList', component: 'HazardListView', levels: 'project' },
          { key: 'major-hazard-calendar', label: '危大工程日历', icon: 'Calendar', path: '/major-hazard/calendar', name: 'MajorHazardCalendar', component: 'HazardCalendarView', levels: 'project' },
          { key: 'mobile-major-hazard-list', label: '危大清单（移动端）', icon: 'Iphone', path: '/mobile/hazard', name: 'MobileHazardList', component: 'MobileHazardListView', levels: 'project' },
        ],
      },
      {
        key: 'safety-inspection', label: '巡检管理', icon: 'View', levels: 'both',
        children: [
          { key: 'safety-plan-copy-config', label: '人员配置', icon: 'Setting', path: '/safety-inspection/plan/copy-config', name: 'InspectionCopyConfig', component: 'InspectionCopyConfigView', levels: 'hq' },
          { key: 'safety-plan', label: '任务下发', icon: 'Position', path: '/safety-inspection/plan', name: 'InspectionPlan', component: 'InspectionPlanView', levels: 'hq' },
          { key: 'safety-check-items', label: '巡检检查项', icon: 'List', path: '/safety-inspection/check-items', name: 'SafetyCheckItems', component: 'SafetyCheckItemsView', levels: 'hq' },
          { key: 'inspection-hazard-category-config', label: '隐患类别配置', icon: 'Setting', path: '/safety-inspection/hazard-categories', name: 'InspectionHazardCategoryConfig', component: 'InspectionDictionaryView', levels: 'hq' },
          { key: 'safety-inspector-config', label: '人员配置', icon: 'User', path: '/safety-inspection/inspector-config', name: 'InspectionPersonConfig', component: 'InspectionPersonConfigView', levels: 'project' },
          { key: 'safety-task-manage', label: '巡检任务', icon: 'Tickets', path: '/safety-inspection/task', name: 'InspectionTaskManage', component: 'InspectionTaskManageView', levels: 'both' },
          { key: 'safety-hazard', label: '隐患清单', icon: 'Warning', path: '/safety-inspection/hazard', name: 'SafetyHazardList', component: 'SafetyHazardListView', levels: 'both' },
          { key: 'mobile-safety-inspection', label: '巡检管理(移动端)', icon: 'Cellphone', path: '/mobile/tasks', name: 'MobileTaskList', component: 'MobileTaskListView', levels: 'both' },
          { key: 'mobile-message-center', label: '消息中心(移动端)', icon: 'ChatLineRound', path: '/mobile/messages', name: 'MobileMessageCenter', component: 'MobileMessageCenterView', levels: 'both' },
          { key: 'mobile-rectify', label: '整改复查(移动端)', icon: 'RefreshRight', path: '/mobile/rectify', name: 'MobileRectifyList', component: 'MobileRectifyListView', levels: 'project' },
        ],
      },
      {
        key: 'machine-ledger', label: '机械设备台账', icon: 'Files', levels: 'project',
        children: [
          { key: 'machine-entry-manage', label: '登记进场设备', icon: 'Download', path: '/machine-supervise/ledger', name: 'MachineEntryManage', component: 'MachineryLedgerView', levels: 'project' },
          { key: 'machine-type-maintain', label: '机械类型维护', icon: 'Management', path: '/machine-supervise/machine-types', name: 'MachineTypeMaintain', component: 'MachineTypeMaintainView', levels: 'project' },
        ],
      },
    ],
  },

  /** 档案管理（指挥部：挂在施工现场管理后） */
  {
    key: 'qm-archive-mgmt', label: '档案管理', icon: 'FolderOpened', levels: 'hq',
    children: [
      { key: 'qm-archive-fill', label: '档案管理', icon: 'FolderChecked', path: '/qm/inspect/archive-jump', name: 'QmArchiveJump', component: 'QmArchiveJumpView', levels: 'hq', openInNewTab: true },
      // 省统表：本模块不维护，仅 SSO 跳转电子档案系统（与档案管理同页模拟）
      { key: 'qm-provincial-form', label: '省统表管理', icon: 'Document', path: '/qm/inspect/archive-jump', name: 'QmProvincialFormJump', component: 'QmArchiveJumpView', levels: 'hq', openInNewTab: true, query: { entry: 'provincial' } },
    ],
  },

  /**
   * 施工质量管控条目容器（仅项目层级）
   * 2026-10-27 用户要求：去掉「质量管控」分组菜单，其下 5 项（质量验评 / 品牌报审 / 样板管理 /
   * 材料设备进场 / 实模一致验收）提升为二级菜单；本节点不再作为侧栏分组渲染，仅作条目容器，
   * 由 buildFusedMenuTree 展开 children 挂到「质量管理」下。
   */
  {
    key: 'construction-quality', label: '施工质量管控', icon: 'TrophyBase', levels: 'project',
    children: [
      {
        key: 'quality-inspect', label: '质量验评', icon: 'Tickets', levels: 'project',
        children: [
          { key: 'qm-wbs-tree', label: '验评目录树', icon: 'Share', path: '/qm/inspect/tree', name: 'QmWbsTree', component: 'QmWbsTreeView', levels: 'project' },
          { key: 'qm-form-fill-deep', label: '实体工程验收', icon: 'EditPen', path: '/qm/inspect/form-fill-deep', name: 'QmFormFillDeep', component: 'QmFormFillDeepView', levels: 'project' },
          { key: 'qm-special-deep', label: '专项验收', icon: 'Position', path: '/qm/inspect/special-deep', name: 'QmSpecialDeep', component: 'QmSpecialDeepView', levels: 'project' },
          { key: 'qm-complete-deep', label: '竣工验收', icon: 'CircleCheck', path: '/qm/inspect/complete-deep', name: 'QmCompleteDeep', component: 'QmCompleteDeepView', levels: 'project' },
          { key: 'qm-node-archive-list', label: '节点档案清单', icon: 'Files', path: '/qm/inspect/node-archive-list', name: 'QmNodeArchiveList', component: 'QmNodeArchiveListView', levels: 'project' },
        ],
      },
      {
        key: 'brand-approval', label: '品牌报审', icon: 'CollectionTag', levels: 'project',
        children: [
          { key: 'brand-ledger', label: '品牌报审台账', icon: 'Notebook', path: '/qm/brand/ledger', name: 'BrandLedger', component: 'BrandLedgerView', levels: 'project' },
          { key: 'brand-application', label: '报审申请', icon: 'DocumentAdd', path: '/qm/brand/applications', name: 'BrandApplication', component: 'BrandApplicationListView', levels: 'project' },
        ],
      },
      {
        key: 'sample-mgmt', label: '样板管理', icon: 'Picture', levels: 'project',
        children: [
          { key: 'sample-ledger', label: '样板台账', icon: 'Picture', path: '/qm/sample/ledger', name: 'SampleLedger', component: 'SampleLedgerView', levels: 'project' },
          { key: 'sample-material-app', label: '定样审批', icon: 'CircleCheck', path: '/qm/sample/material/applications', name: 'SampleMaterialApp', component: 'SampleMaterialAppListView', levels: 'project' },
          { key: 'sample-process-app', label: '关键工序样板报审', icon: 'DocumentChecked', path: '/qm/sample/process/applications', name: 'SampleProcessApp', component: 'SampleProcessAppListView', levels: 'project' },
        ],
      },
      {
        key: 'mat-entry-mgmt', label: '材料设备进场', icon: 'ShoppingBag', levels: 'project',
        children: [
          { key: 'mat-ledger', label: '材料设备台账', icon: 'Memo', path: '/qm/mat/ledger', name: 'MatLedger', component: 'MatLedgerView', levels: 'project' },
          { key: 'mat-application', label: '进场申请', icon: 'Upload', path: '/qm/mat/applications', name: 'MatApplication', component: 'MatApplicationListView', levels: 'project' },
          { key: 'mat-exit', label: '退场登记', icon: 'ShoppingCart', path: '/qm/mat/exit', name: 'MatExit', component: 'MatExitView', levels: 'project' },
          { key: 'mobile-mat-entry', label: '进场申请（移动端）', icon: 'Iphone', path: '/mobile/mat/entry', name: 'MobileMatEntryList', component: 'MobileMatEntryListView', levels: 'project' },
          { key: 'mobile-mat-exit', label: '退场登记（移动端）', icon: 'Phone', path: '/mobile/mat/exit', name: 'MobileMatExit', component: 'MobileMatExitView', levels: 'project' },
        ],
      },
      { key: 'asbuilt-list', label: '实模一致验收', icon: 'Crop', path: '/qm/asbuilt/list', name: 'AsbuiltList', component: 'AsbuiltListView', levels: 'project' },
    ],
  },

  /** 档案管理（项目：挂在施工质量管控后） */
  {
    key: 'qm-archive-mgmt', label: '档案管理', icon: 'FolderOpened', levels: 'project',
    children: [
      { key: 'qm-archive-fill', label: '档案管理', icon: 'FolderChecked', path: '/qm/inspect/archive-jump', name: 'QmArchiveJump', component: 'QmArchiveJumpView', levels: 'project', openInNewTab: true },
      // 省统表：本模块不维护，仅 SSO 跳转电子档案系统（与档案管理同页模拟）
      { key: 'qm-provincial-form', label: '省统表管理', icon: 'Document', path: '/qm/inspect/archive-jump', name: 'QmProvincialFormJump', component: 'QmArchiveJumpView', levels: 'project', openInNewTab: true, query: { entry: 'provincial' } },
    ],
  },

  /** AI 应用（仅项目层级） */
  {
    key: 'ai-app', label: 'AI 应用', icon: 'Camera', levels: 'project',
    children: [
      { key: 'ai-alert-config', label: '预警配置', icon: 'Tools', path: '/ai-app/alert-config', name: 'AiAlertConfig', component: 'AiAlertConfigView', levels: 'project' },
      { key: 'ai-unsafe-behavior', label: '现场不安全行为检测', icon: 'CircleClose', path: '/ai-app/unsafe-behavior', name: 'AiUnsafeBehavior', component: 'AiUnsafeBehaviorView', levels: 'project' },
      { key: 'ai-hazard-event', label: '现场隐患事件检测', icon: 'Lightning', path: '/ai-app/hazard-event', name: 'AiHazardEvent', component: 'AiHazardEventView', levels: 'project' },
      { key: 'ai-fence-intrusion', label: '围栏入侵及破坏检测', icon: 'Lock', path: '/ai-app/fence-intrusion', name: 'AiFenceIntrusion', component: 'AiFenceIntrusionView', levels: 'project' },
      { key: 'ai-trajectory-predict', label: '多机位人员轨迹预测', icon: 'Position', path: '/ai-app/trajectory-predict', name: 'AiTrajectoryPredict', component: 'AiTrajectoryPredictView', levels: 'project' },
      { key: 'ai-drone-recognition', label: '无人机 AI 识别', icon: 'Compass', path: '/ai-app/drone-recognition', name: 'AiDroneRecognition', component: 'AiDroneRecognitionView', levels: 'project' },
    ],
  },

  /** 调度后台管理（两级共用，子项按 levels 区分） */
  {
    key: 'coc-admin', label: '调度后台管理', icon: 'Headset', levels: 'both',
    children: [
      { key: 'coc-admin-notice', label: '任务单', icon: 'Tickets', path: '/coc-admin/notice', name: 'CocAdminNotice', component: 'AdminDispatchNoticeList', routeComponent: 'CocAdminPageView', levels: 'both', roles: ['安质部', '项目经理', '施工'], description: '管理任务单的创建、下发与执行人处理回复；执行模式分单人执行（任一人办结即关闭）与多人并行（全部办结才关闭）；项目层级仅查看本项目任务单。' },
      { key: 'coc-admin-reminder', label: '提示函', icon: 'Message', path: '/coc-admin/reminder', name: 'CocAdminReminder', component: 'AdminDispatchReminderList', routeComponent: 'CocAdminPageView', levels: 'both', roles: ['安质部', '项目经理', '施工'], description: '管理远程调度产生的提示函：创建、下发与闭环，指派人可多人；项目层级仅查看本项目提示函。' },
      { key: 'coc-admin-penalty', label: '处罚单', icon: 'Tickets', path: '/coc-admin/penalty', name: 'CocAdminPenalty', component: 'AdminDispatchPenaltyList', routeComponent: 'CocAdminPageView', levels: 'hq', roles: ['安质部', '项目经理', '施工'], description: '管理处罚单：新增、下发、编辑、关闭与纳入黑榜。' },
      { key: 'coc-admin-redblack', label: '黑红榜单', icon: 'TrophyBase', path: '/coc-admin/red-black', name: 'CocAdminRedBlack', component: 'AdminDispatchRedBlackList', routeComponent: 'CocAdminPageView', levels: 'hq', roles: ['安质部', '项目经理', '施工'], description: '维护项目红榜/黑榜展示。' },
      { key: 'coc-admin-patrol-device', label: '巡检仪管理', icon: 'Camera', path: '/coc-admin/patrol-device', name: 'CocAdminPatrolDevice', component: 'PatrolDeviceManageView', routeComponent: 'CocAdminPageView', levels: 'both', roles: ['COC调度室'], description: '管理巡检仪设备注册、绑定项目及人员。' },
      { key: 'coc-admin-supervision-meeting', label: '监理会议管理', icon: 'ChatLineRound', path: '/coc-admin/supervision-meeting', name: 'CocAdminSupervisionMeeting', component: 'SupervisionMeetingMinutesView', routeComponent: 'CocAdminPageView', levels: 'both', roles: ['COC调度室', '监理', '施工'], description: '项目层级按模版上传监理例会纪要并解析隐患。' },
      { key: 'coc-admin-dispatch-hazard', label: '调度隐患清单', icon: 'Notebook', path: '/coc-admin/dispatch-hazard', name: 'CocAdminDispatchHazard', component: 'DispatchHazardListView', routeComponent: 'CocAdminPageView', levels: 'both', roles: ['COC调度室', '安质部', '项目经理', '施工'], description: '汇集 COC 调度大屏问题截图登记的隐患。' },
      { key: 'coc-admin-meeting-signin', label: '会议记录', icon: 'CircleCheck', path: '/coc-admin/meeting-signin', name: 'CocAdminMeetingSignIn', component: 'AdminMeetingSignInList', routeComponent: 'CocAdminPageView', levels: 'hq', roles: ['COC调度室'], description: '指挥部会议记录：会议时间、本次调度项目，以及各项目值班人员的已参会/未参会清单（数据源：大屏「项目值班」人员参会标注）。' },
      { key: 'coc-admin-daily-dispatch-check', label: '每日调度检查', icon: 'DocumentChecked', path: '/coc-admin/daily-dispatch-check', name: 'CocAdminDailyDispatchCheck', component: 'DailyDispatchLedgerView', routeComponent: 'CocAdminPageView', levels: 'hq', roles: ['COC调度室', '安质部', '项目经理', '施工'], description: '指挥部每日检查台账及只读检查统计；同日统一调度独占填写，项目部独立保存、关联汇总。' },
      { key: 'coc-admin-duty-roster', label: '每周值班表', icon: 'Calendar', path: '/coc-admin/duty-roster', name: 'CocAdminDutyRoster', component: 'AdminDutyRosterView', routeComponent: 'CocAdminPageView', levels: 'both', roles: ['COC调度室', '项目经理', '施工', '监理'], description: '项目维护每周值班：先白班/夜班，再选施工与监理人员；指挥部按周汇总只读。排班保存即生效；白班/夜班照片分别补录（今天及更早）。' },
    ],
  },

  /** 基础数据管理（两级共用，子项按 levels 区分） */
  {
    key: 'basic-data', label: '基础数据管理', icon: 'Notebook', levels: 'both',
    children: [
      { key: 'bd-project-info', label: '项目信息管理', icon: 'Monitor', path: '/basic-data/project/info', name: 'ProjectBasicInfo', component: 'ProjectBasicInfoView', levels: 'both' },
      { key: 'bd-subcontractor', label: '分包单位管理', labelByLevel: { hq: '分包单位管理', project: '分包单位报审' }, icon: 'SuitcaseLine', path: '/basic-data/project/subcontractor', name: 'SubcontractorList', component: 'SubcontractorListView', levels: 'both' },
      { key: 'bd-entity-breakdown', label: '实体工程分解', icon: 'Share', path: '/basic-data/entity-breakdown', name: 'EntityBreakdown', component: 'EntityBreakdownView', levels: 'project' },
    ],
  },

  /** 考核评分（两级共用；配置仅指挥部） */
  {
    key: 'assessment',
    label: '考核评分',
    icon: 'TrophyBase',
    levels: 'both',
    children: [
      { key: 'assessment-rank', label: '考核排名', icon: 'DataLine', path: '/assessment/rank', name: 'AssessmentRank', component: 'AssessmentRankView', levels: 'both', description: '指挥部看已纳入项目的月排名；项目只看本项目得分、扣分和自己的名次。' },
      { key: 'assessment-indicators', label: '指标配置', icon: 'DataAnalysis', path: '/assessment/indicators', name: 'AssessmentIndicators', component: 'AssessmentTypeIndicatorView', levels: 'both', description: '在建 / 收尾两类共用同一套指标池：每类页签列出全部指标，用开关决定该指标是否参与本类考核，启用指标可配扣分上限与分档（已启用合计须为 100 分）。' },
      { key: 'assessment-grades', label: '等级配置', icon: 'Star', path: '/assessment/grades', name: 'AssessmentGrades', component: 'AssessmentConfigView', levels: 'hq', description: '指挥部配置优、良、中、差的名称、颜色和分数区间。' },
      { key: 'assessment-projects', label: '考核项目', icon: 'Tickets', path: '/assessment/projects', name: 'AssessmentProjects', component: 'AssessmentConfigView', levels: 'hq', description: '指挥部勾选纳入月排名的项目。' },
    ],
  },

  /** 组织管理（两级共用，菜单管理仅指挥部） */
  {
    key: 'sys-settings', label: '组织管理', icon: 'School', levels: 'both',
    children: [
      { key: 'sys-org', label: '组织架构', icon: 'Management', path: '/settings/org', name: 'SysOrg', component: 'OrgStructureView', levels: 'both' },
      { key: 'sys-user', label: '用户管理', icon: 'User', path: '/settings/user', name: 'SysUser', component: 'UserManageView', levels: 'both' },
      { key: 'sys-role', label: '角色管理', icon: 'Key', path: '/settings/role', name: 'SysRole', component: 'RoleManageView', levels: 'both' },
      { key: 'sys-position', label: '岗位管理', icon: 'SuitcaseLine', path: '/settings/position', name: 'SysPosition', component: 'PositionManageView', levels: 'both' },
      { key: 'sys-menu', label: '菜单管理', icon: 'Operation', path: '/settings/menu', name: 'SysMenu', component: 'MenuManageView', levels: 'hq' },
    ],
  },

  /**
   * 流程管理（仅指挥部）
   * 流程组件 / 流程表单 / 消息模板 为可交互原型页；流程分类 / 流程配置 / 流程定义 仍为正式工程入口说明页
   * （2026-10-14 按线上登记表补齐：流程组件、流程表单、消息模板→消息分类/模板定义）
   * （2026-10-28 用户要求：消息模板不再分三级子页，收敛为一个二级页，页内两个 Tab：消息分类 / 模板定义）
   */
  {
    key: 'flow-manage', label: '流程管理', icon: 'Guide', levels: 'hq',
    children: [
      { key: 'flow-components', label: '流程组件', icon: 'SetUp', path: '/flow/components', name: 'FlowComponents', component: 'FlowComponentView', levels: 'hq', description: '维护流程设计器可拖拽使用的控件库。' },
      { key: 'flow-category', label: '流程分类', icon: 'CollectionTag', path: '/flow/category', name: 'FlowCategory', component: 'OfficialBizPlaceholderView', levels: 'hq' },
      { key: 'flow-config', label: '流程配置', icon: 'SetUp', path: '/flow/config', name: 'FlowConfig', component: 'OfficialBizPlaceholderView', levels: 'hq' },
      { key: 'flow-definition', label: '流程定义', icon: 'Document', path: '/flow/definition', name: 'FlowDefinition', component: 'OfficialBizPlaceholderView', levels: 'hq' },
      { key: 'flow-form', label: '流程表单', icon: 'DocumentChecked', path: '/flow/form', name: 'FlowForm', component: 'FlowFormView', levels: 'hq', description: '维护流程绑定的业务表单模板。' },
      { key: 'flow-message', label: '消息模板', icon: 'ChatLineRound', path: '/flow/message', name: 'FlowMessage', component: 'FlowMessageTabsView', levels: 'hq', description: '维护通知消息的分类字典与模板定义（页内两个 Tab：消息分类 / 模板定义）。' },
    ],
  },

  /**
   * 系统设置（仅指挥部；页面为正式工程入口说明）
   * 2026-10-28 用户要求：删除原「菜单管理 → web菜单 / App菜单」三级子页（占位页），
   * 菜单管理统一保留「组织与权限 → 菜单管理」(/settings/menu，页内 Web端 / App端 两个 Tab）。
   */
  {
    key: 'sys-config', label: '系统设置', icon: 'Setting', levels: 'hq',
    children: [
      { key: 'sys-api-permission', label: 'API权限', icon: 'Lock', path: '/sys-config/api-permission', name: 'SysApiPermission', component: 'OfficialBizPlaceholderView', levels: 'hq' },
      { key: 'sys-dict', label: '数据字典', icon: 'Notebook', path: '/sys-config/dict', name: 'SysDict', component: 'OfficialBizPlaceholderView', levels: 'hq' },
      { key: 'sys-version-notice', label: '版本通知', icon: 'Tickets', path: '/sys-config/version-notice', name: 'SysVersionNotice', component: 'VersionNoticeView', levels: 'hq', description: '指挥部登记各机型已发布版本与强制更新要求，供两级查看最新版本。' },
    ],
  },

  /** 日志管理（仅指挥部） */
  {
    key: 'sys-log', label: '日志管理', icon: 'DocumentCopy', levels: 'hq',
    children: [
      { key: 'log-system', label: '系统日志', icon: 'Monitor', path: '/logs/system', name: 'LogSystem', component: 'SystemLogView', levels: 'hq' },
      { key: 'log-login', label: '登录日志', icon: 'Unlock', path: '/logs/login', name: 'LogLogin', component: 'LoginLogView', levels: 'hq' },
      { key: 'log-operation', label: '操作日志', icon: 'Pointer', path: '/logs/operation', name: 'LogOperation', component: 'OperationLogView', levels: 'hq' },
    ],
  },
]

/* ============================================================================
 * 1.5 菜单融合：二期功能重排 + 一期系统跳转入口
 *
 * 背景（2026-10-21 用户裁决）：
 * - 本期只做「页面跳转集成」：二期开菜单 → 新窗口打开一期对应页面；
 *   不复制一期页面、不做数据/审批打通、术语暂不改。
 * - 一期菜单过多，二期一级菜单重排为 12 个（含建管APP），一期 14 个业务域
 *   全部挂到对应一级下（跳转项来自 config/phase1Menu.js，单一事实源）。
 * - 只移动/合并既有节点，不改原节点 key（避免权限树已授权关系大面积失效）。
 * ==========================================================================*/

/** 深度查找菜单节点 */
function findMenuNode(items, key) {
  for (const item of items) {
    if (item.key === key) return item
    if (item.children?.length) {
      const hit = findMenuNode(item.children, key)
      if (hit) return hit
    }
  }
  return null
}

function requireMenuNode(items, key) {
  const node = findMenuNode(items, key)
  if (!node) throw new Error(`[menu] 菜单融合失败：未找到菜单项 ${key}`)
  return node
}

/** 一期跳转项 → 二期菜单叶子（伪路由 + 占位页兜底） */
function toPhase1Leaf(item, group = {}) {
  const slug = String(item.key || '').replace(/^p1-/, '')
  const name =
    'Phase1' +
    slug
      .split('-')
      .map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : ''))
      .join('')
  return {
    key: item.key,
    label: item.label,
    icon: item.icon || 'Link',
    path: `/phase1/${slug}`,
    name,
    component: 'Phase1JumpView',
    levels: item.levels || group.levels || 'both',
    roles: item.roles || group.roles || [],
    externalJump: { system: 'phase1', hashPath: item.hashPath, verified: item.verified !== false },
    description: '跳转至一期系统（新窗口打开，二期不复制页面、不做数据打通）',
  }
}

/** 一期分组 → 聚合页入口叶子（组内条目在聚合页按角色展示） */
function toPhase1CatalogLeaf(group) {
  const catalogKey = group.catalog
  const catalog = PHASE1_CATALOGS[catalogKey] || {}
  const name =
    'Phase1Catalog' + catalogKey.split('-').map((p) => (p ? p.charAt(0).toUpperCase() + p.slice(1) : '')).join('')
  return {
    key: catalog.key || `p1-catalog-${catalogKey}`,
    label: `${catalog.label || group.label}（${catalog.countLabel || `${(group.items || []).length} 项`}）`,
    icon: catalog.icon || group.icon || 'Link',
    path: `/phase1/catalog/${catalogKey}`,
    name,
    component: 'Phase1CatalogView',
    levels: catalog.levels || group.levels || 'both',
    roles: group.roles || [],
    phase1Catalog: catalogKey,
    description: '一期功能聚合入口：组内条目在页面中按角色过滤展示，点击仍新窗口跳转一期',
  }
}

function buildPhase1LeafMap(groups) {
  const map = new Map()
  for (const group of groups) {
    map.set(
      group.key,
      (group.items || []).map((item) => toPhase1Leaf(item, group)),
    )
  }
  return map
}

/** 一期一级分组 → 二期二级分组（未 attachTo 的才新建分组；catalog 分组收敛为 1 个入口） */
function collectPhase1Groups(groups, parentKey, leafMap) {
  return groups
    .filter((group) => group.parent === parentKey && !group.attachTo)
    .map((group) => {
      if (group.catalog) return toPhase1CatalogLeaf(group)
      return {
        key: group.key,
        label: group.label,
        icon: group.icon || 'Link',
        levels: group.levels || 'both',
        roles: group.roles || [],
        children: leafMap.get(group.key) || [],
      }
    })
}

/** 把一期的补充入口挂到二期既有分组（如 人员管理 / 视频监控 / 施工作业管理） */
function appendAttachedLeaves(groups, targetKey, targetNode, leafMap) {
  const attached = groups.filter((group) => group.attachTo === targetKey)
  if (!attached.length) return targetNode
  const extra = attached.flatMap((group) => leafMap.get(group.key) || [])
  return { ...targetNode, children: [...(targetNode.children || []), ...extra] }
}

/** 构建融合后的菜单树 */
export function buildFusedMenuTree(raw = rawMenuTree) {
  const leafMap = buildPhase1LeafMap(PHASE1_MENU_GROUPS)
  const node = (key) => requireMenuNode(raw, key)
  const groups = (parentKey) => collectPhase1Groups(PHASE1_MENU_GROUPS, parentKey, leafMap)

  // 二期「档案管理」两级重复 → 合并为一条，并与一期「资料档案」合并成群
  const archiveLinks = [
    {
      key: 'qm-archive-fill',
      label: '档案管理（电子档案系统）',
      icon: 'FolderChecked',
      path: '/qm/inspect/archive-jump',
      name: 'QmArchiveJump',
      component: 'QmArchiveJumpView',
      levels: 'both',
      openInNewTab: true,
    },
    {
      key: 'qm-provincial-form',
      label: '省统表管理',
      icon: 'Document',
      path: '/qm/inspect/archive-jump',
      name: 'QmProvincialFormJump',
      component: 'QmArchiveJumpView',
      levels: 'both',
      openInNewTab: true,
      query: { entry: 'provincial' },
    },
  ]

  // 一期补充入口挂到二期既有分组
  const workManage = appendAttachedLeaves(PHASE1_MENU_GROUPS, 'work-manage', node('work-manage'), leafMap)
  const labor = appendAttachedLeaves(PHASE1_MENU_GROUPS, 'labor', node('labor'), leafMap)
  const videoMonitor = appendAttachedLeaves(PHASE1_MENU_GROUPS, 'video-monitor', node('video-monitor'), leafMap)
  const machineSupervise = appendAttachedLeaves(
    PHASE1_MENU_GROUPS,
    'machine-supervise',
    node('machine-supervise'),
    leafMap,
  )
  // 指挥部层「机械设备台账」并入机械设备监管分组
  const machineEntryHq = node('machine-entry-manage')
  const machineSuperviseWithLedger = {
    ...machineSupervise,
    children: [machineEntryHq, ...(machineSupervise.children || [])],
  }

  // 巡检管理中的「消息中心（移动端）」挪到综合办公
  const inspectionNode = node('safety-inspection')
  const messageCenterLeaf = (inspectionNode.children || []).find((c) => c.key === 'mobile-message-center')
  const safetyInspection = {
    ...inspectionNode,
    children: (inspectionNode.children || []).filter((c) => c.key !== 'mobile-message-center'),
  }

  return [
    node('workbench'),
    {
      key: 'project-control',
      label: '项目管控',
      icon: 'TrendCharts',
      levels: 'both',
      children: [...groups('project-control').map((group) =>
        group.key === 'p1g-archive'
          ? {
              // 资料档案：二期电子档案（2 项）+ 一期资料档案（6 项）平铺在同一分组
              key: 'p1g-archive',
              label: '资料档案',
              icon: 'FolderOpened',
              levels: 'both',
              roles: PHASE1_MENU_GROUPS.find((g) => g.key === 'p1g-archive')?.roles || [],
              children: [...archiveLinks, ...(leafMap.get('p1g-archive') || [])],
            }
          : group,
      ), {
        key: 'construction-output-weekly', label: '施工产值周报', icon: 'DataAnalysis',
        path: '/project-control/construction-output', name: 'ConstructionOutputWeekly', component: 'ConstructionOutputView', levels: 'both',
        labelByLevel: { hq: '施工产值汇总', project: '施工产值上报' },
      }],
    },
    {
      // 安全管理（2026-10-22 用户要求：「安全质量」拆分为安全管理 + 质量管理）
      key: 'safety-manage',
      label: '安全管理',
      icon: 'Safety',
      levels: 'both',
      children: [
        safetyInspection,
        // 隐患清单汇总（2026-11-25 用户要求：去掉唯一的三级菜单，点击二级直达汇总页）
        ...(SHOW_HAZARD_SAMPLING
          ? [{
            key: 'hazard-issue-summary-group',
            label: '隐患清单汇总',
            icon: 'Warning',
            levels: 'both',
            children: [
              { key: 'hazard-sampling-tasks', label: '抽检任务', icon: 'List', path: '/hazard-issues/tasks', name: 'HazardSamplingTasks', component: 'HazardSamplingTasksView', levels: 'hq' },
              { key: 'hazard-sampling-supervisor', label: '隐患抽检', icon: 'List', path: '/hazard-issues/sampling', name: 'HazardSamplingSupervisor', component: 'HazardSamplingTasksView', levels: 'project' },
              { key: 'hazard-sampling-manager', label: '施工隐患复查', icon: 'List', path: '/hazard-issues/review', name: 'HazardSamplingManager', component: 'HazardSamplingTasksView', levels: 'project' },
            ],
          }]
          : [{
            key: 'hazard-issue-summary',
            label: '隐患清单汇总',
            icon: 'Warning',
            levels: 'both',
            path: '/hazard-issues/summary',
            name: 'HazardIssueSummary',
            component: 'HazardIssueSummaryView',
          }]),
        node('major-hazard-management'),
        node('risk-manage-group'),
        workManage,
        // AI 应用：2026-10-22 由一级菜单下沉，归入安全管理
        node('ai-app'),
      ],
    },
    {
      // 质量管理（二期质量管控 5 项直接挂在二级 + 一期质量巡检/技术专项入口）
      // 2026-10-27 用户要求：去掉「质量管控」分组菜单，其下 5 项提升为二级，子页仍为三级。
      key: 'quality-manage',
      label: '质量管理',
      icon: 'TrophyBase',
      levels: 'both',
      children: [
        ...(node('construction-quality').children || []),
        ...groups('security-quality'),
      ],
    },
    {
      key: 'smart-site',
      label: '智慧工地',
      icon: node('smart-site').icon,
      levels: 'both',
      children: [
        labor,
        node('vehicle'),
        machineSuperviseWithLedger,
        node('machine-ledger'),
        node('major-hazard'),
        node('alert-config'),
        videoMonitor,
        ...groups('smart-site'),
      ],
    },
    { ...node('coc-admin'), label: '调度中心' },
    node('assessment'),
    {
      key: 'data-board',
      label: '数据看板',
      icon: 'DataAnalysis',
      levels: 'both',
      children: [
        {
          key: 'board-safety',
          label: '安全看板',
          icon: 'DataLine',
          levels: 'hq',
          children: [
            node('safety-dashboard'),
            node('major-hazard-dashboard'),
            node('video-monitor-stats'),
            node('video-monitor-offline-notify-hq'),
          ],
        },
        {
          key: 'board-quality',
          label: '质量看板',
          icon: 'DataLine',
          levels: 'hq',
          children: [
            node('qm-dashboard'),
            node('brand-approval-stats'),
            node('sample-ledger'),
            node('mat-dashboard'),
          ],
        },
        node('ai-alert-dashboard'),
        {
          key: 'weekly-report',
          label: '数字周报',
          icon: 'Document',
          path: '/weekly-report',
          name: 'WeeklyReportList',
          component: 'WeeklyReportListView',
          levels: 'hq',
          description: '按自然周汇总 COC 调度、安全管理、质量管理运行数据，生成后冻结存档并支持导出 Word。',
        },
        ...groups('data-board'),
      ],
    },
    {
      key: 'office',
      label: '综合办公',
      icon: 'Tickets',
      levels: 'both',
      children: [messageCenterLeaf, ...groups('office')].filter(Boolean),
    },
    node('basic-data'),
    {
      key: 'sys-admin',
      label: '系统管理',
      icon: 'Setting',
      levels: 'both',
      children: [
        { ...node('sys-settings'), label: '组织与权限' },
        node('flow-manage'),
        node('sys-config'),
        node('sys-log'),
        ...groups('sys-admin'),
      ],
    },
    node('jg-app'),
  ]
}

export const menuTree = buildFusedMenuTree()

/* ============================================================================
 * 2. 隐藏子页路由（新增/编辑/详情等，不在侧栏显示，但要能跳转）
 *    sidebarKey 指向父菜单 key，用于高亮归属。
 * ==========================================================================*/
export const hiddenRoutes = [
  // 个人中心（侧栏已下线，入口仅工作台嵌入；路由仍可直达）
  { key: 'personal-center', path: '/personal-center', name: 'PersonalCenter', component: 'PersonalCenterView', label: '个人中心', sidebarKey: 'workbench' },
  { key: 'personal-center-todo-handle', path: '/personal-center/todo/handle', name: 'PersonalCenterTodoHandle', component: 'PersonalCenterTodoHandleView', label: '流程详情', sidebarKey: 'workbench' },
  { key: 'personal-center-started-edit', path: '/personal-center/started/:id/edit', name: 'PersonalCenterStartedEdit', component: 'PersonalCenterStartedEditView', label: '编辑发起记录', sidebarKey: 'workbench' },

  // 人员实名制子页（/labor/realname/form 的跳转由 §3 redirects 统一处理，此处不再重复登记同名路由）
  { key: 'labor-realname-detail', path: '/labor/realname/:id', name: 'RealNamePersonnelDetail', component: 'RealNamePersonnelDetailView', label: '人员详情', sidebarKey: 'labor-realname' },
  { key: 'labor-warning-detail', path: '/labor/warning-list/:id', name: 'LaborWarningDetail', component: 'LaborWarningDetailView', label: '预警详情', sidebarKey: 'labor-warning-list' },
  { key: 'labor-device-manage', path: '/labor/device-manage', name: 'LaborDeviceManage', component: 'LaborDeviceManageView', label: '设备管理', sidebarKey: 'labor' },
  { key: 'labor-attendance', path: '/labor/attendance', name: 'LaborAttendanceStats', component: 'LaborAttendanceStatsView', label: '考勤统计', sidebarKey: 'labor' },
  { key: 'labor-mobile-warning-detail', path: '/labor/mobile/personal-center/warning/:id', name: 'LaborMobileWarningDetail', component: 'LaborMobileWarningDetailView', label: '预警详情', sidebarKey: 'labor-mobile-personal-center' },

  // 巡检管理子页
  { key: 'safety-plan-create', path: '/safety-inspection/plan/create', name: 'InspectionPlanCreate', component: 'InspectionPlanFormView', label: '下发巡检任务', sidebarKey: 'safety-plan' },
  { key: 'safety-plan-edit', path: '/safety-inspection/plan/:id/edit', name: 'InspectionPlanEdit', component: 'InspectionPlanFormView', label: '编辑巡检任务', sidebarKey: 'safety-plan' },
  { key: 'safety-plan-detail', path: '/safety-inspection/plan/:id', name: 'InspectionPlanDetail', component: 'InspectionPlanDetailView', label: '巡检任务详情', sidebarKey: 'safety-plan' },
  { key: 'safety-task-detail', path: '/safety-inspection/task/:id', name: 'InspectionTaskDetail', component: 'InspectionTaskDetailView', label: '巡检任务详情', sidebarKey: 'safety-task-manage' },
  { key: 'safety-hazard-detail', path: '/safety-inspection/hazard/:id', name: 'SafetyHazardDetail', component: 'SafetyHazardDetailView', label: '隐患详情', sidebarKey: 'safety-hazard' },
  { key: 'weekly-report-detail', path: '/weekly-report/:id', name: 'WeeklyReportDetail', component: 'WeeklyReportScreenView', label: '周报切页', sidebarKey: 'weekly-report' },

  // 移动巡检子页
  { key: 'mobile-task-create', path: '/mobile/tasks/create', name: 'MobileTaskCreate', component: 'MobileTaskCreateView', label: '新建巡检', sidebarKey: 'mobile-safety-inspection' },
  { key: 'mobile-task-execute', path: '/mobile/tasks/:id/execute', name: 'MobileTaskExecute', component: 'MobileTaskExecuteView', label: '执行巡检', sidebarKey: 'mobile-safety-inspection' },
  { key: 'mobile-task-detail', path: '/mobile/tasks/:id', name: 'MobileTaskDetail', component: 'MobileTaskDetailView', label: '检查结果', sidebarKey: 'mobile-safety-inspection' },
  { key: 'mobile-rectify-execute', path: '/mobile/rectify/:id/execute', name: 'MobileRectifyExecute', component: 'MobileRectifyExecuteView', label: '整改执行', sidebarKey: 'mobile-rectify' },
  { key: 'mobile-rectify-review', path: '/mobile/rectify/:id/review', name: 'MobileRectifyReview', component: 'MobileRectifyReviewView', label: '整改复查', sidebarKey: 'mobile-rectify' },
  { key: 'mobile-rectify-approval', path: '/mobile/rectify/:id/approval', name: 'MobileRectifyApproval', component: 'MobileRectifyApprovalView', label: '整改单审批', sidebarKey: 'mobile-message-center' },
  { key: 'mobile-rectify-detail', path: '/mobile/rectify/:id', name: 'MobileRectifyDetail', component: 'MobileRectifyDetailView', label: '整改详情', sidebarKey: 'mobile-rectify' },

  // 工程作业申报子页
  { key: 'engineering-work-edit', path: '/site-construction/engineering-work/edit', name: 'EngineeringWorkEdit', component: 'EngineeringWorkEditView', label: '新建申报', sidebarKey: 'engineering-work' },
  { key: 'engineering-work-detail', path: '/site-construction/engineering-work/detail', name: 'EngineeringWorkDetail', component: 'EngineeringWorkDetailView', label: '申报详情', sidebarKey: 'engineering-work' },

  // 风险管理子页
  { key: 'risk-point-ledger-detail', path: '/site-construction/risk-point-ledger/:id', name: 'RiskPointLedgerDetail', component: 'RiskPointControlDetailView', label: '风险点台账详情', sidebarKey: 'risk-point-ledger' },
  { key: 'risk-point-control-create', path: '/site-construction/risk-point-control/create', name: 'RiskPointControlCreate', component: 'RiskPointControlFormView', label: '新增风险辨识', sidebarKey: 'risk-point-control' },
  { key: 'risk-point-control-edit', path: '/site-construction/risk-point-control/:id/edit', name: 'RiskPointControlEdit', component: 'RiskPointControlFormView', label: '重新报审', sidebarKey: 'risk-point-control' },
  { key: 'risk-point-control-detail', path: '/site-construction/risk-point-control/:id', name: 'RiskPointControlDetail', component: 'RiskPointControlDetailView', label: '风险点申报详情', sidebarKey: 'risk-point-control' },

  // 危大工程管理子页
  { key: 'major-hazard-identification-create', path: '/major-hazard/identification/create', name: 'MajorHazardIdentificationCreate', component: 'HazardIdentificationFormView', label: '新增危大辨识', sidebarKey: 'major-hazard-identification' },
  { key: 'major-hazard-identification-detail', path: '/major-hazard/identification/:id', name: 'MajorHazardIdentificationDetail', component: 'HazardIdentificationFormView', label: '危大辨识详情', sidebarKey: 'major-hazard-identification' },
  { key: 'major-hazard-list-detail', path: '/major-hazard/hazard-list/:sourceId', name: 'MajorHazardListDetail', component: 'HazardListFormView', label: '危大清单详情', sidebarKey: 'major-hazard-list' },
  { key: 'major-hazard-alert-list', path: '/major-hazard/calendar/alerts', name: 'MajorHazardAlertList', component: 'HazardAlertListView', label: '危大工程异常跟踪', sidebarKey: 'major-hazard-calendar' },
  { key: 'mobile-major-hazard-detail', path: '/mobile/hazard/detail', name: 'MobileHazardDetail', component: 'MobileHazardDetailView', label: '危大工程详情（移动端）', sidebarKey: 'mobile-major-hazard-list' },
  { key: 'mobile-major-hazard-process', path: '/mobile/hazard/process', name: 'MobileHazardProcess', component: 'MobileHazardProcessView', label: '过程管理（移动端）', sidebarKey: 'mobile-major-hazard-list' },

  // 机械设备子页
  { key: 'inspection-record-create', path: '/safety-inspection/task/create', name: 'InspectionRecordCreate', component: 'InspectionRecordCreateView', label: '新增巡检记录', sidebarKey: 'safety-task-manage' },
  { key: 'alert-config-add', path: '/machine-supervise/alert-config/add', name: 'AlertConfigAdd', component: 'AlertConfigFormView', label: '新增预警配置', sidebarKey: 'alert-config' },
  { key: 'ai-unsafe-behavior-detail', path: '/ai-app/unsafe-behavior/:id', name: 'AiUnsafeBehaviorDetail', component: 'AiAlertDetailView', label: '预警查看', sidebarKey: 'ai-unsafe-behavior' },
  { key: 'ai-hazard-event-detail', path: '/ai-app/hazard-event/:id', name: 'AiHazardEventDetail', component: 'AiAlertDetailView', label: '预警查看', sidebarKey: 'ai-hazard-event' },
  { key: 'ai-fence-intrusion-detail', path: '/ai-app/fence-intrusion/:id', name: 'AiFenceIntrusionDetail', component: 'AiAlertDetailView', label: '预警查看', sidebarKey: 'ai-fence-intrusion' },
  { key: 'ai-project-alert-detail', path: '/ai-alert-dashboard/project/:projectId/:category', name: 'AiProjectAlertDetail', component: 'AiProjectAlertDetailView', label: '项目预警明细', sidebarKey: 'ai-alert-dashboard' },
  { key: 'machine-entry', path: '/machine-supervise/ledger/entry', name: 'MachineEntry', component: 'MachineEntryFormView', label: '设备进场登记', sidebarKey: 'machine-entry-manage' },
  { key: 'machine-exit', path: '/machine-supervise/ledger/exit', name: 'MachineExit', component: 'MachineExitFormView', label: '设备退场登记', sidebarKey: 'machine-entry-manage' },
  { key: 'machine-ledger-detail', path: '/machine-supervise/ledger/:id', name: 'MachineryLedgerDetail', component: 'MachineryLedgerDetailView', label: '机械设备详情', sidebarKey: 'machine-entry-manage' },
  { key: 'hq-machine-entry', path: '/hq/machine-supervise/ledger/entry', name: 'HqMachineEntry', component: 'MachineEntryFormView', label: '设备进场登记', sidebarKey: 'machine-entry-manage' },
  { key: 'hq-machine-exit', path: '/hq/machine-supervise/ledger/exit', name: 'HqMachineExit', component: 'MachineExitFormView', label: '设备退场登记', sidebarKey: 'machine-entry-manage' },
  { key: 'hq-machine-ledger-detail', path: '/hq/machine-supervise/ledger/:id', name: 'HqMachineryLedgerDetail', component: 'MachineryLedgerDetailView', label: '机械设备详情', sidebarKey: 'machine-entry-manage' },

  // 车辆隐藏子页
  { key: 'vehicle-registry', path: '/vehicle/registry', name: 'VehicleRegistry', component: 'VehicleListView', label: '车牌管理', sidebarKey: 'vehicle' },
  { key: 'vehicle-warning-list', path: '/vehicle/warning-list', name: 'VehicleWarningList', component: 'VehicleWarningListView', label: '预警清单', sidebarKey: 'vehicle' },
  { key: 'vehicle-device', path: '/vehicle/device', name: 'VehicleDevice', component: 'VehicleDeviceView', label: '设备管理', sidebarKey: 'vehicle' },

  // 质量验评填报/审批子页（列表统一走 QmTaskList 深度集成页）
  { key: 'qm-batch-edit', path: '/qm/inspect/batch/edit', name: 'QmBatchEdit', component: 'QmBatchEditView', label: '检验批填报', sidebarKey: 'qm-form-fill-deep' },
  { key: 'qm-part-edit', path: '/qm/inspect/part/edit', name: 'QmPartEdit', component: 'QmPartEditView', label: '分部分项填报', sidebarKey: 'qm-form-fill-deep' },
  { key: 'qm-unit-edit', path: '/qm/inspect/unit/edit', name: 'QmUnitEdit', component: 'QmUnitEditView', label: '单位工程填报', sidebarKey: 'qm-form-fill-deep' },
  { key: 'qm-special-edit', path: '/qm/inspect/special/edit', name: 'QmSpecialEdit', component: 'QmSpecialEditView', label: '专项填报', sidebarKey: 'qm-special-deep' },
  { key: 'qm-complete-edit', path: '/qm/inspect/complete/edit', name: 'QmCompleteEdit', component: 'QmCompleteEditView', label: '竣工填报', sidebarKey: 'qm-complete-deep' },
  // 品牌报审子页
  { key: 'brand-application-edit', path: '/qm/brand/applications/edit', name: 'BrandApplicationEdit', component: 'BrandApplicationEditView', label: '新建报审', sidebarKey: 'brand-application' },
  { key: 'brand-application-detail', path: '/qm/brand/applications/detail', name: 'BrandApplicationDetail', component: 'BrandApplicationDetailView', label: '报审详情', sidebarKey: 'brand-application' },
  { key: 'brand-ledger-detail', path: '/qm/brand/ledger/detail', name: 'BrandLedgerDetail', component: 'BrandApplicationDetailView', label: '报审详情', sidebarKey: 'brand-ledger' },
  // 台账补录：填报表单与报审页同构（复用 BrandApplicationEditView 的补录模式），提交直接入库
  { key: 'brand-ledger-supplement', path: '/qm/brand/ledger/supplement', name: 'BrandLedgerSupplement', component: 'BrandApplicationEditView', label: '台账补录', sidebarKey: 'brand-ledger' },
  { key: 'brand-ledger-supplement-detail', path: '/qm/brand/ledger/supplement-detail', name: 'BrandLedgerSupplementDetail', component: 'BrandLedgerSupplementDetailView', label: '补录详情', sidebarKey: 'brand-ledger' },

  // 样板管理子页（审批仅个人中心待办，无独立审批列表路由）
  { key: 'sample-material-edit', path: '/qm/sample/material/applications/edit', name: 'SampleMaterialEdit', component: 'SampleMaterialEditView', label: '新建材料设备定样报审', sidebarKey: 'sample-material-app' },
  { key: 'sample-material-detail', path: '/qm/sample/material/applications/detail', name: 'SampleMaterialDetail', component: 'SampleMaterialDetailView', label: '材料设备定样详情', sidebarKey: 'sample-material-app' },
  { key: 'sample-process-edit', path: '/qm/sample/process/applications/edit', name: 'SampleProcessEdit', component: 'SampleProcessEditView', label: '新建工序样板', sidebarKey: 'sample-process-app' },
  { key: 'sample-process-detail', path: '/qm/sample/process/applications/detail', name: 'SampleProcessDetail', component: 'SampleProcessDetailView', label: '工序样板详情', sidebarKey: 'sample-process-app' },

  // 材料设备进场子页
  { key: 'mat-application-edit', path: '/qm/mat/applications/edit', name: 'MatApplicationEdit', component: 'MatApplicationEditView', label: '进场申报', sidebarKey: 'mat-application' },
  { key: 'mat-application-detail', path: '/qm/mat/applications/detail', name: 'MatApplicationDetail', component: 'MatApplicationDetailView', label: '进场详情', sidebarKey: 'mat-application' },
  { key: 'mobile-mat-entry-create', path: '/mobile/mat/entry/create', name: 'MobileMatEntryEdit', component: 'MobileMatEntryEditView', label: '进场申报（移动端）', sidebarKey: 'mobile-mat-entry' },
  { key: 'mobile-mat-entry-detail', path: '/mobile/mat/entry/detail', name: 'MobileMatEntryDetail', component: 'MobileMatEntryDetailView', label: '进场详情（移动端）', sidebarKey: 'mobile-mat-entry' },

  // 实模一致验收子页
  { key: 'asbuilt-edit', path: '/qm/asbuilt/edit', name: 'AsbuiltEdit', component: 'AsbuiltEditView', label: '新建实模一致验收', sidebarKey: 'asbuilt-list' },
  { key: 'asbuilt-detail', path: '/qm/asbuilt/detail', name: 'AsbuiltDetail', component: 'AsbuiltDetailView', label: '实模一致验收详情', sidebarKey: 'asbuilt-list' },

  // 基础数据子页
  { key: 'project-create', path: '/basic-data/project/info/create', name: 'ProjectCreate', component: 'ProjectCreateView', label: '新增项目', sidebarKey: 'bd-project-info' },
  { key: 'project-portrait', path: '/basic-data/project/info/:id/portrait', name: 'ProjectPortrait', component: 'ProjectPortraitView', label: '项目画像', sidebarKey: 'bd-project-info' },
  { key: 'subcontractor-detail', path: '/basic-data/project/subcontractor/:id', name: 'SubcontractorDetail', component: 'SubcontractorDetailView', label: '分包单位详情', sidebarKey: 'bd-subcontractor' },

  // 调度后台隐藏子页（路由保留，不在侧栏）
  { key: 'coc-admin-daily-dispatch-detail', path: '/coc-admin/daily-dispatch-check/records/:date', name: 'CocAdminDailyDispatchDetail', component: 'DailyDispatchDetailView', label: 'COC调度会检查记录表详情', tabTitle: route => route.query.entry === 'project' ? '项目部检查填写' : route.query.entry === 'unified' || route.query.mode === 'edit' ? '统一调度检查填写' : 'COC调度会检查记录表详情', preserveTabQuery: true, confirmTabClose: true, sidebarKey: 'coc-admin-daily-dispatch-check', levels: 'hq' },
  { key: 'coc-admin-daily-dispatch-summary', path: '/coc-admin/daily-dispatch-check/summary', name: 'CocAdminDailyDispatchSummary', component: 'DailyDispatchSummaryView', label: '检查统计', sidebarKey: 'coc-admin-daily-dispatch-check', levels: 'hq' },
  { key: 'coc-admin-screenshot', path: '/coc-admin/screenshot', name: 'CocAdminScreenshot', component: 'AdminScreenshotList', routeComponent: 'CocAdminPageView', label: '问题截图', roles: ['COC调度室'], description: '保存问题截图及相关字段。' },
  { key: 'coc-admin-meeting', path: '/coc-admin/meeting', name: 'CocAdminMeeting', component: 'AdminDispatchMeetingList', routeComponent: 'CocAdminPageView', label: '会议纪要（演示）', roles: ['安质部', '项目经理', '施工'], description: '演示用调度会议纪要/录音资料，与签到台账「会议记录」分离。' },
  { key: 'coc-admin-smart-helmet', path: '/coc-admin/smart-helmet', name: 'CocAdminSmartHelmet', component: 'SmartHelmetManageView', routeComponent: 'CocAdminPageView', label: '智能安全帽管理', roles: ['COC调度室'], description: '管理智能安全帽设备台账。' },

  // 组织管理子页
  { key: 'sys-user-create', path: '/settings/user/form', name: 'SysUserCreate', component: 'UserManageFormView', label: '新增用户', sidebarKey: 'sys-user' },
  { key: 'sys-user-edit', path: '/settings/user/form/:id', name: 'SysUserEdit', component: 'UserManageFormView', label: '编辑用户', sidebarKey: 'sys-user' },
  { key: 'sys-user-detail', path: '/settings/user/:id', name: 'SysUserDetail', component: 'UserManageDetailView', label: '用户详情', sidebarKey: 'sys-user' },
  { key: 'sys-role-create', path: '/settings/role/form', name: 'SysRoleCreate', component: 'RoleManageFormView', label: '角色新增', sidebarKey: 'sys-role' },
  { key: 'sys-role-edit', path: '/settings/role/form/:id', name: 'SysRoleEdit', component: 'RoleManageFormView', label: '角色编辑', sidebarKey: 'sys-role' },
]

/* ============================================================================
 * 3. 旧链接重定向（兼容历史地址）
 * ==========================================================================*/
export const redirects = [
  { path: '/assessment/config', redirect: '/assessment/projects' },
  { path: '/safety-board', redirect: '/safety-inspection/dashboard' },
  { path: '/quality-board', redirect: '/safety-inspection/dashboard' },
  { path: '/labor/access', redirect: '/labor/warning-config' },
  { path: '/labor/realname/form', redirect: '/labor/realname' },
  { path: '/labor/realname/form/:id', redirect: (to) => `/labor/realname/${to.params.id}` },
  { path: '/labor/salary-compare', redirect: '/labor/dashboard' },
  { path: '/labor', redirect: '/labor/realname-stats' },
  { path: '/safety/labor/dashboard', redirect: '/labor/dashboard' },
  { path: '/safety/labor/realname', redirect: '/labor/realname' },
  { path: '/safety/labor/access', redirect: '/labor/warning-config' },
  { path: '/safety/labor/attendance-detail', redirect: '/labor/attendance-detail' },
  { path: '/safety/labor/attendance', redirect: '/labor/attendance' },
  { path: '/safety/labor/blacklist', redirect: '/labor/blacklist' },
  { path: '/safety/labor/realname-stats', redirect: '/labor/realname-stats' },
  { path: '/safety', redirect: '/labor/dashboard' },
  { path: '/major-hazard/alert-config', redirect: '/machine-supervise/alert-config' },
  { path: '/coc-admin/daily-work', redirect: '/major-hazard/daily-work' },
  { path: '/vehicle', redirect: '/vehicle/dashboard' },
  { path: '/video-monitor/list', redirect: '/video-monitor/preview' },
  { path: '/video-monitor/device', redirect: '/video-monitor/device-ledger' },
  { path: '/basic-data/engineering-library', redirect: '/basic-data/entity-breakdown' },
  { path: '/basic-data/unit-project', redirect: '/basic-data/entity-breakdown' },
  { path: '/basic-data/sub-unit', redirect: '/basic-data/entity-breakdown' },
  { path: '/basic-data/division', redirect: '/basic-data/entity-breakdown' },
  { path: '/basic-data/sub-division', redirect: '/basic-data/entity-breakdown' },
  { path: '/basic-data/sub-item', redirect: '/basic-data/entity-breakdown' },
  { path: '/basic-data/construction-location', redirect: '/basic-data/entity-breakdown' },
  { path: '/site-construction/work-declare', redirect: '/major-hazard/daily-work' },
  { path: '/site-construction/risk-manage', redirect: '/site-construction/risk-point-control' },
  { path: '/safety-inspection/risk', redirect: '/safety-inspection/task' },
  { path: '/safety-inspection/risk/create', redirect: '/safety-inspection/task' },
  { path: '/safety-inspection/risk/type-config', redirect: '/safety-inspection/task' },
  { path: '/safety-inspection/risk/:month', redirect: '/safety-inspection/task' },
  { path: '/qm/inspect/form-fill', redirect: '/qm/inspect/form-fill-deep' },
  { path: '/qm/inspect/form-fill/edit', redirect: '/qm/inspect/form-fill-deep' },
  { path: '/qm/inspect/batch/list', redirect: '/qm/inspect/form-fill-deep' },
  { path: '/qm/inspect/part/list', redirect: '/qm/inspect/form-fill-deep' },
  { path: '/qm/inspect/unit/list', redirect: '/qm/inspect/form-fill-deep' },
  { path: '/qm/inspect/special/list', redirect: '/qm/inspect/special-deep' },
  { path: '/qm/inspect/complete/list', redirect: '/qm/inspect/complete-deep' },
  { path: '/qm/inspect/plans', redirect: '/qm/inspect/form-fill-deep' },
  { path: '/qm/inspect/plans/edit', redirect: '/qm/inspect/form-fill-deep' },
  { path: '/qm/inspect/plans/review', redirect: '/qm/inspect/form-fill-deep' },
  { path: '/qm/inspect/ledger', redirect: '/qm/inspect/dashboard' },
  { path: '/qm/inspect/forms', redirect: '/qm/inspect/archive-jump' },
  { path: '/qm/inspect/provincial-forms', redirect: '/qm/inspect/archive-jump' },
  { path: '/qm/inspect/batch-types', redirect: '/qm/inspect/form-fill-deep' },
  { path: '/qm/inspect/unit-scheme', redirect: '/qm/inspect/form-fill-deep' },
  { path: '/qm/inspect/approver-config', redirect: '/qm/inspect/tree' },
  { path: '/qm/inspect/seal-user', redirect: '/qm/inspect/tree' },
  { path: '/qm/inspect/rectify/list', redirect: '/qm/inspect/form-fill-deep' }, // 旧整改列表已下线
  { path: '/qm/inspect/rectify/detail', redirect: '/qm/inspect/form-fill-deep' }, // 旧整改详情已下线
  // 保留组件登记：直链/个人中心兜底空态，避免懒加载 404
  // QmRectifyDetailView 仍见下方 componentMap
  { path: '/qm/inspect/batch/approve', redirect: resolveQmInspectHandleRedirect },
  { path: '/qm/inspect/part/approve', redirect: resolveQmInspectHandleRedirect },
  { path: '/qm/inspect/unit/approve', redirect: resolveQmInspectHandleRedirect },
  { path: '/qm/inspect/special/approve', redirect: resolveQmInspectHandleRedirect },
  { path: '/qm/inspect/complete/approve', redirect: resolveQmInspectHandleRedirect },
  { path: '/qm/inspect/app/approve', redirect: '/personal-center' },
  { path: '/qm/inspect/app/approve/detail', redirect: '/personal-center' },
  { path: '/qm/sample/material/approve', redirect: '/personal-center' },
  { path: '/qm/sample/material/approve/detail', redirect: '/personal-center' },
  { path: '/qm/sample/process/approve', redirect: '/personal-center' },
  { path: '/qm/sample/process/approve/detail', redirect: '/personal-center' },
  { path: '/qm/brand/stats', redirect: '/qm/quality-board/brand-stats' },
  { path: '/qm/sample/stats', redirect: '/qm/sample/ledger' },
  { path: '/hq/qm/sample/stats', redirect: '/hq/qm/sample/ledger' },
  { path: '/warning-list', redirect: '/labor/warning-list' },
  { path: '/personnel-track', redirect: '/labor/personnel-track' },
  { path: '/track-system', redirect: '/labor/track-system' },
  { path: '/personal-center/todo', redirect: '/personal-center' },
  { path: '/qm/eq/dashboard', redirect: '/qm/mat/dashboard?entry_type=equipment' },
  { path: '/qm/eq/ledger', redirect: '/qm/mat/ledger?entry_type=equipment' },
  { path: '/qm/eq/applications', redirect: '/qm/mat/applications?entry_type=equipment' },
  { path: '/qm/eq/applications/edit', redirect: '/qm/mat/applications/edit?entry_type=equipment' },
  {
    path: '/qm/eq/applications/detail',
    redirect: (to) => ({
      path: '/qm/mat/applications/detail',
      query: { ...to.query, entry_type: to.query.entry_type || 'equipment' },
    }),
  },

  // 2026-10-28 菜单收敛：消息模板 / 菜单管理 由「三级分组 + 子页」改为页内 Tab，旧子页链接兼容
  { path: '/flow/message/classify', redirect: '/flow/message?tab=classify' },
  { path: '/flow/message/template', redirect: '/flow/message?tab=template' },
  { path: '/sys-config/menu/web', redirect: '/settings/menu' },
  { path: '/sys-config/menu/app', redirect: '/settings/menu?platform=app' },
]

/* ============================================================================
 * 4. 页面组件加载器（组件名 → import；唯一 import 出处）
 * ==========================================================================*/
export const viewLoaders = {
  WorkbenchView: () => import('../views/WorkbenchView.vue'),
  /** 一期系统跳转占位页（跳转式集成兜底） */
  Phase1JumpView: () => import('../views/phase1/Phase1JumpView.vue'),
  /** 一期功能聚合页（支付管理/资料档案/一期系统管理等分组收敛入口） */
  Phase1CatalogView: () => import('../views/phase1/Phase1CatalogView.vue'),
  AssessmentRankView: () => import('../views/assessment/AssessmentRankView.vue'),
  AssessmentConfigView: () => import('../views/assessment/AssessmentConfigView.vue'),
  AssessmentTypeIndicatorView: () => import('../views/assessment/AssessmentTypeIndicatorView.vue'),
  WeeklyReportListView: () => import('../views/weekly/WeeklyReportListView.vue'),
  ConstructionOutputView: () => import('../views/weekly/ConstructionOutputView.vue'),
  WeeklyReportScreenView: () => import('../views/weekly/WeeklyReportScreenView.vue'),
  PersonalCenterView: () => import('../views/PersonalCenterView.vue'),
  PersonalCenterTodoHandleView: () => import('../views/PersonalCenterTodoHandleView.vue'),
  PersonalCenterStartedEditView: () => import('../views/PersonalCenterStartedEditView.vue'),
  DailyDispatchLedgerView: () => import('../views/cocAdmin/dailyDispatch/DailyDispatchLedgerView.vue'),
  DailyDispatchDetailView: () => import('../views/cocAdmin/dailyDispatch/DailyDispatchDetailView.vue'),
  DailyDispatchSummaryView: () => import('../views/cocAdmin/dailyDispatch/DailyDispatchSummaryView.vue'),
  CocAdminPageView: () => import('../views/cocAdmin/CocAdminPageView.vue'),
  VideoMonitorPageView: () => import('../views/videoMonitor/VideoMonitorPageView.vue'),
  TrackSystemListView: () => import('../views/track/TrackSystemListView.vue'),

  LaborRealNameStatsView: () => import('../views/safety/LaborRealNameStatsView.vue'),
  LaborDashboardView: () => import('../views/safety/LaborDashboardView.vue'),
  RealNamePersonnelView: () => import('../views/safety/RealNamePersonnelView.vue'),
  RealNamePersonnelDetailView: () => import('../views/safety/RealNamePersonnelDetailView.vue'),
  LaborPersonnelTrackView: () => import('../views/safety/LaborPersonnelTrackView.vue'),
  LaborWarningConfigView: () => import('../views/safety/LaborWarningConfigView.vue'),
  LaborWarningListView: () => import('../views/safety/LaborWarningListView.vue'),
  LaborWarningDetailView: () => import('../views/safety/LaborWarningDetailView.vue'),
  LaborAttendanceDetailView: () => import('../views/safety/LaborAttendanceDetailView.vue'),
  LaborAttendanceStatsView: () => import('../views/safety/LaborAttendanceStatsView.vue'),
  LaborDeviceManageView: () => import('../views/safety/LaborDeviceManageView.vue'),
  LaborBlacklistView: () => import('../views/safety/LaborBlacklistView.vue'),
  LaborMobilePersonalCenterView: () => import('../views/mobile/LaborMobilePersonalCenterView.vue'),
  LaborMobileWarningDetailView: () => import('../views/mobile/LaborMobileWarningDetailView.vue'),

  SafetyDashboardView: () => import('../views/safety/SafetyDashboardView.vue'),
  InspectionPlanView: () => import('../views/safety/InspectionPlanView.vue'),
  InspectionCopyConfigView: () => import('../views/safety/InspectionCopyConfigView.vue'),
  InspectionPlanFormView: () => import('../views/safety/InspectionPlanFormView.vue'),
  InspectionPlanDetailView: () => import('../views/safety/InspectionPlanDetailView.vue'),
  SafetyCheckItemsView: () => import('../views/safety/SafetyCheckItemsView.vue'),
  InspectionDictionaryView: () => import('../views/safety/InspectionDictionaryView.vue'),
  InspectionPersonConfigView: () => import('../views/safety/InspectionPersonConfigView.vue'),
  InspectionTaskManageView: () => import('../views/safety/InspectionTaskManageView.vue'),
  InspectionTaskDetailView: () => import('../views/safety/InspectionTaskDetailView.vue'),
  SafetyHazardListView: () => import('../views/safety/SafetyHazardListView.vue'),
  HazardIssueSummaryView: () => import('../views/hazard/HazardIssueSummaryView.vue'),
  HazardSamplingTasksView: () => import('../views/hazard/HazardSamplingTasksView.vue'),
  SafetyHazardDetailView: () => import('../views/safety/SafetyHazardDetailView.vue'),

  MobileTaskListView: () => import('../views/mobile/MobileTaskListView.vue'),
  MobileTaskCreateView: () => import('../views/mobile/MobileTaskCreateView.vue'),
  MobileTaskExecuteView: () => import('../views/mobile/MobileTaskExecuteView.vue'),
  MobileTaskDetailView: () => import('../views/mobile/MobileTaskDetailView.vue'),
  MobileMessageCenterView: () => import('../views/mobile/MobileMessageCenterView.vue'),
  MobileRectifyListView: () => import('../views/mobile/MobileRectifyListView.vue'),
  MobileRectifyExecuteView: () => import('../views/mobile/MobileRectifyExecuteView.vue'),
  MobileRectifyReviewView: () => import('../views/mobile/MobileRectifyReviewView.vue'),
  MobileRectifyApprovalView: () => import('../views/mobile/MobileRectifyApprovalView.vue'),
  MobileRectifyDetailView: () => import('../views/mobile/MobileRectifyDetailView.vue'),

  DeviceManageView: () => import('../views/safety/DeviceManageView.vue'),
  CraneMonitorView: () => import('../views/safety/CraneMonitorView.vue'),
  LiftMonitorView: () => import('../views/safety/LiftMonitorView.vue'),
  PileMonitorView: () => import('../views/safety/PileMonitorView.vue'),
  CompositeMonitorView: () => import('../views/safety/CompositeMonitorView.vue'),
  AlertRecordView: () => import('../views/safety/AlertRecordView.vue'),
  AlertConfigView: () => import('../views/safety/AlertConfigView.vue'),
  AlertConfigFormView: () => import('../views/safety/AlertConfigFormView.vue'),
  InspectionRecordCreateView: () => import('../views/safety/InspectionRecordCreateView.vue'),

  MachineryLedgerView: () => import('../views/safety/MachineryLedgerView.vue'),
  MachineTypeMaintainView: () => import('../views/safety/MachineTypeMaintainView.vue'),
  MachineEntryFormView: () => import('../views/safety/MachineEntryFormView.vue'),
  MachineExitFormView: () => import('../views/safety/MachineExitFormView.vue'),
  MachineryLedgerDetailView: () => import('../views/safety/MachineryLedgerDetailView.vue'),
  DailyWorkView: () => import('../views/majorHazard/DailyWorkView.vue'),
  MajorWorkRegisterView: () => import('../views/majorHazard/MajorWorkRegisterView.vue'),
  RiskPointControlView: () => import('../views/siteConstruction/RiskPointControlView.vue'),
  RiskPointLedgerView: () => import('../views/siteConstruction/RiskPointLedgerView.vue'),
  RiskPointControlFormView: () => import('../views/siteConstruction/RiskPointControlFormView.vue'),
  RiskPointControlDetailView: () => import('../views/siteConstruction/RiskPointControlDetailView.vue'),
  RiskPointConfigView: () => import('../views/siteConstruction/RiskPointConfigView.vue'),
  AirportRiskSourceView: () => import('../views/siteConstruction/AirportRiskSourceView.vue'),
  EngineeringWorkListView: () => import('../views/siteConstruction/EngineeringWorkListView.vue'),
  EngineeringWorkEditView: () => import('../views/siteConstruction/EngineeringWorkEditView.vue'),
  EngineeringWorkDetailView: () => import('../views/siteConstruction/EngineeringWorkDetailView.vue'),
  DeepFoundationPitHqView: () => import('../views/majorHazard/DeepFoundationPitHqView.vue'),
  DeepFoundationPitView: () => import('../views/majorHazard/DeepFoundationPitView.vue'),
  SubwayProtectionView: () => import('../views/majorHazard/SubwayProtectionView.vue'),
  HighFormworkView: () => import('../views/majorHazard/HighFormworkView.vue'),
  HazardManageView: () => import('../views/majorHazard/HazardManageView.vue'),
  DeviceBindingView: () => import('../views/majorHazard/DeviceBindingView.vue'),
  AlertRecordMajorView: () => import('../views/majorHazard/AlertRecordMajorView.vue'),
  HazardDictionaryView: () => import('../views/majorHazard/HazardDictionaryView.vue'),
  HazardIdentificationView: () => import('../views/majorHazard/HazardIdentificationView.vue'),
  HazardIdentificationFormView: () => import('../views/majorHazard/HazardIdentificationFormView.vue'),
  HazardListView: () => import('../views/majorHazard/HazardListView.vue'),
  HazardListFormView: () => import('../views/majorHazard/HazardListFormView.vue'),
  HazardCalendarView: () => import('../views/majorHazard/HazardCalendarView.vue'),
  HazardAlertListView: () => import('../views/majorHazard/HazardAlertListView.vue'),
  HazardDashboardView: () => import('../views/majorHazard/HazardDashboardView.vue'),
  MobileHazardListView: () => import('../views/mobile/MobileHazardListView.vue'),
  MobileHazardDetailView: () => import('../views/mobile/MobileHazardDetailView.vue'),
  MobileHazardProcessView: () => import('../views/mobile/MobileHazardProcessView.vue'),

  VehicleDashboardView: () => import('../views/vehicle/VehicleDashboardView.vue'),
  VehicleAccessView: () => import('../views/vehicle/VehicleAccessView.vue'),
  VehicleTrackView: () => import('../views/vehicle/VehicleTrackView.vue'),
  VehicleTrackConfigView: () => import('../views/vehicle/VehicleTrackConfigView.vue'),
  VehicleListView: () => import('../views/vehicle/VehicleListView.vue'),
  VehicleDeviceView: () => import('../views/vehicle/VehicleDeviceView.vue'),
  VehicleWarningListView: () => import('../views/vehicle/VehicleWarningListView.vue'),

  VideoMonitorStatsView: () => import('../views/videoMonitor/VideoMonitorStatsView.vue'),
  VideoPreviewView: () => import('../views/videoMonitor/VideoPreviewView.vue'),
  DeviceLedgerView: () => import('../views/videoMonitor/DeviceLedgerView.vue'),
  DeviceGroupManageView: () => import('../views/videoMonitor/DeviceGroupManageView.vue'),
  OfflineNotifyConfigView: () => import('../views/videoMonitor/OfflineNotifyConfigView.vue'),

  AdminScreenshotList: () => import('../coc/admin/AdminScreenshotList.vue'),
  AdminDispatchNoticeList: () => import('../coc/admin/AdminDispatchNoticeList.vue'),
  AdminDispatchReminderList: () => import('../coc/admin/AdminDispatchReminderList.vue'),
  AdminDispatchPenaltyList: () => import('../coc/admin/AdminDispatchPenaltyList.vue'),
  AdminDispatchMeetingList: () => import('../coc/admin/AdminDispatchMeetingList.vue'),
  AdminMeetingSignInList: () => import('../coc/admin/AdminMeetingSignInList.vue'),
  AdminDispatchRedBlackList: () => import('../coc/admin/AdminDispatchRedBlackList.vue'),
  PatrolDeviceManageView: () => import('../views/cocAdmin/PatrolDeviceManageView.vue'),
  SmartHelmetManageView: () => import('../views/cocAdmin/SmartHelmetManageView.vue'),
  SupervisionMeetingMinutesView: () => import('../views/cocAdmin/SupervisionMeetingMinutesView.vue'),
  DispatchHazardListView: () => import('../views/cocAdmin/DispatchHazardListView.vue'),
  AdminDutyRosterView: () => import('../views/cocAdmin/AdminDutyRosterView.vue'),

  QmWbsTreeView: () => import('../views/quality/QmWbsTreeView.vue'),
  QmFormFillDeepView: () => import('../views/quality/QmFormFillDeepView.vue'),
  QmSpecialDeepView: () => import('../views/quality/QmSpecialDeepView.vue'),
  QmCompleteDeepView: () => import('../views/quality/QmCompleteDeepView.vue'),
  QmBatchEditView: () => import('../views/quality/QmBatchEditView.vue'),
  QmPartEditView: () => import('../views/quality/QmPartEditView.vue'),
  QmUnitEditView: () => import('../views/quality/QmUnitEditView.vue'),
  QmSpecialEditView: () => import('../views/quality/QmSpecialEditView.vue'),
  QmCompleteEditView: () => import('../views/quality/QmCompleteEditView.vue'),
  QmRectifyDetailView: () => import('../views/quality/QmRectifyDetailView.vue'),
  QmDashboardView: () => import('../views/quality/QmDashboardView.vue'),
  QmArchiveJumpView: () => import('../views/quality/QmArchiveJumpView.vue'),
  QmProvincialFormView: () => import('../views/quality/QmProvincialFormView.vue'),
  QmNodeArchiveListView: () => import('../views/quality/QmNodeArchiveListView.vue'),

  BrandLedgerView: () => import('../views/quality/brand/BrandLedgerView.vue'),
  BrandApplicationListView: () => import('../views/quality/brand/BrandApplicationListView.vue'),
  BrandApplicationEditView: () => import('../views/quality/brand/BrandApplicationEditView.vue'),
  BrandApplicationDetailView: () => import('../views/quality/brand/BrandApplicationDetailView.vue'),
  BrandLedgerSupplementDetailView: () => import('../views/quality/brand/BrandLedgerSupplementDetailView.vue'),
  BrandApprovalStatsView: () => import('../views/quality/brand/BrandApprovalStatsView.vue'),

  SampleLedgerView: () => import('../views/quality/sample/SampleLedgerView.vue'),
  SampleMaterialAppListView: () => import('../views/quality/sample/SampleMaterialAppListView.vue'),
  SampleMaterialEditView: () => import('../views/quality/sample/SampleMaterialEditView.vue'),
  SampleMaterialDetailView: () => import('../views/quality/sample/SampleMaterialDetailView.vue'),
  SampleProcessAppListView: () => import('../views/quality/sample/SampleProcessAppListView.vue'),
  SampleProcessEditView: () => import('../views/quality/sample/SampleProcessEditView.vue'),
  SampleProcessDetailView: () => import('../views/quality/sample/SampleProcessDetailView.vue'),

  MatDashboardView: () => import('../views/quality/mat/MatDashboardView.vue'),
  MatLedgerView: () => import('../views/quality/mat/MatLedgerView.vue'),
  MatApplicationListView: () => import('../views/quality/mat/MatApplicationListView.vue'),
  MatApplicationEditView: () => import('../views/quality/mat/MatApplicationEditView.vue'),
  MatApplicationDetailView: () => import('../views/quality/mat/MatApplicationDetailView.vue'),
  MatExitView: () => import('../views/quality/mat/MatExitView.vue'),
  MobileMatEntryListView: () => import('../views/mobile/MobileMatEntryListView.vue'),
  MobileMatEntryEditView: () => import('../views/mobile/MobileMatEntryEditView.vue'),
  MobileMatEntryDetailView: () => import('../views/mobile/MobileMatEntryDetailView.vue'),
  MobileMatExitView: () => import('../views/mobile/MobileMatExitView.vue'),

  AsbuiltListView: () => import('../views/quality/asbuilt/AsbuiltListView.vue'),
  AsbuiltEditView: () => import('../views/quality/asbuilt/AsbuiltEditView.vue'),
  AsbuiltDetailView: () => import('../views/quality/asbuilt/AsbuiltDetailView.vue'),

  ProjectBasicInfoView: () => import('../views/basicData/ProjectBasicInfoView.vue'),
  ProjectCreateView: () => import('../views/basicData/ProjectCreateView.vue'),
  ProjectPortraitView: () => import('../views/basicData/ProjectPortraitView.vue'),
  SubcontractorListView: () => import('../views/basicData/SubcontractorListView.vue'),
  SubcontractorDetailView: () => import('../views/basicData/SubcontractorDetailView.vue'),
  EntityBreakdownView: () => import('../views/basicData/EntityBreakdownView.vue'),

  AiDashboardView: () => import('../views/aiApp/AiDashboardView.vue'),
  AiAlertConfigView: () => import('../views/aiApp/AiAlertConfigView.vue'),
  AiAlertDetailView: () => import('../views/aiApp/AiAlertDetailView.vue'),
  AiProjectAlertDetailView: () => import('../views/aiApp/AiProjectAlertDetailView.vue'),
  AiUnsafeBehaviorView: () => import('../views/aiApp/AiUnsafeBehaviorView.vue'),
  AiHazardEventView: () => import('../views/aiApp/AiHazardEventView.vue'),
  AiFenceIntrusionView: () => import('../views/aiApp/AiFenceIntrusionView.vue'),
  AiTrajectoryPredictView: () => import('../views/aiApp/AiTrajectoryPredictView.vue'),
  AiDroneRecognitionView: () => import('../views/aiApp/AiDroneRecognitionView.vue'),

  OrgStructureView: () => import('../views/settings/OrgStructureView.vue'),
  UserManageView: () => import('../views/settings/UserManageView.vue'),
  UserManageFormView: () => import('../views/settings/UserManageFormView.vue'),
  UserManageDetailView: () => import('../views/settings/UserManageDetailView.vue'),
  RoleManageView: () => import('../views/settings/RoleManageView.vue'),
  RoleManageFormView: () => import('../views/settings/RoleManageFormView.vue'),
  PositionManageView: () => import('../views/settings/PositionManageView.vue'),
  MenuManageView: () => import('../views/settings/MenuManageView.vue'),
  VersionNoticeView: () => import('../views/settings/VersionNoticeView.vue'),
  OfficialBizPlaceholderView: () => import('../views/settings/OfficialBizPlaceholderView.vue'),
  FlowComponentView: () => import('../views/settings/FlowComponentView.vue'),
  FlowFormView: () => import('../views/settings/FlowFormView.vue'),
  /** 消息模板：一个二级页，页内两个 Tab（消息分类 / 模板定义） */
  FlowMessageTabsView: () => import('../views/settings/FlowMessageTabsView.vue'),
  SystemLogView: () => import('../views/logs/SystemLogView.vue'),
  LoginLogView: () => import('../views/logs/LoginLogView.vue'),
  OperationLogView: () => import('../views/logs/OperationLogView.vue'),

  /** 建管 APP（实际路由在 router/index.js 顶层挂载，此处仅满足 menu schema） */
  AppLoginView: () => import('../views/app/AppLoginView.vue'),
}

/* ============================================================================
 * 5. 助手函数（派生侧栏 / 路由 / 权限树）
 * ==========================================================================*/

/** 拍平菜单树为叶子列表 */
export function flattenMenuLeaves(items = []) {
  const leaves = []
  for (const item of items) {
    if (item.path) leaves.push(item)
    else if (item.children?.length) leaves.push(...flattenMenuLeaves(item.children))
  }
  return leaves
}

/** 层级是否包含于 item.levels */
function levelMatches(item, level) {
  if (!item.levels || item.levels === 'both') return true
  return item.levels === level
}

/** 按层级过滤菜单树，并剪掉空分组（互不干扰的核心） */
export function filterMenuByLevel(items = [], level = 'hq') {
  return items
    .filter((item) => levelMatches(item, level))
    .map((item) => {
      if (!item.children?.length) return item
      const children = filterMenuByLevel(item.children, level)
      return { ...item, children }
    })
    .filter((item) => !item.children || item.children.length > 0)
}

/**
 * 一期入口按角色过滤（只影响一期跳转项/聚合入口；二期既有菜单不传 roles，保持全量可见）
 * @param {Array} items 菜单树
 * @param {string[]} roleIds 当前可用的定稿角色ID集合（如 ['HQ-02','PJ-01']）
 */
export function filterPhase1ByRole(items = [], roleIds = []) {
  const set = new Set(roleIds || [])
  const isPhase1 = (item) => Boolean(item.externalJump || item.phase1Catalog)
  const visible = (item) => {
    if (!isPhase1(item)) return true
    const roles = item.roles || []
    if (!roles.length) return true // 未配置角色 = 全部登录用户
    return roles.some((role) => set.has(role))
  }
  return items
    .filter(visible)
    .map((item) =>
      item.children?.length
        ? { ...item, children: filterPhase1ByRole(item.children, roleIds) }
        : item,
    )
    .filter((item) => !item.children || item.children.length > 0)
}

/** 按层级排序子项（sortByLevel[level] 覆盖自然顺序） */
function sortChildren(items = [], level) {
  const hasOverride = items.some((item) => item.sortByLevel?.[level] != null)
  if (!hasOverride) return items
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => {
      const av = a.item.sortByLevel?.[level]
      const bv = b.item.sortByLevel?.[level]
      if (av == null && bv == null) return a.index - b.index
      if (av == null) return 1
      if (bv == null) return -1
      return av - bv
    })
    .map(({ item }) => item)
}

/** 应用层级名称覆盖 + 递归排序，返回新的展示树 */
export function resolveMenuTree(items = [], level = 'hq') {
  return items.map((item) => {
    const next = { ...item }
    const override = item.labelByLevel?.[level]
    if (override) next.label = override
    if (item.children?.length) {
      next.children = resolveMenuTree(sortChildren(item.children, level), level)
    }
    return next
  })
}

/** 按层级构建 key → path（L11 同名 key 在 HQ/项目各有一条，须分表索引） */
function buildKeyToPathMap(level) {
  const map = new Map()
  const walk = (items = []) => {
    for (const item of items) {
      if (item.path && !map.has(item.key)) map.set(item.key, item.path)
      if (item.children?.length) walk(item.children)
    }
  }
  walk(filterMenuByLevel(menuTree, level))
  for (const r of hiddenRoutes) {
    const key = r.sidebarKey || r.key
    if (!key || !r.path || map.has(key)) continue
    const isHqPath = r.path.startsWith('/hq/')
    if (level === MENU_SCOPE_HQ && isHqPath) map.set(key, r.path)
    if (level === MENU_SCOPE_PROJECT && !isHqPath) map.set(key, r.path)
  }
  return map
}

const hqKeyToPath = buildKeyToPathMap(MENU_SCOPE_HQ)
const projectKeyToPath = buildKeyToPathMap(MENU_SCOPE_PROJECT)

/** 把 sidebarKey 解析为当前层级的菜单 path（侧栏高亮） */
export function getMenuPathByKey(key, level = MENU_SCOPE_HQ) {
  if (!key) return ''
  const map = level === MENU_SCOPE_PROJECT ? projectKeyToPath : hqKeyToPath
  return map.get(key) || ''
}

/** 某路径在当前层级下的展示名（用于标签页标题，处理同 path 不同层名称） */
export function getMenuLabelByPath(path, level = 'hq') {
  const leaves = flattenMenuLeaves(filterMenuByLevel(menuTree, level))
  const hit = leaves.find((item) => item.path === path)
  if (!hit) return ''
  return hit.labelByLevel?.[level] || hit.label || ''
}

/** 收集某类包装组件的路由项（含实际内容组件） */
function collectWrappedItems(routeComponentName) {
  const fromTree = flattenMenuLeaves(menuTree).filter((item) => item.routeComponent === routeComponentName)
  const fromHidden = hiddenRoutes.filter((item) => item.routeComponent === routeComponentName)
  return [...fromTree, ...fromHidden]
}

/** 调度后台内容组件反查（CocAdminPageView 消费） */
export function getCocAdminItem(key) {
  const item = collectWrappedItems('CocAdminPageView').find((it) => it.key === key)
  if (!item) return null
  return {
    key,
    label: item.label,
    roles: item.roles || [],
    description: item.description || '',
    component: viewLoaders[item.component],
  }
}

/** 视频监控内容组件反查（VideoMonitorPageView 消费） */
export function getVideoMonitorItem(key) {
  const item = collectWrappedItems('VideoMonitorPageView').find((it) => it.key === key)
  if (!item) return null
  return {
    key,
    label: item.label,
    description: item.description || '',
    component: viewLoaders[item.component],
  }
}

/** 生成全部路由记录（供 router/index.js 使用） */
export function buildRoutes() {
  const seenPaths = new Set()
  const routes = []

  const addLeaf = (item) => {
    // 建管 APP 等顶层全屏页：不挂到 AdminLayout
    if (String(item.path || '').startsWith('/app')) return
    if (seenPaths.has(item.path)) return
    seenPaths.add(item.path)
    const isCocAdmin = item.routeComponent === 'CocAdminPageView'
    const isVideoMonitor = item.routeComponent === 'VideoMonitorPageView'
    routes.push({
      path: item.path.replace(/^\//, ''),
      name: item.name,
      component: viewLoaders[item.routeComponent || item.component],
      meta: {
        sidebarKey: item.sidebarKey || item.key,
        tabKey: item.sidebarKey || item.key,
        title: item.label,
        preserveTabQuery: item.preserveTabQuery,
        trackKind: item.trackKind,
        cocAdminKey: isCocAdmin ? item.key : undefined,
        videoMonitorKey: isVideoMonitor ? item.key : undefined,
      },
      props: item.phase1Catalog
        ? { catalog: item.phase1Catalog, pageTitle: item.label }
        : item.externalJump
          ? { externalJump: item.externalJump, pageTitle: item.label }
          : item.trackKind
            ? { kind: item.trackKind }
            : undefined,
    })
  }

  for (const leaf of flattenMenuLeaves(menuTree)) addLeaf(leaf)

  for (const r of hiddenRoutes) {
    if (seenPaths.has(r.path)) continue
    seenPaths.add(r.path)
    const isCocAdmin = r.routeComponent === 'CocAdminPageView'
    routes.push({
      path: r.path.replace(/^\//, ''),
      name: r.name,
      component: viewLoaders[r.routeComponent || r.component],
      redirect: r.redirect,
      meta: {
        sidebarKey: r.sidebarKey || r.key,
        tabKey: r.sidebarKey || r.key,
        title: r.label,
        tabTitle: r.tabTitle,
        preserveTabQuery: r.preserveTabQuery,
        confirmTabClose: r.confirmTabClose,
        cocAdminKey: isCocAdmin ? r.key : undefined,
      },
    })
  }

  return routes
}
