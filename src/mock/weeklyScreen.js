/**
 * 数字周报 · 切页（大屏版）Mock 数据
 *
 * 形态：数据看板 / 数字周报 / 周报详情（切页），三页 = 系统使用统计 / COC调度统计 / 安质隐患统计
 * 口径：统计窗口支持「上周 / 上个月」切换；COC 部分单据/隐患/逾期取线上真实记录（截至 2026-12-03）
 * 来源：系统使用统计为线上登录日志抓取后整理的演示数据；COC 部分按数字周报既有演示口径构造
 * 说明：原型阶段前端本地 Mock（禁后端），接后端时整体替换本文件即可，字段口径需在 PRD 中补齐
 */

import { COC_PROD } from './cocProductionData'

import { USAGE_PROD } from './usageProductionData'

/** 统计窗口 */
export const SCREEN_WINDOWS = [
  { key: 'week', label: '上周', range: '2026-11-30 ~ 2026-12-06', rangeLabel: '11-30 ~ 12-06' },
  { key: 'month', label: '上个月', range: '2026-11-01 ~ 2026-11-30', rangeLabel: '11-01 ~ 11-30' },
]

/** 在建项目（与数字周报演示项目一致） */
export const SCREEN_PROJECTS = [
  'T2航站区配套',
  'T1航站区配套',
  '三跑道扩建',
  'T2空侧捷运线',
  '东北站坪',
  '综合配套区市政',
  '捷运线延长段',
  'T2航站楼基础',
]

const WK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function weekdayOf(date) {
  const [y, m, d] = date.split('-').map(Number)
  return WK[new Date(y, m - 1, d).getDay()]
}

/* ------------------------------------------------------------------ *
 * 一、系统使用统计（登录账号去重口径）
 * ------------------------------------------------------------------ */

const USAGE_WEEK_DAILY = [
  ['2026-11-30', 103, 315, true],
  ['2026-12-01', 80, 334, true],
  ['2026-12-02', 79, 207, true],
  ['2026-12-03', 90, 392, true],
  ['2026-12-04', 88, 368, true],
  ['2026-12-05', 60, 158, true],
  ['2026-12-06', 52, 143, true],
]

const USAGE_MONTH_DAILY = [
  ['2026-11-01', 21, 42, true],
  ['2026-11-02', 52, 285, true],
  ['2026-11-03', 61, 360, true],
  ['2026-11-04', 78, 426, true],
  ['2026-11-05', 86, 334, true],
  ['2026-11-06', 109, 561, true],
  ['2026-11-07', 64, 171, true],
  ['2026-11-08', 50, 145, true],
  ['2026-11-09', 24, 56, true],
  ['2026-11-10', 0, 0, false],
  ['2026-11-11', 0, 0, false],
  ['2026-11-12', 0, 0, false],
  ['2026-11-13', 0, 0, false],
  ['2026-11-14', 0, 0, false],
  ['2026-11-15', 0, 0, false],
  ['2026-11-16', 0, 0, false],
  ['2026-11-17', 0, 0, false],
  ['2026-11-18', 0, 0, false],
  ['2026-11-19', 0, 0, false],
  ['2026-11-20', 0, 0, false],
  ['2026-11-21', 0, 0, false],
  ['2026-11-22', 2, 3, true],
  ['2026-11-23', 93, 620, true],
  ['2026-11-24', 91, 521, true],
  ['2026-11-25', 89, 415, true],
  ['2026-11-26', 103, 463, true],
  ['2026-11-27', 107, 421, true],
  ['2026-11-28', 64, 143, true],
  ['2026-11-29', 55, 148, true],
  ['2026-11-30', 103, 315, true],
]

function buildDaily(raw) {
  return raw.map(([date, dau, logins, hasData]) => ({
    date,
    label: date.slice(5),
    weekday: weekdayOf(date),
    dau,
    logins,
    hasData,
  }))
}

const USAGE_WEEK = buildDaily(USAGE_WEEK_DAILY)
const USAGE_MONTH = buildDaily(USAGE_MONTH_DAILY)

function withRanking(base, key) {
  return { ...base, projectRank: USAGE_PROD[key].projects, moduleRank: USAGE_PROD[key].modules }
}

