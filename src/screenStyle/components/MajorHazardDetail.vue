<script setup>
import { computed, ref, watch } from 'vue'
import {
  getConstructionPartStatus, getLedgerEndDate, getLedgerStartDate, getLedgerStatus, getNodeState,
} from '../../utils/majorHazardManualStorage.js'
import {
  dangerWorkCount, formatProcessFieldValue, PROCESS_CONFIGS, PROCESS_TABS,
} from '../../utils/majorHazardProcessConfig.js'

const props = defineProps({
  engineering: { type: Object, required: true },
})

const ledger = computed(() => props.engineering.ledger)
const parts = computed(() => ledger.value.parts || [])
const stageLabels = ['方案', '交底', '实施', '验收']
const stage = computed(() => {
  const { scheme, disclosure, implementation, acceptance } = getNodeState(ledger.value)
  return [scheme, disclosure, implementation, acceptance].findLastIndex(Boolean) + 1
})
const basicFields = computed(() => {
  const row = ledger.value
  return [
    { label: '危大工程名称', value: row.name },
    { label: '危大工程类别', value: row.categoryName },
    { label: '危大工程概况', value: row.overview, wide: true },
    { label: '计划时间', value: dateRange(row.source?.plannedStart, row.source?.plannedEnd) },
    { label: '施工时间', value: dateRange(getLedgerStartDate(row), getLedgerEndDate(row)) },
    { label: '类别描述', value: row.description || row.source?.description, wide: true },
    { label: '责任分包单位', value: row.subcontractor },
    { label: '责任人', value: row.responsible },
  ]
})
function dateRange(start, end) {
  return (start || '—') + ' 至 ' + (end || '—')
}

const activeTab = ref('scheme')
const partFilter = ref('')
const selectedRecord = ref(null)
const config = computed(() => PROCESS_CONFIGS[activeTab.value])
const isPatrol = computed(() => activeTab.value === 'patrol')
const isChecklist = computed(() => activeTab.value === 'controlPoints')
const hasAttachments = computed(() => !['workerRegistration', 'patrol', 'controlPoints'].includes(activeTab.value))
const records = computed(() => {
  if (isPatrol.value) return props.engineering.patrolRecords || []
  return parts.value
    .filter(part => !partFilter.value || part.id === partFilter.value)
    .flatMap(part => (part.process?.[activeTab.value]?.records || []).map(record => ({
      ...record,
      partId: part.id,
      partName: part.wbsPath || part.name,
      [config.value.dateField]: record[config.value.dateField] || record.date,
    })))
    .sort((a, b) => String(b.createdAt || b.date || '').localeCompare(String(a.createdAt || a.date || '')))
})

function recordAttachments(record) {
  return String(record.attachmentInfo || '').split('\n').map(name => name.trim()).filter(Boolean)
    .map(name => ({
      name,
      url: /^(https?:|blob:)/i.test(record.attachmentUrls?.[name] || '') ? record.attachmentUrls[name] : '',
    }))
}

const attachments = computed(() => records.value.flatMap(record => recordAttachments(record).map(file => ({
  ...file,
  uploader: record.createdBy || record.responsible,
  time: record.createdAt || record.date,
}))))
const checklist = computed(() => props.engineering.controlPoints || [])
const checklistTotal = computed(() => checklist.value.filter(point => point.done).length)
const checklistGroups = computed(() => {
  const groups = new Map()
  for (const point of checklist.value) {
    const name = point.classification || '其他'
    if (!groups.has(name)) groups.set(name, [])
    groups.get(name).push(point)
  }
  return groups
})
const detailFields = computed(() => {
  const row = selectedRecord.value
  if (!row) return []
  const columns = config.value.columns
  const fieldList = activeTab.value === 'workerRegistration'
    ? [
        ...columns, { key: 'idNumber', label: '身份证号', mask: true },
        { key: 'entryDate', label: '进场日期' }, { key: 'isSpecialWorker', label: '是否特种作业人员' },
      ]
    : config.value.fields.length ? config.value.fields : columns
  return fieldList.map(field => ({
    label: field.label,
    value: formatProcessFieldValue(row, { ...columns.find(column => column.key === field.key), ...field }),
    wide: field.span === 24 || field.type === 'textarea',
  }))
})

watch([activeTab, partFilter], () => { selectedRecord.value = null })
</script>

