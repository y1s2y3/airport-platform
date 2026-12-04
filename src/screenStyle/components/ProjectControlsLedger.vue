<script setup>
import { computed, ref } from 'vue'
import { formatCompletionRate, formatInvestmentAmount, progressNodes } from '../projectControlsData.js'

const props = defineProps({
  section: { type: String, required: true },
  projects: { type: Array, required: true },
  project: { type: Object, default: null },
  filter: { type: String, default: '' },
  planId: { type: String, default: '' },
  detailId: { type: String, default: '' },
  period: { type: String, default: '' },
})
defineEmits(['project', 'plan', 'detail'])

const progressView = ref(props.filter || props.detailId ? 'nodes' : 'plan')
const sourceLinks = {
  plan: 'https://bim.szairport.com:58002/#/progress/construction/masterPlan',
  investment: 'https://bim.szairport.com:58002/#/investment/InvestmentFill',
}
const plans = computed(() => props.project?.constructionPlans || [])
const plan = computed(() => plans.value.find(item => item.id === props.planId))
const taskPlan = computed(() => props.detailId && plans.value.find(item => item.tasks.some(task => task.id === props.detailId)))
const selectedTask = computed(() => taskPlan.value ? taskPlan.value.tasks.find(task => task.id === props.detailId) : null)
const selectedContract = computed(() => props.project?.contracts?.find(contract => contract.id === props.detailId))

const cell = (value, tone = '') => ({ value, tone })
const variance = value => cell(formatInvestmentAmount(value, true), value < 0 ? 'hd-project-red' : '')
const status = node => cell(node?.label || '—', { overdue: 'hd-project-red', due: 'hd-project-amber' }[node?.tone])
const planCompleted = computed(() => plan.value?.tasks.filter(task => task.actual).length || 0)
const detailFields = computed(() => {
  const task = selectedTask.value
  if (task) return [
    ['施工总体计划', taskPlan.value.name], ['施工合同', taskPlan.value.contractName],
    ['计划开始日期', task.start], ['计划结束日期', task.plan],
    ['计划工期', task.duration == null ? null : `${task.duration} 天`], ['前置任务', task.predecessor],
    ['实际开始日期', task.actualStart], ['实际结束日期', task.actual],
    ['节点状态', task.label, status(task).tone], ['项目管理部门', props.project.department],
    ['负责人', task.owner], ['工作进展', task.note],
  ]
  const contract = selectedContract.value
  if (!contract) return []
  return [
    ['合同名称', contract.name], ['合同编号', contract.number], ['所属项目', props.project.fullName || props.project.name],
    ['统计期间', props.period], ['同期计划产值', formatInvestmentAmount(contract.plan) + ' 亿元'],
    ['累计上报产值', formatInvestmentAmount(contract.actual) + ' 亿元'],
    ['同期产值差额', formatInvestmentAmount(contract.variance, true) + ' 亿元', variance(contract.variance).tone],
    ['同期计划完成率', formatCompletionRate(contract.actual, contract.plan)],
  ]
})
const columns = computed(() => {
  if (props.section === 'investment') return props.project
    ? ['合同名称', '同期计划产值（亿元）', '累计上报产值（亿元）', '同期产值差额（亿元）']
    : ['项目名称', '年度计划产值（亿元）', '同期计划产值（亿元）', '累计上报产值（亿元）', '同期产值差额（亿元）', '年度完成率']
  return props.project
    ? ['节点名称', '计划完成日', '实际完成日', '状态', '工作进展']
    : ['项目名称', props.filter === 'upcoming' ? '30天内首个应完未完节点' : '待跟进关键节点',
      '计划完成日', '状态', '逾期未完节点', '未来30天应完未完', '责任部门']
})
const rows = computed(() => {
  if (props.section === 'investment') {
    if (props.project) return props.project.contracts.map(row => ({
      id: row.id, name: row.name, cells: [cell(formatInvestmentAmount(row.plan)), cell(formatInvestmentAmount(row.actual)), variance(row.variance)],
    }))
    return props.projects.map(project => ({
      name: project.name, project,
      cells: [cell(formatInvestmentAmount(project.annual)), cell(formatInvestmentAmount(project.plan)),
        cell(formatInvestmentAmount(project.actual)), variance(project.variance), cell(formatCompletionRate(project.actual, project.annual))],
    }))
  }
  if (props.project) return progressNodes(props.project, props.filter).map(node => ({
    id: node.id, name: node.name, cells: [cell(node.plan), cell(node.actual || '—'), status(node), cell(node.note || '—')],
  }))
  return props.projects.map(project => {
    const node = props.filter ? progressNodes(project, props.filter)[0] : project.nextNode
    return {
      name: project.name, project,
      cells: [cell(node?.name || '—'), cell(node?.plan || '—'), status(node),
        cell(project.overdue + ' 项', project.overdue ? 'hd-project-red' : ''),
        cell(project.upcoming + ' 项'), cell(project.department || '—')],
    }
  })
})
</script>

