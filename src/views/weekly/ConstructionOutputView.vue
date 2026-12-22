<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { Plus } from '@element-plus/icons-vue'
import { useCurrentProject } from '../../composables/useCurrentProject.js'
import { getProjectSelectOptions } from '../../mock/projectBasicInfo.js'
import {
  bindOutputContracts, currentOutputPeriod, formatOutput, OUTPUT_BASE_YEAR, OUTPUT_STORAGE_KEY, outputInput,
  outputRatio, outputRows, outputWeeks, parseOutput, projectOutputReport, readOutputStore, saveOutputContract,
  saveOutputReport, summarizeOutputRows,
} from '../../mock/constructionOutput.js'

const { isHqSelected, selectedProjectId, headerProjectLabel } = useCurrentProject()
const current = currentOutputPeriod()
const year = ref(Math.max(OUTPUT_BASE_YEAR, current.year))
const week = ref(current.year >= OUTPUT_BASE_YEAR ? current.week : 1)
const title = computed(() => isHqSelected.value ? '施工产值汇总' : '施工产值上报')
const yearOptions = Array.from({ length: Math.max(2, current.year - OUTPUT_BASE_YEAR + 2) }, (_, index) => OUTPUT_BASE_YEAR + index)
const weekGroups = computed(() => Object.groupBy(outputWeeks(year.value), period => period.month))
const store = ref(readOutputStore())
const projects = computed(() => getProjectSelectOptions())
const projectNames = computed(() => new Map(projects.value.map(project => [project.id, project.shortName || project.name])))
const groupFilter = ref('')
const activeTab = ref('projects')
const inputs = ref({})
const loadedVersion = ref(0)
const saving = ref(false)
const contractDialog = ref(false)
const contractDraft = ref({})
const binding = ref(null)
const bindingProject = ref('')

const sourceRows = computed(() => outputRows(store.value, year.value, week.value))
const report = computed(() => projectOutputReport(store.value, selectedProjectId.value, year.value, week.value))
const locked = computed(() => report.value?.status === 'submitted')
const projectRows = computed(() => sourceRows.value.filter(row => row.projectId === selectedProjectId.value))
const groups = computed(() => [...new Set(sourceRows.value.map(row => row.group))])
const filteredRows = computed(() => groupFilter.value ? sourceRows.value.filter(row => row.group === groupFilter.value) : sourceRows.value)
const findGroupRows = (group) => filteredRows.value.filter(row => row.group === group)
const summaryRows = computed(() => groups.value.filter(group => !groupFilter.value || group === groupFilter.value).map(group => {
  const rows = findGroupRows(group)
  const summary = summarizeOutputRows(rows)
  const unresolved = rows.filter(row => !row.projectId)
  const submitted = rows.filter(row => row.status === '已上报').length
  const status = submitted === rows.length ? '已上报' : summary.received === rows.length ? '已有周记录'
    : summary.received ? '部分有记录' : '未上报'
  return { group, ...summary, unresolved, status, submitted }
}))

const parsedInputs = computed(() => Object.fromEntries(Object.entries(inputs.value).map(([id, text]) => {
  try { return [id, parseOutput(text)] } catch { return [id, null] }
})))
const previewRows = computed(() => isHqSelected.value ? [] : locked.value ? projectRows.value
  : outputRows(store.value, year.value, week.value, { draftProjectId: selectedProjectId.value, draftInputs: parsedInputs.value })
    .filter(row => row.projectId === selectedProjectId.value))
const displayRows = computed(() => isHqSelected.value ? filteredRows.value : previewRows.value)
const totals = computed(() => summarizeOutputRows(displayRows.value))
const projectStatus = computed(() => locked.value ? '已上报' : report.value ? '草稿' : projectRows.value.some(row => row.weekly != null) ? '已有导入记录' : '未上报')
const statusTone = status => status === '已上报' ? 'success' : status === '未上报' ? 'info' : 'warning'

function loadPeriod() {
  if (isHqSelected.value) return
  const saved = report.value
  inputs.value = Object.fromEntries(projectRows.value.map(row => [row.id,
    outputInput(saved && Object.hasOwn(saved.values, row.id) ? saved.values[row.id] : row.weekly),
  ]))
  loadedVersion.value = saved?.version || 0
}

watch([selectedProjectId, year, week], loadPeriod, { immediate: true })
watch(selectedProjectId, () => {
  contractDialog.value = false
  binding.value = null
})

function changeYear(value) {
  year.value = value
  week.value = value === current.year ? current.week : outputWeeks(value).at(-1).week
  groupFilter.value = ''
}