<template>
  <div class="hd-task-detail hd-major-detail">
    <section>
      <div class="major-section-head">
        <h3 class="hd-section-title">基本信息</h3>
        <span class="major-status">{{ getLedgerStatus(ledger) }}</span>
        <span v-if="ledger.isSuperMajor === '是'" class="major-status is-super">超危</span>
      </div>
      <div class="major-stages" aria-label="业务进度">
        <span>业务进度</span>
        <ol>
          <li v-for="(label, index) in stageLabels" :key="label" :class="{ 'is-complete': index < stage }">{{ label }}</li>
        </ol>
      </div>
      <dl class="hd-task-fields">
        <div v-for="field in basicFields" :key="field.label" :class="{ 'is-wide': field.wide }">
          <dt>{{ field.label }}</dt><dd>{{ field.value || '—' }}</dd>
        </div>
      </dl>
    </section>

    <section class="hd-task-result">
      <h3 class="hd-section-title">施工部位</h3>
      <div class="major-table">
        <table v-if="parts.length" class="hd-parts-table">
          <thead><tr><th>序号</th><th>施工部位</th><th>安全管控责任人</th><th>开工时间</th><th>计划完工时间</th><th>施工情况</th></tr></thead>
          <tbody>
            <tr v-for="(part, index) in parts" :key="part.id">
              <td>{{ index + 1 }}</td><td>{{ part.wbsPath || part.name || '—' }}</td><td>{{ part.safetyResponsible || '—' }}</td>
              <td>{{ part.startDate || '—' }}</td><td>{{ part.plannedEndDate || '—' }}</td><td>{{ getConstructionPartStatus(part) }}</td>
            </tr>
          </tbody>
        </table>
        <div v-else class="hd-process-empty">暂无施工部位</div>
      </div>
    </section>

    <section class="hd-task-result">
      <div class="major-section-head">
        <h3 class="hd-section-title">过程管控</h3>
        <select v-if="!isPatrol && !isChecklist" v-model="partFilter" aria-label="按施工部位筛选过程记录">
          <option value="">全部施工部位</option>
          <option v-for="part in parts" :key="part.id" :value="part.id">{{ part.name || part.wbsPath }}</option>
        </select>
      </div>
      <div class="hd-process-tabs" role="group" aria-label="危大工程过程管控阶段">
        <button v-for="tab in PROCESS_TABS" :key="tab.key" type="button"
          :aria-pressed="activeTab === tab.key" :class="{ 'is-active': activeTab === tab.key }" @click="activeTab = tab.key">
          <span v-if="tab.requiredStar" class="major-required" aria-hidden="true">*</span>{{ tab.label }}
        </button>
      </div>
      <template v-if="isChecklist">
        <div class="major-meta"><strong>管控要点</strong><span>合格 {{ checklistTotal }}/{{ checklist.length }}</span></div>
        <div v-for="[name, points] in checklistGroups" :key="name" class="major-checklist">
          <h4>{{ name }}</h4>
          <ul>
            <li v-for="point in points" :key="point.id">
              <span>{{ point.content }}</span>
              <strong :class="{ 'is-complete': point.done }">{{ point.done ? point.greenStatusText || '已落实' : point.redStatusText || '未落实' }}</strong>
            </li>
          </ul>
        </div>
        <div v-if="!checklist.length" class="hd-process-empty">该危大工程暂无管控要点</div>
      </template>
      <template v-else>
        <div class="major-meta"><strong>{{ config.label }}台账</strong><span>共 {{ records.length }} 条记录</span></div>
        <div class="major-table">
          <table v-if="records.length" class="hd-parts-table">
            <thead><tr>
              <th>序号</th><th v-if="!isPatrol">施工部位</th><th v-for="column in config.columns" :key="column.key">{{ column.label }}</th>
              <th v-if="activeTab === 'progress'">危险作业数量</th><th v-if="!isPatrol">创建人</th><th v-if="!isPatrol">创建时间</th><th>操作</th>
            </tr></thead>
            <tbody>
              <tr v-for="(record, index) in records" :key="record.id || index">
                <td>{{ index + 1 }}</td><td v-if="!isPatrol">{{ record.partName || '—' }}</td>
                <td v-for="column in config.columns" :key="column.key">{{ formatProcessFieldValue(record, column) }}</td>
                <td v-if="activeTab === 'progress'">{{ dangerWorkCount(record) }}</td>
                <td v-if="!isPatrol">{{ record.createdBy || '—' }}</td><td v-if="!isPatrol">{{ record.createdAt || record.date || '—' }}</td>
                <td><button type="button" class="hd-text-button" :aria-expanded="selectedRecord === record" @click="selectedRecord = selectedRecord === record ? null : record">{{ selectedRecord === record ? '收起' : '查看' }}</button></td>
              </tr>
            </tbody>
          </table>
          <div v-else class="hd-process-empty">暂无记录</div>
        </div>

        <section v-if="selectedRecord" class="major-record">
          <div class="major-meta"><strong>{{ config.label }}记录详情</strong></div>
          <dl class="hd-task-fields">
            <div v-if="!isPatrol" class="is-wide"><dt>施工部位</dt><dd>{{ selectedRecord.partName || '—' }}</dd></div>
            <div v-if="!isPatrol"><dt>创建人</dt><dd>{{ selectedRecord.createdBy || '—' }}</dd></div>
            <div v-if="!isPatrol"><dt>创建时间</dt><dd>{{ selectedRecord.createdAt || selectedRecord.date || '—' }}</dd></div>
            <div v-for="field in detailFields" :key="field.label" :class="{ 'is-wide': field.wide }">
              <dt>{{ field.label }}</dt><dd>{{ field.value }}</dd>
            </div>
          </dl>
        </section>

        <section v-if="hasAttachments" class="major-record">
          <div class="major-meta"><strong>附件资料</strong><span>共 {{ attachments.length }} 个文件</span></div>
          <div class="major-table">
            <table v-if="attachments.length" class="hd-parts-table">
              <thead><tr><th>序号</th><th>文件名称</th><th>上传人</th><th>上传时间</th><th>操作</th></tr></thead>
              <tbody>
                <tr v-for="(file, index) in attachments" :key="index">
                  <td>{{ index + 1 }}</td><td>{{ file.name }}</td><td>{{ file.uploader || '—' }}</td><td>{{ file.time || '—' }}</td>
                  <td><a v-if="file.url" class="hd-text-button" :href="file.url" target="_blank" rel="noopener noreferrer">查看</a><span v-else>—</span></td>
                </tr>
              </tbody>
            </table>
            <div v-else class="hd-process-empty">暂无附件资料</div>
          </div>
        </section>
      </template>
    </section>
  </div>