<template>
  <div v-if="project && section === 'progress' && !planId && !detailId" class="hd-tabs" role="group" aria-label="施工进度视图">
    <button type="button" :aria-pressed="progressView === 'plan'" @click="progressView = 'plan'">施工总体计划</button>
    <button type="button" :aria-pressed="progressView === 'nodes'" @click="progressView = 'nodes'">关键节点</button>
  </div>
  <div v-if="project && section === 'investment' && !detailId" class="hd-dialog-caption">
    <span>年度计划产值 {{ formatInvestmentAmount(project.annual) }} 亿元</span>
    <span>年度完成率 {{ formatCompletionRate(project.actual, project.annual) }}</span>
  </div>
  <p v-if="project && section === 'progress' && progressView === 'nodes' && filter && !detailId" class="hd-dialog-caption">
    {{ filter === 'overdue' ? '逾期未完节点' : '未来30天应完未完节点' }} · {{ rows.length }} 项
  </p>
  <div v-if="detailId" class="hd-task-detail hd-control-detail" role="region"
    :aria-label="section === 'progress' ? '施工任务详情' : '合同产值详情'">
    <h3>{{ selectedTask?.name || selectedContract?.name }}</h3>
    <dl class="hd-task-fields">
      <div v-for="[label, value, tone] in detailFields" :key="label">
        <dt>{{ label }}</dt><dd :class="tone">{{ value || '—' }}</dd>
      </div>
    </dl>
    <a v-if="selectedContract" class="hd-text-button hd-control-source" :href="sourceLinks.investment" target="_blank" rel="noopener noreferrer">打开一期投资数据填报</a>
  </div>
  <template v-else-if="plan">
    <div class="hd-dialog-caption hd-control-plan-caption">
      <strong>{{ plan.name }}</strong><span>{{ plan.contractName }}</span>
      <span>已完成 {{ planCompleted }} / {{ plan.tasks.length }} 项</span>
    </div>
    <div class="hd-table-wrap" role="region" tabindex="0" aria-label="施工总体计划任务表">
      <table v-if="plan.tasks.length">
        <thead><tr>
          <th scope="col">任务名称</th><th scope="col">计划开始日期</th><th scope="col">计划结束日期</th>
          <th scope="col">计划工期</th><th scope="col">节点状态</th><th scope="col">实际结束日期</th>
        </tr></thead>
        <tbody>
          <tr v-for="task in plan.tasks" :key="task.id">
            <td><button type="button" class="hd-text-button" :data-control-record="task.id" @click="$emit('detail', task.id)">{{ task.name }}</button></td>
            <td>{{ task.start || '—' }}</td><td>{{ task.plan || '—' }}</td><td>{{ task.duration == null ? '—' : task.duration + ' 天' }}</td>
            <td :class="status(task).tone">{{ task.label }}</td><td>{{ task.actual || '—' }}</td>
          </tr>
        </tbody>
      </table>
      <div v-else class="hd-dialog-empty">暂无施工计划任务</div>
    </div>
  </template>
  <template v-else-if="project && section === 'progress' && progressView === 'plan'">
    <div class="hd-dialog-caption hd-control-plan-caption">
      <span>共 {{ plans.length }} 份施工总体计划</span>
      <a class="hd-text-button" :href="sourceLinks.plan" target="_blank" rel="noopener noreferrer">打开一期施工总体计划报审</a>
    </div>
    <div class="hd-table-wrap" role="region" tabindex="0" aria-label="施工总体计划台账">
      <table v-if="plans.length">
        <thead><tr><th scope="col">总体计划名称</th><th scope="col">施工合同</th><th scope="col">合同编号</th><th scope="col">任务数</th></tr></thead>
        <tbody>
          <tr v-for="item in plans" :key="item.id">
            <td><button type="button" class="hd-text-button" :data-control-record="item.id" @click="$emit('plan', item.id)">{{ item.name }}</button></td>
            <td>{{ item.contractName }}</td><td>{{ item.contractNumber || '—' }}</td><td>{{ item.tasks.length }} 项</td>
          </tr>
        </tbody>
      </table>
      <div v-else class="hd-dialog-empty">暂无施工总体计划</div>
    </div>
  </template>
  <div v-else class="hd-table-wrap" role="region" tabindex="0" :aria-label="section === 'investment' ? '投资管理台账' : '施工进度台账'">
    <table v-if="rows.length">
      <thead><tr><th v-for="heading in columns" :key="heading" scope="col">{{ heading }}</th></tr></thead>
      <tbody><tr v-for="row in rows" :key="row.project?.id || row.id">
        <td>
          <button v-if="row.project" type="button" class="hd-text-button" :data-project="row.project.id"
            @click="$emit('project', row.project)">{{ row.name }}</button>
          <button v-else type="button" class="hd-text-button" :data-control-record="row.id"
            @click="$emit('detail', row.id)">{{ row.name }}</button>
        </td>
        <td v-for="(column, index) in row.cells" :key="columns[index + 1]" :class="column.tone">{{ column.value }}</td>
      </tr></tbody>
    </table>
    <div v-else class="hd-dialog-empty">当前条件下暂无数据</div>
  </div>
</template>