export const USAGE_STATS_PRE = {
  week: {
    days: 7,
    validDays: 7,
    gapDays: 0,
    gapRange: null,
    avg: 78.9,
    prevAvg: 86.0,
    unique: 217,
    totalLogins: 1917,
    avgLogins: 273.9,
    workdayAvg: 88.0,
    weekendAvg: 56.0,
    peak: { date: '2026-11-30', weekday: '周一', dau: 103 },
    daily: USAGE_WEEK,
    dist: [
      { label: '仅 1 天', value: 74 },
      { label: '2-3 天', value: 88 },
      { label: '4-5 天', value: 41 },
      { label: '6-7 天', value: 14 },
    ],
    top: [
      { account: 'admin', name: '系统管理员', cnt: 145, days: 7 },
      { account: 'COC', name: '指挥部大会议室调度专用', cnt: 92, days: 7 },
      { account: 'liyoutong', name: '李又通', cnt: 81, days: 7 },
      { account: 'coc_admin', name: 'COC调度专用', cnt: 58, days: 6 },
      { account: 'guodali', name: '郭大立', cnt: 38, days: 6 },
      { account: 'deng_bing', name: '邓冰', cnt: 30, days: 6 },
      { account: 'yinchao', name: '尹超', cnt: 28, days: 7 },
      { account: '15107358812', name: '李卓威（开发人员）', cnt: 28, days: 4 },
      { account: 'lixiaoming', name: '李晓明', cnt: 25, days: 6 },
      { account: 'peiyunlong', name: '裴云龙', cnt: 25, days: 5 },
    ],
  },
  month: {
    days: 30,
    validDays: 18,
    gapDays: 12,
    gapRange: ['2026-11-10', '2026-11-21'],
    avg: 69.6,
    prevAvg: null,
    unique: 269,
    totalLogins: 5643,
    avgLogins: 313.5,
    workdayAvg: null,
    weekendAvg: null,
    peak: { date: '2026-11-06', weekday: '周五', dau: 109 },
    daily: USAGE_MONTH,
    dist: [
      { label: '仅 1 天', value: 70 },
      { label: '2-3 天', value: 71 },
      { label: '4-7 天', value: 65 },
      { label: '8-14 天', value: 56 },
      { label: '15 天以上', value: 7 },
    ],
    top: [
      { account: 'admin', name: '系统管理员', cnt: 722, days: 15 },
      { account: 'liyoutong', name: '李又通', cnt: 641, days: 12 },
      { account: 'coc_admin', name: 'COC调度专用', cnt: 626, days: 17 },
      { account: 'luodexiang', name: '罗德祥', cnt: 161, days: 10 },
      { account: 'yinchao', name: '尹超', cnt: 106, days: 10 },
      { account: 'zheng_ruiyi', name: '郑锐意', cnt: 94, days: 15 },
      { account: 'chen_yunhao', name: '陈云浩', cnt: 86, days: 13 },
      { account: 'lixiaoming', name: '李晓明', cnt: 85, days: 15 },
      { account: 'lijia01', name: '李佳', cnt: 69, days: 13 },
      { account: 'niexiaoshuai', name: '聂小帅', cnt: 64, days: 3 },
    ],
  },
}

export const USAGE_STATS = {
  week: withRanking(USAGE_STATS_PRE.week, 'week'),
  month: withRanking(USAGE_STATS_PRE.month, 'month'),
}

/* ------------------------------------------------------------------ *
 * 二、COC 调度统计（仅统计在建项目）
 * ------------------------------------------------------------------ */

const COC_WEEK = {
  meetings: 3,
  meetingDates: ['11-30', '12-02', '12-04'],
  coverage: 8,
  inBuild: 8,
  taskOrders: 6,
  notices: 4,
  penalties: 3,
  hazards: 17,
  report: [
    { project: 'T2航站区配套', reported: 7, total: 7 },
    { project: '东北站坪', reported: 7, total: 7 },
    { project: 'T1航站区配套', reported: 6, total: 7 },
    { project: '三跑道扩建', reported: 6, total: 7 },
    { project: 'T2空侧捷运线', reported: 5, total: 7 },
    { project: 'T2航站楼基础', reported: 5, total: 7 },
    { project: '综合配套区市政', reported: 4, total: 7 },
    { project: '捷运线延长段', reported: 3, total: 7 },
  ],
  status: [
    { name: '待整改', value: 8 },
    { name: '待验收', value: 4 },
    { name: '待复查', value: 2 },
    { name: '已关闭', value: 3 },
  ],
  overdue: {
    total: 6,
    maxDays: 5,
    pending: 5,
    rows: [
      { project: 'T2航站区配套', title: '临边防护栏杆缺失', level: '较大', days: 5, status: '待整改' },
      { project: '综合配套区市政', title: '配电箱未上锁且无警示标识', level: '一般', days: 4, status: '待整改' },
      { project: '捷运线延长段', title: '高处作业未系安全带', level: '重大', days: 3, status: '待整改' },
      { project: 'T2空侧捷运线', title: '脚手架连墙件设置不足', level: '较大', days: 2, status: '待整改' },
      { project: '三跑道扩建', title: '动火作业看火人脱岗', level: '一般', days: 1, status: '待验收' },
      { project: 'T2航站楼基础', title: '裸土未覆盖产生扬尘', level: '一般', days: 1, status: '待整改' },
    ],
  },
}