</template>

<style scoped>
.hd-major-detail { padding: 12px 16px; }
.major-section-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-bottom: 9px; }
.major-section-head .hd-section-title { margin: 0; }
.major-section-head select {
  max-width: min(240px, 100%);
  margin-left: auto;
  padding: 4px 8px;
  border: 1px solid #53778f;
  border-radius: 3px;
  background: #17324a;
  color: #eaf6ff;
  font: inherit;
  font-size: 13px;
}
.major-status { padding: 2px 7px; border: 1px solid #456a85; border-radius: 3px; color: #9adcff; font-size: 12px; }
.major-status.is-super, .major-required { color: #ff929b; }
.major-required { margin-right: 3px; }
.major-stages { display: flex; align-items: center; gap: 16px; color: #9fc0d8; font-size: 13px; }
.major-stages ol { display: flex; flex-wrap: wrap; gap: 8px; padding: 0; margin: 0; list-style: none; }
.major-stages li { padding: 4px 12px; background: #17324a; border-radius: 3px; }
.major-stages li.is-complete { background: #154451; color: #a1f1d6; }
.hd-task-fields .is-wide { grid-column: 1 / -1; }
.major-table { overflow-x: auto; }
.major-table td { min-width: 54px; max-width: 300px; overflow-wrap: anywhere; }
.major-table td:first-child { min-width: 0; }
.major-table th:last-child, .major-table .hd-text-button { white-space: nowrap; }
.major-meta { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 10px 0 6px; color: #9fc0d8; font-size: 13px; }
.major-meta strong { color: #eaf6ff; }
.major-record { margin-top: 14px; }
.major-checklist { margin-top: 8px; font-size: 13px; }
.major-checklist h4 { padding: 6px 8px; margin: 0; background: #254964; color: #eaf6ff; }
.major-checklist ul { padding: 0; margin: 0; list-style: none; }
.major-checklist li { display: flex; justify-content: space-between; gap: 12px; padding: 7px 8px; border-bottom: 1px solid #5582a442; color: #cfe6f5; }
.major-checklist strong { flex-shrink: 0; color: #ffca81; }
.major-checklist strong.is-complete { color: #a1f1d6; }
</style>