function refreshStoredData(event) {
  if (event.key === OUTPUT_STORAGE_KEY || event.key === null) store.value = readOutputStore()
}

onMounted(() => window.addEventListener('storage', refreshStoredData))
onUnmounted(() => window.removeEventListener('storage', refreshStoredData))

async function saveReport(submit) {
  if (saving.value || locked.value || isHqSelected.value) return
  const details = { projectId: selectedProjectId.value, year: year.value, week: week.value, inputs: { ...inputs.value }, version: loadedVersion.value, submit }
  if (submit) {
    if (previewRows.value.some(row => parsedInputs.value[row.id] == null)) {
      ElMessage.warning('请填写有效的本周产值，无产值的合同填 0')
      return
    }
    try {
      await ElMessageBox.confirm(`确认上报 ${year.value} 年第 ${week.value} 周产值 ${formatOutput(totals.value.weekly)} 万元？`,
        '提交周报', { confirmButtonText: '提交上报', cancelButtonText: '返回核对', type: 'warning' })
    } catch { return }
  }
  saving.value = true
  try {
    store.value = await saveOutputReport(details)
    loadPeriod()
    ElMessage.success(submit ? '已提交上报，指挥部汇总已更新' : '草稿已保存')
  } catch (error) { ElMessage.error(error.message) }
  finally { saving.value = false }
}

function showContract(row) {
  contractDraft.value = {
    id: row?.id, name: row?.name || '', contractAmount: outputInput(row?.contractAmount),
    opening: outputInput(row?.opening), budget: outputInput(row?.budget),
  }
  contractDialog.value = true
}

async function saveContract() {
  if (isHqSelected.value || saving.value || locked.value) return
  saving.value = true
  try {
    store.value = await saveOutputContract(selectedProjectId.value, projectRows.value[0]?.group || headerProjectLabel.value, year.value, contractDraft.value)
    contractDialog.value = false
    ElMessage.success('合同已保存')
  } catch (error) { ElMessage.error(error.message) }
  finally { saving.value = false }
}

function showGroup(group) {
  groupFilter.value = group
  activeTab.value = 'contracts'
}

function showBinding(row) {
  binding.value = row
  bindingProject.value = ''
}

async function saveBinding() {
  if (!isHqSelected.value || !binding.value || !bindingProject.value || saving.value) return
  saving.value = true
  try {
    store.value = await bindOutputContracts(binding.value.unresolved.map(row => row.id), bindingProject.value)
    binding.value = null
    ElMessage.success('合同已关联，可在对应项目填报')
  } catch (error) { ElMessage.error(error.message) }
  finally { saving.value = false }
}
</script>