const COC_MONTH = {
  meetings: 12,
  meetingDates: ['11-02', '11-04', '11-06', '11-09', '11-11', '11-13', '11-16', '11-18', '11-20', '11-23', '11-25', '11-27'],
  coverage: 8,
  inBuild: 8,
  taskOrders: 24,
  notices: 15,
  penalties: 9,
  hazards: 68,
  report: [
    { project: '东北站坪', reported: 28, total: 30 },
    { project: 'T2航站区配套', reported: 27, total: 30 },
    { project: 'T1航站区配套', reported: 26, total: 30 },
    { project: '三跑道扩建', reported: 22, total: 30 },
    { project: 'T2航站楼基础', reported: 21, total: 30 },
    { project: 'T2空侧捷运线', reported: 20, total: 30 },
    { project: '综合配套区市政', reported: 16, total: 30 },
    { project: '捷运线延长段', reported: 13, total: 30 },
  ],
  status: [
    { name: '待整改', value: 14 },
    { name: '待验收', value: 7 },
    { name: '待复查', value: 5 },
    { name: '已关闭', value: 42 },
  ],
  overdue: {
    total: 12,
    maxDays: 12,
    pending: 9,
    rows: [
      { project: '捷运线延长段', title: '高处作业未系安全带', level: '重大', days: 12, status: '待整改' },
      { project: '综合配套区市政', title: '配电箱未上锁且无警示标识', level: '一般', days: 9, status: '待整改' },
      { project: 'T2航站区配套', title: '临边防护栏杆缺失', level: '较大', days: 7, status: '待验收' },
      { project: 'T2空侧捷运线', title: '脚手架连墙件设置不足', level: '较大', days: 6, status: '待整改' },
      { project: '三跑道扩建', title: '动火作业看火人脱岗', level: '一般', days: 4, status: '待整改' },
      { project: 'T2航站楼基础', title: '洞口盖板未固定', level: '一般', days: 2, status: '待验收' },
      { project: 'T2航站区配套', title: '消防通道被材料占用', level: '一般', days: 3, status: '待整改' },
      { project: 'T1航站区配套', title: '临时用电线路拖地泡水', level: '较大', days: 3, status: '待整改' },
      { project: '东北站坪', title: '模板支撑架立杆间距超标', level: '较大', days: 2, status: '待复查' },
      { project: '三跑道扩建', title: '吊装作业警戒区未封闭', level: '重大', days: 2, status: '待整改' },
      { project: '综合配套区市政', title: '基坑边坡堆载超限', level: '较大', days: 1, status: '待复查' },
      { project: '捷运线延长段', title: '裸土未覆盖产生扬尘', level: '一般', days: 1, status: '待整改' },
    ],
  },
}

const HAZARD_TITLES = [
  '临边防护栏杆缺失',
  '配电箱未上锁且无警示标识',
  '高处作业未系安全带',
  '基坑边坡堆载超限',
  '消防通道被材料占用',
  '动火作业看火人脱岗',
  '脚手架连墙件设置不足',
  '裸土未覆盖产生扬尘',
  '临时用电线路拖地泡水',
  '吊装作业警戒区未封闭',
  '模板支撑架立杆间距超标',
  '洞口盖板未固定',
]

const HAZARD_LEVELS = ['一般', '较大', '重大']
const HAZARD_SOURCES = ['调度会交办', '项目日报', '现场巡查']

function pad2(n) {
  return String(n).padStart(2, '0')
}

/** 生成调度隐患明细，状态数量与指标卡严格一致 */
function buildHazardList(counts, offset) {
  const statuses = ['待整改', '待验收', '待复查', '已关闭']
  const list = []
  let index = 0
  statuses.forEach((status, si) => {
    for (let i = 0; i < counts[si]; i += 1) {
      const project = SCREEN_PROJECTS[(index + offset) % SCREEN_PROJECTS.length]
      list.push({
        no: `DDYH-${offset === 0 ? '2026W49' : '202611'}-${pad2(index + 1)}`,
        project,
        title: HAZARD_TITLES[(index + si) % HAZARD_TITLES.length],
        level: HAZARD_LEVELS[(index + offset) % HAZARD_LEVELS.length],
        status,
        source: HAZARD_SOURCES[index % HAZARD_SOURCES.length],
        foundAt: `2026-${offset === 0 ? '11' : '11'}-${pad2(24 + (index % 7))}`,
      })
      index += 1
    }
  })
  return list
}

/** 生成三类单据明细 */
function buildDocList(kind, count, offset) {
  const prefix = { task: 'RW', notice: 'TSH', penalty: 'CF' }[kind]
  const statusByKind = {
    task: ['待下发', '处理中', '已完成'],
    notice: ['待下发', '已下发', '已回复'],
    penalty: ['待下发', '处理中', '待验收', '已关闭'],
  }[kind]
  const typeByKind = {
    task: ['安全', '质量', '生态治理'],
    notice: ['安全', '质量'],
    penalty: ['安全', '质量'],
  }[kind]
  return Array.from({ length: count }, (_, i) => {
    const idx = i + offset
    return {
      no: `${prefix}-${offset === 0 ? '202612' : '202611'}-${pad2(i + 1)}`,
      project: SCREEN_PROJECTS[idx % SCREEN_PROJECTS.length],
      type: typeByKind[idx % typeByKind.length],
      status: statusByKind[idx % statusByKind.length],
      issuedAt: `2026-${offset === 0 ? '12' : '11'}-${pad2(1 + (idx % (offset === 0 ? 6 : 29)))}`,
    }
  })
}

