import { dashboardDemoProjects } from './mock/projectDashboardDemoProjects.js'
import { additionalProgress } from './mock/projectProgressDashboardDemo.js'

const DAY_MS = 86_400_000
const amountFormatter = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 1, maximumFractionDigits: 2 })

export const investmentSeries = [
  { key: 'plan', label: '同期计划产值', color: '#5eaaff' },
  { key: 'actual', label: '累计上报产值', color: '#4ad8e6' },
]

// 一期业务未接入。金额以万元存储，节点日期按当前大屏统计日平移。
const demo = {
  'p-000': {
    annual: 360_000, department: 'T2项目部',
    constructionContract: '航站楼主体工程施工合同',
    contracts: [['航站楼主体工程', 200_000, 170_000], ['飞行区配套工程', 110_000, 98_000]],
    nodes: [
      ['航站楼基础验收', -7, null, '验收资料整理中', -9],
      ['首段钢筋验收', -2, null, '现场复核中', -3],
      ['主体首段浇筑', 9, null, '已排定施工窗口', 7, '首段钢筋验收'],
      ['钢结构首吊', 27, null, '吊装条件准备中', 26],
    ],
  },
  'p-001': {
    annual: 150_000, department: 'T1项目部',
    constructionContract: '航站区改造工程施工合同',
    contracts: [['航站区改造工程', 80_000, 74_000], ['陆侧配套工程', 40_000, 37_000]],
    nodes: [['工程开工', -5, -5, '已完成'], ['地下室底板浇筑', 6, null, '施工准备中'], ['主体首段浇筑', 17, null, '按施工计划推进']],
  },
  'p-003': {
    annual: 100_000, department: '三跑道项目部',
    constructionContract: '飞行区工程施工合同',
    contracts: [['飞行区场道工程', 50_000, 53_000], ['助航灯光工程', 30_000, 33_000]],
    nodes: [['助航灯光验收', -1, -1, '已完成'], ['飞行区道面验收', 18, null, '组织验收准备']],
  },
  'p-pump-002': {
    annual: 30_000, department: 'T2项目部',
    constructionContract: '雨水泵站施工合同',
    contracts: [['雨水泵站施工', 25_000, 27_000]],
    nodes: [['泵站设备安装', 36, null, '设备到场准备中']],
  },
  'p-east-apron': {
    annual: 45_000, department: '飞行区项目部',
    constructionContract: '站坪工程施工合同',
    contracts: [['站坪工程', 30_000, 26_000]],
    nodes: [['站坪工程开工', 40, null, '开工资料准备中']],
  },
}

export function formatInvestmentAmount(value, signed = false) {
  if (value == null) return '—'
  return (signed && value > 0 ? '+' : '') + amountFormatter.format(value / 10_000)
}

export function formatCompletionRate(actual, plan) {
  return actual != null && plan > 0 ? (actual / plan * 100).toFixed(1) + '%' : '—'
}

function describeNode(days, actual) {
  if (actual) return { label: '已完成', tone: 'done' }
  if (days < 0) return { label: `逾期 ${-days} 天`, tone: 'overdue' }
  if (days === 0) return { label: '今日到期', tone: 'due' }
  return { label: `剩 ${days} 天`, tone: days <= 7 ? 'due' : '' }
}

export function progressNodes(row, filter) {
  if (filter === 'overdue') return row.nodes.filter(node => !node.actual && node.days < 0)
  if (filter === 'upcoming') return row.nodes.filter(node => !node.actual && node.days >= 0 && node.days < 30)
  return row.nodes
}

export function getProjectControls(projects, today) {
  const day = Date.parse(today + 'T00:00:00Z')
  const dateAt = offset => new Date(day + offset * DAY_MS).toISOString().slice(0, 10)
  const [year, month] = today.split('-').map(Number)
  const period = new Date(Date.UTC(year, month - 1, 0)).toISOString().slice(0, 7)
  const investment = projects.flatMap(project => {
    const source = demo[project.id]
    if (!source) return []
    const contracts = source.contracts.map(([name, plan, actual], index) => ({
      id: `${project.id}-contract-${index + 1}`, name, plan, actual, variance: actual - plan,
    }))
    const plan = contracts.reduce((total, item) => total + item.plan, 0)
    const actual = contracts.reduce((total, item) => total + item.actual, 0)
    return [{
      id: project.id, name: project.name, fullName: project.fullName,
      annual: source.annual, plan, actual, variance: actual - plan, contracts,
    }]
  }).sort((a, b) => a.variance - b.variance || b.plan - a.plan)
  const progressProjects = new Map([...dashboardDemoProjects, ...projects].map(project => [project.id, project]))
  const progress = [...progressProjects.values()].flatMap(project => {
    const source = demo[project.id]
    const supplement = additionalProgress[project.id]
    if (!source && !supplement) return []
    const [department, ...plan] = supplement || [source.department, ...source.nodes]
    const nodes = plan.map(([name, days, completed, note, start, predecessor], index) => {
      const actual = completed == null || completed > 0 ? '' : dateAt(completed)
      return {
        id: `${project.id}-node-${index + 1}`, name, days, plan: dateAt(days), actual, note, predecessor,
        start: start == null ? '' : dateAt(start), duration: start == null ? null : days - start + 1,
        ...describeNode(days, actual),
      }
    }).sort((a, b) => a.days - b.days)
    const contractName = source?.constructionContract || `${project.name}施工合同`
    const row = {
      id: project.id, name: project.name, fullName: project.fullName,
      department, nodes, nextNode: nodes.find(node => !node.actual),
      constructionPlans: [{ id: `${project.id}-construction`, contractName, name: `${contractName.replace(/合同$/, '')}总体计划`, tasks: nodes }],
    }
    return [{ ...row, overdue: progressNodes(row, 'overdue').length, upcoming: progressNodes(row, 'upcoming').length }]
  }).sort((a, b) => (a.nextNode?.days ?? Infinity) - (b.nextNode?.days ?? Infinity))
  const sum = (rows, key) => rows.length ? rows.reduce((total, item) => total + item[key], 0) : null
  const annual = sum(investment, 'annual')
  const actual = sum(investment, 'actual')
  const variance = sum(investment, 'variance')
  const annualRate = formatCompletionRate(actual, annual)
  const overdue = sum(progress, 'overdue')
  const overdueProjects = progress.filter(row => row.overdue > 0).length
  return {
    period, investment, progress,
    investmentCards: [
      { id: 'annual', label: '年度计划产值', value: formatInvestmentAmount(annual), unit: '亿元' },
      { id: 'actual', label: '年内累计上报产值', value: formatInvestmentAmount(actual), unit: '亿元',
        note: annualRate === '—' ? '' : `年度完成率 ${annualRate}` },
      { id: 'variance', label: '同期产值差额', value: formatInvestmentAmount(variance, true), unit: '亿元', tone: variance < 0 ? 'red' : '' },
    ],
    progressCards: [
      { id: 'overdueProjects', metric: 'overdue', label: '逾期涉及项目', value: overdue == null ? '—' : overdueProjects,
        unit: '个', tone: overdueProjects > 0 ? 'red' : '' },
      { id: 'overdue', label: '逾期未完节点', value: overdue ?? '—', unit: '项', tone: overdue > 0 ? 'red' : '' },
      { id: 'upcoming', label: '未来30天应完未完', value: sum(progress, 'upcoming') ?? '—', unit: '项', tone: 'amber' },
    ],
  }
}