<template>
  <section class="page-card output-weekly" :aria-label="title">
    <div class="page-breadcrumb">项目管控 / {{ title }}</div>
    <header class="output-heading">
      <div>
        <h1>{{ title }}</h1>
        <p>{{ isHqSelected ? '工程指挥部' : headerProjectLabel }} · 按施工合同统计 · 金额单位为万元</p>
      </div>
      <el-tag v-if="!isHqSelected" :type="statusTone(projectStatus)">{{ projectStatus }}</el-tag>
    </header>

    <div class="output-toolbar">
      <label>统计年度 <el-select :model-value="year" aria-label="统计年度" class="output-year" @change="changeYear">
        <el-option v-for="value in yearOptions" :key="value" :label="String(value)" :value="value" />
      </el-select></label>
      <label>统计周 <el-select v-model="week" aria-label="统计周" class="output-week" filterable>
        <el-option-group v-for="(periods, month) in weekGroups" :key="month" :label="month + '月'">
          <el-option v-for="period in periods" :key="period.week" :label="period.label" :value="period.week" />
        </el-option-group>
      </el-select></label>
      <label v-if="isHqSelected">项目 <el-select v-model="groupFilter" clearable filterable placeholder="全部项目" aria-label="汇总项目" class="output-project">
        <el-option v-for="group in groups" :key="group" :label="group" :value="group" />
      </el-select></label>
      <div v-else class="output-actions">
        <el-button :icon="Plus" :disabled="locked || saving" @click="showContract()">新增合同</el-button>
        <el-button :disabled="locked || saving || !projectRows.length" @click="saveReport(false)">保存草稿</el-button>
        <el-button type="primary" class="ap-btn-primary" :loading="saving" :disabled="locked || !projectRows.length" @click="saveReport(true)">提交上报</el-button>
      </div>
    </div>

    <div class="output-metrics" role="group" aria-label="产值统计">
      <div><span>本周上报产值</span><strong>{{ formatOutput(totals.weekly) }}</strong></div>
      <div><span>年度累计上报产值</span><strong>{{ formatOutput(totals.annual) }}</strong></div>
      <div><span>合同累计上报产值</span><strong>{{ formatOutput(totals.contractOutput) }}</strong></div>
      <div v-if="isHqSelected"><span>本周有记录的合同</span><strong>{{ totals.received }} / {{ totals.count }}</strong></div>
      <div v-else><span>本周已填合同</span><strong>{{ locked ? projectRows.filter(row => row.status === '已上报').length : totals.received }} / {{ totals.count }}</strong></div>
    </div>

    <div v-if="isHqSelected" class="output-tabs" role="group" aria-label="汇总视图">
      <el-radio-group v-model="activeTab">
        <el-radio-button value="projects">项目汇总</el-radio-button>
        <el-radio-button value="contracts">合同明细</el-radio-button>
      </el-radio-group>
      <span>年度完成比例按已填年度预算的合同汇总</span>
    </div>

    <el-table v-if="isHqSelected && activeTab === 'projects'" :data="summaryRows" row-key="group" stripe border class="ap-table"
      empty-text="当前条件下暂无项目" max-height="620" aria-label="项目产值汇总">
      <el-table-column prop="group" label="在建项目" min-width="230" fixed show-overflow-tooltip />
      <el-table-column prop="count" label="合同数" width="84" align="center" />
      <el-table-column label="本周上报产值" width="132" align="right"><template #default="{ row }">{{ formatOutput(row.weekly) }}</template></el-table-column>
      <el-table-column label="年度累计上报产值" min-width="148" align="right"><template #default="{ row }">{{ formatOutput(row.annual) }}</template></el-table-column>
      <el-table-column label="年度合同预算" min-width="132" align="right"><template #default="{ row }">{{ formatOutput(row.budget) }}</template></el-table-column>
      <el-table-column prop="annualRate" label="年度完成比例" width="116" align="right" />
      <el-table-column label="合同累计上报产值" min-width="148" align="right"><template #default="{ row }">{{ formatOutput(row.contractOutput) }}</template></el-table-column>
      <el-table-column label="本周状态" min-width="112"><template #default="{ row }"><el-tag size="small" :type="statusTone(row.status)">{{ row.status }}</el-tag></template></el-table-column>
      <el-table-column label="操作" min-width="152" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="showGroup(row.group)">合同明细</el-button>
          <el-button v-if="row.unresolved.length" link type="primary" @click="showBinding(row)">关联项目</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-table v-else :data="displayRows" row-key="id" stripe border class="ap-table" max-height="620" aria-label="施工合同产值"
      :empty-text="isHqSelected ? '当前条件下暂无合同' : '当前项目暂无施工合同，可新增合同后填报'">
      <el-table-column v-if="isHqSelected" prop="group" label="在建项目" min-width="160" show-overflow-tooltip />
      <el-table-column prop="name" label="施工合同" min-width="250" fixed>
        <template #default="{ row }">
          <span class="output-contract-name">{{ row.name }}</span>
          <small>{{ row.type }}<template v-if="isHqSelected"> · {{ projectNames.get(row.projectId) || '待关联项目' }}</template></small>
        </template>
      </el-table-column>
      <el-table-column label="合同统计" align="center">
        <el-table-column label="合同金额" width="110" align="right"><template #default="{ row }">{{ formatOutput(row.contractAmount) }}</template></el-table-column>
        <el-table-column :label="'截至 ' + (year - 1) + ' 年上报产值'" min-width="158" align="right"><template #default="{ row }">{{ formatOutput(row.priorOutput) }}</template></el-table-column>
        <el-table-column label="合同累计上报产值" min-width="146" align="right"><template #default="{ row }">{{ formatOutput(row.contractOutput) }}</template></el-table-column>
        <el-table-column label="完成比例" width="98" align="right"><template #default="{ row }">{{ outputRatio(row.contractOutput, row.contractAmount) }}</template></el-table-column>
      </el-table-column>
      <el-table-column label="年度统计" align="center">
        <el-table-column label="年度合同预算" min-width="128" align="right"><template #default="{ row }">{{ formatOutput(row.budget) }}</template></el-table-column>
        <el-table-column label="年度累计上报产值" min-width="146" align="right"><template #default="{ row }">{{ formatOutput(row.annual) }}</template></el-table-column>
        <el-table-column label="完成比例" width="98" align="right"><template #default="{ row }">
          <span :title="row.annualGroup === row.id && year === 2026 ? '年度完成比例按原表合并两份合同计算' : undefined">{{ outputRatio(row.budgetOutput, row.budget) }}</span>
        </template></el-table-column>
      </el-table-column>
      <el-table-column label="本周上报产值" width="150" align="right" fixed="right">
        <template #default="{ row }">
          <el-input v-if="!isHqSelected && !locked" v-model="inputs[row.id]" inputmode="decimal" :aria-label="row.name + ' 本周产值'" placeholder="请输入" />
          <span v-else>{{ formatOutput(row.weekly) }}</span>
        </template>
      </el-table-column>
      <el-table-column v-if="isHqSelected" prop="status" label="本周状态" width="100" fixed="right" />
      <el-table-column v-else-if="!locked" label="操作" width="72" fixed="right">
        <template #default="{ row }"><el-button link type="primary" @click="showContract(row)">编辑</el-button></template>
      </el-table-column>
    </el-table>

    <p class="output-note">每个项目每周提交一次。填 0 表示本周无产值，空白表示暂无记录。当前为本地演示，草稿和提交记录保存在当前浏览器。</p>

    <el-dialog v-model="contractDialog" :title="contractDraft.id ? '编辑施工合同' : '新增施工合同'" width="530px" destroy-on-close>
      <el-form label-width="166px" @submit.prevent="saveContract">
        <el-form-item label="施工合同" required><el-input v-model="contractDraft.name" aria-label="施工合同名称" /></el-form-item>
        <el-form-item label="合同金额（万元）" required><el-input v-model="contractDraft.contractAmount" inputmode="decimal" aria-label="合同金额" /></el-form-item>
        <el-form-item label="期初累计产值（万元）"><el-input v-model="contractDraft.opening" inputmode="decimal" aria-label="期初累计产值" placeholder="无产值可填写 0" /></el-form-item>
        <el-form-item :label="year + ' 年预算（万元）'"><el-input v-model="contractDraft.budget" inputmode="decimal" aria-label="年度合同预算" /></el-form-item>
      </el-form>
      <template #footer><el-button @click="contractDialog = false">取消</el-button><el-button type="primary" :loading="saving" @click="saveContract">保存合同</el-button></template>
    </el-dialog>

    <el-dialog :model-value="Boolean(binding)" title="关联平台项目" width="500px" destroy-on-close @update:model-value="binding = null">
      <p>{{ binding?.group }} · {{ binding?.unresolved.length }} 份待关联合同</p>
      <el-select v-model="bindingProject" filterable placeholder="选择平台项目" aria-label="选择平台项目" class="output-bind-project">
        <el-option v-for="project in projects" :key="project.id" :label="project.shortName || project.name" :value="project.id" />
      </el-select>
      <template #footer><el-button @click="binding = null">取消</el-button><el-button type="primary" :disabled="!bindingProject" :loading="saving" @click="saveBinding">确认关联</el-button></template>
    </el-dialog>
  </section>