/** 生成调度会议记录 */
function buildMeetingList(dates, offset) {
  const topics = ['周计划与危险作业调度', '隐患整改专题调度', '进度与资源协调', '监理例会问题交办']
  return dates.map((date, i) => ({
    no: `${offset === 0 ? 'W49' : '202611'}-${pad2(i + 1)}`,
    date,
    weekday: weekdayOf(`2026-${date.startsWith('12') ? '12' : '11'}-${date.slice(-2)}`),
    time: i % 2 === 0 ? '09:30-10:40' : '14:30-15:30',
    host: '指挥部 COC 调度中心',
    projectCount: offset === 0 ? [8, 5, 3][i] || 4 : 8 - (i % 4),
    topic: topics[i % topics.length],
    minutes: '已归档',
  }))
}

/** 生成逐日上报明细（前 reported 天已报，其余漏报，漏报集中在后段） */
function buildReportDetail(report, totalDays, startDate) {
  const map = {}
  report.forEach((row) => {
    map[row.project] = Array.from({ length: totalDays }, (_, i) => {
      const missed = i >= row.reported
      const dayOffset = i
      const d = new Date(startDate)
      d.setDate(d.getDate() + dayOffset)
      const date = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
      return { date: date.slice(5), weekday: weekdayOf(date), status: missed ? '漏报' : '已上报' }
    })
  })
  return map
}

function withDetails(base, offset) {
  const counts = base.status.map((item) => item.value)
  return {
    ...base,
    detail: {
      meetings: buildMeetingList(base.meetingDates, offset),
      taskOrders: buildDocList('task', base.taskOrders, offset),
      notices: buildDocList('notice', base.notices, offset),
      penalties: buildDocList('penalty', base.penalties, offset),
      hazards: buildHazardList(counts, offset),
      reportDetail: buildReportDetail(
        base.report,
        base.report[0]?.total || 7,
        offset === 0 ? new Date('2026-11-30T00:00:00') : new Date('2026-11-01T00:00:00'),
      ),
    },
  }
}

/** ② 逾期清单演示补值（线上真实逾期只有安全类若干条，补质量类与不同项目/天数，界面标注“含演示”） */
const COC_DEMO_OVERDUE = [
  { no: 'DHZ-20261120-013', project: 'T2航站区施工总承包项目1标段', title: '模板支撑架立杆间距超标', level: '重大', status: '待整改', days: 11, deadline: '2026-11-22', rectifier: '李坚', category: '安全' },
  { no: 'DHZ-20261124-006', project: 'T1航站楼地块土地整备项目', title: '幕墙预埋件位置偏差未复测', level: '较大', status: '待整改', days: 8, deadline: '2026-11-26', rectifier: '孙步红', category: '质量' },
  { no: 'DHZ-20261125-002', project: 'T2综合服务用房项目', title: '消防通道被材料占用', level: '一般', status: '待验收', days: 6, deadline: '2026-11-29', rectifier: '阮政鹏', category: '安全' },
  { no: 'DHZ-20261127-009', project: '深圳机场南区新国际货站二期（B4货站）', title: '混凝土试块留置组数不足', level: '较大', status: '待整改', days: 5, deadline: '2026-11-30', rectifier: '朱龙腾', category: '质量' },
  { no: 'DHZ-20261129-004', project: 'T2飞行区场道（一标段）', title: '临边防护栏杆缺失', level: '一般', status: '待整改', days: 3, deadline: '2026-12-02', rectifier: '黄杰安', category: '安全' },
]

export const COC_STATS = {
  week: withRealData(withDetails(COC_WEEK, 0), 'week'),
  month: withRealData(withDetails(COC_MONTH, 1), 'month'),
}

/**
 * 用正式环境调度后台真实单据覆盖演示值（来源：线上 COC 调度后台，截至 2026-12-03）
 * 会议与逐日上报暂无线上快照，仍用演示补值；单据/隐患/逾期/覆盖项目全部取真实记录。
 */


function withRealData(base, key) {
  const d = COC_PROD[key]
  const statusNames = ['待整改', '待验收', '待复查', '已关闭']
  const status = statusNames.map((name) => ({ name, value: d.hazards.filter((h) => h.status === name).length }))
  const rows = [...d.tasks, ...d.notices, ...d.penalties, ...d.hazards]
  const projects = Array.from(new Set(rows.map((x) => x.project)))
  const overdueRows = [...d.overdue.map((o) => ({
    no: o.no,
    project: o.project,
    title: o.description,
    level: o.level,
    days: o.days,
    status: o.status,
    deadline: o.deadline,
    rectifier: o.rectifier,
    category: (d.hazards.find((h) => h.no === o.no) || { type: '安全' }).type,
  })), ...COC_DEMO_OVERDUE]
  return {
    ...base,
    coverage: projects.length,
    inBuild: projects.length,
    taskOrders: d.tasks.length,
    notices: d.notices.length,
    penalties: d.penalties.length,
    hazards: d.hazards.length,
    status,
    overdue: {
      total: overdueRows.length,
      maxDays: overdueRows.length ? Math.max(...overdueRows.map((o) => o.days)) : 0,
      pending: overdueRows.filter((o) => o.status === '待整改').length,
      rows: overdueRows,
    },
    dataSource: COC_PROD.source,
    detail: {
      ...base.detail,
      taskOrders: d.tasks.map((x) => ({ ...x, issuedAt: x.issuedTime })),
      notices: d.notices.map((x) => ({ ...x, issuedAt: x.issuedTime })),
      penalties: d.penalties.map((x) => ({ ...x, issuedAt: x.issuedTime, type: x.unit })),
      hazards: d.hazards.map((x) => ({ ...x, title: x.description, source: x.type, foundAt: x.registeredTime })),
    },
  }
}

export const COC_STATUS_COLORS = {
  待整改: '#E8A33D',
  待验收: '#3D6BE5',
  待复查: '#7C5CD6',
  已关闭: '#2F9E8F',
}


/* ------------------------------------------------------------------ *
 * COC 调度会简报（按《COC调度会简报》模板产出：标题/导语/值班到岗/危险作业/隐患闭环/要求与提示）
 * ------------------------------------------------------------------ */
const BRIEF_PROJECTS = SCREEN_PROJECTS
const briefRows = (vals) =>
  BRIEF_PROJECTS.map((project, i) => {
    const row = vals[i % vals.length]
    return { project, ...row }
  })