</template>

<style scoped>
.output-weekly { padding: 22px 24px 26px; }
.page-breadcrumb { font-size: 13px; color: var(--ap-text-muted); }
.output-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 12px 0 20px; }
.output-heading h1 { margin: 0 0 6px; font-size: 24px; }
.output-heading p, .output-note, .output-tabs span { margin: 0; color: var(--ap-text-secondary, #626875); font-size: 13px; }
.output-toolbar, .output-toolbar label, .output-tabs, .output-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; }
.output-toolbar label { font-size: 14px; }
.output-year { width: 100px; }
.output-week { width: 202px; }
.output-project { width: min(270px, 70vw); }
.output-actions { margin-left: auto; }
.output-actions .el-button + .el-button { margin-left: 0; }
.output-metrics { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 12px; margin: 16px 0; }
.output-metrics > div { padding: 13px 16px; border: 1px solid var(--ap-border, #e6e8ee); border-radius: 7px; background: #fbf8fa; }
.output-metrics span { display: block; margin-bottom: 5px; font-size: 13px; color: var(--ap-text-secondary, #626875); }
.output-metrics strong { color: var(--ap-primary, #91003d); font-size: 22px; font-variant-numeric: tabular-nums; }
.output-tabs { margin: 10px 0 12px; justify-content: space-between; }
.output-contract-name { line-height: 1.4; }
.output-contract-name + small { display: block; color: var(--ap-text-secondary, #626875); }
.output-note { padding-top: 12px; }
.output-bind-project { width: 100%; margin-top: 10px; }
</style>