export const COC_BRIEF = {
  week: {
    title: 'COC 调度会简报',
    dateText: '2026 年 12 月 6 日',
    intro:
      '12 月 5 日夜间，COC 调度 T2航站区配套、东北站坪、T1航站区配套、三跑道扩建、T2空侧捷运线、T2航站楼基础、综合配套区市政、捷运线延长段等项目，核实人员到岗、隐患闭环、夜间作业安排情况；12 月 6 日上午围绕航站区主体结构与场道工期节点召开专题调度会议。具体如下：',
    duty: [
      '12 月 5 日夜间，各项目值班人员均到岗履职，值班表已按要求报备。',
      '12 月 6 日上午，专题调度航站区主体结构、场道工期节点，指挥部对项目进度安排做了重要指示。',
    ],
    danger: [
      '12 月 5 日夜间，共 36 项危险作业，涉及动火、吊装、动土、高处、临时用电等，均按时报送。T2航站区配套动火作业，动火证及作业人员证件未在群内报备，已要求立即补报并由监理逐项核验。',
      '12 月 6 日，共 49 项危险作业，涉及动火、吊装、动土、高处、临时用电作业等，均按时报送。',
    ],
    hazards: [
      {
        key: 'supervision',
        title: '（一）监理例会安全隐患整改',
        summary:
          '截至 12 月 6 日，监理会议记录安全隐患共 198 条，已关闭 195 条，未整改 3 条，整改率 98.48%。T2航站楼基础整改率 60%，需重点关注，已下发提示单。',
        columns: [
          { prop: 'project', label: '项目' },
          { prop: 'total', label: '安全隐患总数', align: 'center' },
          { prop: 'closed', label: '已关闭', align: 'center' },
          { prop: 'open', label: '未整改', align: 'center' },
          { prop: 'rate', label: '整改率', align: 'center' },
        ],
        rows: [
          { project: 'T2航站区配套', total: 46, closed: 46, open: 0, rate: '100%' },
          { project: '东北站坪', total: 23, closed: 23, open: 0, rate: '100%' },
          { project: 'T2空侧捷运线', total: 20, closed: 20, open: 0, rate: '100%' },
          { project: 'T1航站区配套', total: 16, closed: 16, open: 0, rate: '100%' },
          { project: '三跑道扩建', total: 15, closed: 15, open: 0, rate: '100%' },
          { project: 'T2航站楼基础', total: 5, closed: 3, open: 2, rate: '60%' },
          { project: '综合配套区市政', total: 4, closed: 3, open: 1, rate: '75%' },
          { project: '捷运线延长段', total: 2, closed: 2, open: 0, rate: '100%' },
        ],
      },
      {
        key: 'quality',
        title: '（二）质量巡检隐患整改',
        summary: '截至 12 月 6 日，质量巡检发现隐患共 58 条，已整改 48 条，未整改 10 条，整改率 82.76%。三跑道扩建整改率 44%，需重点关注，已下发提示单。',
        columns: [
          { prop: 'project', label: '项目' },
          { prop: 'total', label: '隐患总数', align: 'center' },
          { prop: 'closed', label: '已整改', align: 'center' },
          { prop: 'open', label: '未整改', align: 'center' },
          { prop: 'rate', label: '整改率', align: 'center' },
        ],
        rows: [
          { project: '三跑道扩建', total: 18, closed: 8, open: 10, rate: '44%' },
          { project: '捷运线延长段', total: 14, closed: 14, open: 0, rate: '100%' },
          { project: 'T2航站楼基础', total: 13, closed: 13, open: 0, rate: '100%' },
          { project: 'T2航站区配套', total: 13, closed: 13, open: 0, rate: '100%' },
        ],
      },
      {
        key: 'video',
        title: '（三）视频巡检隐患处置',
        summary: '截至 12 月 6 日，视频巡检共发现 111 条，已关闭 105 条，处置率 94.59%；1 日内完成处置 5 条，未按期处置 2 条，需重点关注，已下发提示单。',
        columns: [
          { prop: 'no', label: '序号' },
          { prop: 'time', label: '登记时间' },
          { prop: 'project', label: '项目' },
          { prop: 'desc', label: '隐患描述' },
          { prop: 'status', label: '处理状态' },
        ],
        rows: [
          { no: 1, time: '12-05 16:35', project: 'T2航站区配套', desc: '临边防护栏杆缺失，未设置警示标识', status: '已处理' },
          { no: 2, time: '12-05 15:45', project: 'T2空侧捷运线', desc: '积水未及时抽排，现场通行受阻', status: '处理中' },
        ],
      },
      {
        key: 'site',
        title: '（四）施工现场安全巡检闭环',
        summary: '截至 12 月 6 日，施工现场安全巡检共 407 条，已闭环 304 条，未闭环 103 条，当日复核 40 条，闭环率 74.69%。三跑道扩建闭环率 66.67%，需重点关注，已下发提示单。',
        columns: [
          { prop: 'project', label: '项目' },
          { prop: 'total', label: '巡检总数', align: 'center' },
          { prop: 'closed', label: '已闭环', align: 'center' },
          { prop: 'open', label: '未闭环', align: 'center' },
          { prop: 'rate', label: '闭环率', align: 'center' },
        ],
        rows: [
          { project: 'T2航站区配套', total: 83, closed: 78, open: 5, rate: '93.98%' },
          { project: '三跑道扩建', total: 72, closed: 48, open: 24, rate: '66.67%' },
          { project: 'T2航站区配套', total: 58, closed: 44, open: 14, rate: '75.86%' },
          { project: '东北站坪', total: 47, closed: 40, open: 7, rate: '85.11%' },
          { project: 'T2航站楼基础', total: 33, closed: 31, open: 2, rate: '93.94%' },
          { project: 'T1航站区配套', total: 26, closed: 24, open: 2, rate: '92.31%' },
          { project: '综合配套区市政', total: 20, closed: 19, open: 1, rate: '95.00%' },
          { project: '捷运线延长段', total: 16, closed: 15, open: 1, rate: '93.75%' },
        ],
      },
    ],
    notes: [
      '三跑道扩建、T2航站楼基础须于 12 月 8 日前完成剩余隐患整改，并提交整改闭环材料。',
      '各项目夜间危险作业须提前一日在 COC 调度群报备，动火作业须同步上传动火证与作业人员证件。',
      '综合服务用房、涉铁市政及桩基础整改率偏低，请项目负责人牵头督办，指挥部将纳入下周调度通报。',
    ],
  },
}
COC_BRIEF.month = COC_BRIEF.week

/* ------------------------------------------------------------------ *
 * 三、安质隐患统计（安全巡检 / 质量巡检，仅统计在建项目）
 * ------------------------------------------------------------------ */

const SAFETY_TYPE_PATTERN = ['临边防护', '临时用电', '临边防护', '高处作业', '临边防护', '动火作业', '临时用电', '脚手架与操作平台', '其他']
const SAFETY_TYPE_TITLES = {
  临边防护: ['临边防护栏杆缺失', '洞口盖板未固定'],
  临时用电: ['配电箱未上锁且无警示标识', '临时用电线路拖地泡水'],
  高处作业: ['高处作业未系安全带', '吊装作业警戒区未封闭'],
  动火作业: ['动火作业看火人脱岗', '消防通道被材料占用'],
  脚手架与操作平台: ['脚手架连墙件设置不足', '模板支撑架立杆间距超标'],
  其他: ['裸土未覆盖产生扬尘', '基坑边坡堆载超限'],
}
const SAFE_LEVELS = ['重大隐患', '重点关注的一般隐患', '一般隐患']
const QUAL_LEVELS = ['A', 'B', 'C']
const SAFETY_LEVEL_PATTERN = [
  '一般隐患', '一般隐患', '重点关注的一般隐患', '一般隐患', '重点关注的一般隐患', '重大隐患',
]

const SAFETY_BASE = {
  week: {
    days: 7,
    done: [7, 6, 6, 5, 6, 4, 7, 6],
    hazards: [4, 3, 4, 5, 3, 6, 3, 3],
    closed: [3, 2, 3, 3, 2, 4, 2, 2],
    overdue: [
      { project: '综合配套区市政', title: '配电箱未上锁且无警示标识', level: '一般', days: 6, status: '待整改' },
      { project: 'T2空侧捷运线', title: '脚手架连墙件设置不足', level: '较大', days: 4, status: '待整改' },
      { project: '捷运线延长段', title: '高处作业未系安全带', level: '重大', days: 3, status: '待整改' },
      { project: 'T2航站区配套', title: '临边防护栏杆缺失', level: '较大', days: 2, status: '待验收' },
      { project: 'T2航站楼基础', title: '裸土未覆盖产生扬尘', level: '一般', days: 1, status: '待整改' },
    ],
  },
  month: {
    days: 30,
    done: [28, 26, 25, 22, 24, 20, 30, 30],
    hazards: [16, 14, 16, 18, 14, 20, 12, 16],
    closed: [13, 11, 12, 14, 11, 16, 10, 12],
    overdue: [
      { project: '捷运线延长段', title: '高处作业未系安全带', level: '重大', days: 18, status: '待整改' },
      { project: '综合配套区市政', title: '配电箱未上锁且无警示标识', level: '一般', days: 15, status: '待整改' },
      { project: 'T2空侧捷运线', title: '脚手架连墙件设置不足', level: '较大', days: 12, status: '待整改' },
      { project: 'T2航站区配套', title: '临边防护栏杆缺失', level: '较大', days: 10, status: '待验收' },
      { project: '三跑道扩建', title: '动火作业看火人脱岗', level: '一般', days: 8, status: '待整改' },
      { project: 'T2航站楼基础', title: '洞口盖板未固定', level: '一般', days: 7, status: '待验收' },
      { project: 'T1航站区配套', title: '临时用电线路拖地泡水', level: '较大', days: 6, status: '待整改' },
      { project: '东北站坪', title: '模板支撑架立杆间距超标', level: '较大', days: 5, status: '待复查' },
      { project: 'T2航站区配套', title: '消防通道被材料占用', level: '一般', days: 4, status: '待整改' },
      { project: '综合配套区市政', title: '基坑边坡堆载超限', level: '较大', days: 3, status: '待整改' },
      { project: 'T2空侧捷运线', title: '吊装作业警戒区未封闭', level: '重大', days: 2, status: '待复查' },
      { project: '捷运线延长段', title: '裸土未覆盖产生扬尘', level: '一般', days: 1, status: '待整改' },
    ],
  },
}

const SAFETY_LEVEL_COLORS = {
  重大隐患: '#C0392B',
  重点关注的一般隐患: '#E8A33D',
  一般隐患: '#98A2B3',
  A: '#C0392B',
  B: '#E8A33D',
  C: '#98A2B3',
}

function countBy(list, key) {
  return list.reduce((map, item) => {
    map[item[key]] = (map[item[key]] || 0) + 1
    return map
  }, {})
}


/** 隐患现场照片（原型占位图，内联 SVG；接后端后替换为真实附件 URL） */
const HAZARD_PHOTO_SVG = (accent, a, b, c) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="72"><rect width="96" height="72" fill="#F4F6F9"/><path d="M0 58 H96" stroke="#D6DCE5" stroke-width="2"/><path d="M12 58 V${a} M30 58 V${b} M48 58 V${c}" stroke="${accent}" stroke-width="5" stroke-linecap="round"/><path d="M10 34 H66" stroke="${accent}" stroke-width="4" stroke-linecap="round"/><circle cx="76" cy="22" r="9" fill="none" stroke="#8FA6BC" stroke-width="2"/></svg>`,
  )}`
const HAZARD_PHOTO_MAP = {
  临边防护: [HAZARD_PHOTO_SVG('#C0392B', 20, 26, 22), HAZARD_PHOTO_SVG('#8F0045', 26, 20, 24)],
  临时用电: [HAZARD_PHOTO_SVG('#E8A33D', 24, 18, 28)],
  高处作业: [HAZARD_PHOTO_SVG('#7C5CD6', 18, 30, 20)],
  动火作业: [HAZARD_PHOTO_SVG('#C0392B', 22, 22, 26)],
  脚手架与操作平台: [HAZARD_PHOTO_SVG('#2F7F8F', 28, 22, 18)],
  其他: [HAZARD_PHOTO_SVG('#98A2B3', 20, 24, 22)],
}

function buildSafety(windowKey) {
  const cfg = SAFETY_BASE[windowKey]
  const prefix = windowKey === 'week' ? 'AQYH-W49' : 'AQYH-202611'
  const start = windowKey === 'week' ? new Date('2026-11-30T00:00:00') : new Date('2026-11-01T00:00:00')
  const list = []
  let idx = 0
  let pendingIdx = 0

  SCREEN_PROJECTS.forEach((project, p) => {
    const total = cfg.hazards[p]
    const closed = cfg.closed[p]
    for (let i = 0; i < total; i += 1) {
      let status = '已关闭'
      if (i >= closed) {
        status = ['待整改', '待验收', '待复查'][pendingIdx % 3]
        pendingIdx += 1
      }
      const d = new Date(start)
      d.setDate(d.getDate() + (idx % cfg.days))
      const type = SAFETY_TYPE_PATTERN[idx % SAFETY_TYPE_PATTERN.length]
      const titles = SAFETY_TYPE_TITLES[type] || ['隐患描述待补充']
      list.push({
        no: `${prefix}-${pad2(idx + 1)}`,
        project,
        category: idx % 3 === 0 ? '质量' : '安全',
        type,
        title: titles[idx % titles.length],
        level:
          (idx % 3 === 0 ? QUAL_LEVELS : SAFE_LEVELS)[
            idx % (idx % 3 === 0 ? QUAL_LEVELS.length : SAFE_LEVELS.length)
          ],
        status,
        foundAt: `${d.getMonth() + 1}-${pad2(d.getDate())}`,
      })
      idx += 1
    }
  })

  const taskShould = SCREEN_PROJECTS.length * cfg.days
  const taskDone = cfg.done.reduce((sum, v) => sum + v, 0)
  const hazards = list.length
  const closed = list.filter((h) => h.status === '已关闭').length
  const levelMap = countBy(list, 'level')
  const typeMap = countBy(list, 'type')
  const types = Object.keys(typeMap)
    .map((name) => ({ name, value: typeMap[name] }))
    .sort((a, b) => b.value - a.value)
  const top5 = types.slice(0, 5)
  const restValue = types.slice(5).reduce((sum, item) => sum + item.value, 0)
  const typeRank = restValue ? [...top5, { name: '其他', value: restValue }] : top5

  const projects = SCREEN_PROJECTS.map((project, p) => {
    const projectHazards = list.filter((h) => h.project === project)
    const projectClosed = projectHazards.filter((h) => h.status === '已关闭').length
    return {
      project,
      should: cfg.days,
      done: cfg.done[p],
      taskRate: Number(((cfg.done[p] / cfg.days) * 100).toFixed(1)),
      hazards: projectHazards.length,
      closed: projectClosed,
      rate: Number(((projectClosed / (projectHazards.length || 1)) * 100).toFixed(1)),
    }
  })

  const RECTIFIERS = ['黄杰安', '尹超', '阮政鹏', '孙步红', '朱龙腾', '李坚']
  const overdueRows = cfg.overdue.map((row, i) => {
    const hit = list.find((h) => h.title === row.title) || {}
    const due = new Date('2026-12-06T00:00:00')
    due.setDate(due.getDate() - row.days)
    return {
      ...row,
      no: hit.no || `AQYH-${prefix.split('-')[1]}-${pad2(90 + i)}`,
      category: hit.category || '安全',
      level: hit.level || row.level,
      rectifier: RECTIFIERS[i % RECTIFIERS.length],
      photos: HAZARD_PHOTO_MAP[hit.type] || HAZARD_PHOTO_MAP['其他'],
      deadline: `${due.getFullYear()}-${pad2(due.getMonth() + 1)}-${pad2(due.getDate())}`,
      foundAt: hit.foundAt || '',
    }
  })
  return {
    days: cfg.days,
    inBuild: SCREEN_PROJECTS.length,
    taskShould,
    taskDone,
    taskRate: Number(((taskDone / taskShould) * 100).toFixed(1)),
    hazards,
    closed,
    rate: Number(((closed / (hazards || 1)) * 100).toFixed(1)),
    safeCount: list.filter((h) => h.category === '安全').length,
    qualityCount: list.filter((h) => h.category === '质量').length,
    levels: [...SAFE_LEVELS, ...QUAL_LEVELS]
      .map((name) => ({ name, value: levelMap[name] || 0, color: SAFETY_LEVEL_COLORS[name] }))
      .filter((item) => item.value > 0),
    types: typeRank,
    status: ['待整改', '待验收', '待复查', '已关闭'].map((name) => ({
      name,
      value: list.filter((h) => h.status === name).length,
    })),
    overdue: {
      total: overdueRows.length,
      maxDays: Math.max(...overdueRows.map((row) => row.days)),
      pending: overdueRows.filter((row) => row.status === '待整改').length,
      rows: overdueRows,
    },
    projects,
    detail: {
      hazards: list,
      tasks: projects.map((p) => ({ project: p.project, should: p.should, done: p.done, rate: p.taskRate })),
      projects,
      overdue: overdueRows,
    },
  }
}

export const SAFETY_STATS = {
  week: buildSafety('week'),
  month: buildSafety('month'),
}

/** 切页三页定义 */
export const SCREEN_PAGES = [
  { key: 'usage', index: '①', label: '系统使用统计' },
  { key: 'coc', index: '②', label: 'COC调度统计' },
  { key: 'safety', index: '③', label: '安质隐患统计' },
]
