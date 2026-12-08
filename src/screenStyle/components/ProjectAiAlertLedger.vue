<script setup>
import { computed, ref, watch } from 'vue'
import { AI_ALERT_TYPES } from '../../mock/aiApp.js'
import { dayKey } from '../dashboardData.js'
import ProjectAiAlertSnapshot from './ProjectAiAlertSnapshot.vue'
import SafetyPager from './SafetyPager.vue'

const props = defineProps({
  rows: { type: Array, required: true },
  weekRows: { type: Array, default: () => [] },
  showProject: Boolean,
  hideAlertType: Boolean,
  preset: { type: Object, default: () => ({}) },
})
defineEmits(['select'])

const alertType = ref(props.preset?.alertType || '')
const alertTypes = ref(props.preset?.alertTypes || [])
const location = ref(props.preset?.location || '')
const startDate = ref('')
const endDate = ref('')
const period = ref(props.preset?.period || '')
const page = ref(1)
const pageSize = ref(10)
const periodRows = computed(() => period.value === 'week' ? props.weekRows : props.rows)

const typeOptions = computed(() => {
  const present = new Set(props.rows.map(row => row.alertType).filter(Boolean))
  const known = AI_ALERT_TYPES.map(item => item.value).filter(type => present.has(type))
  return [...known, ...[...present].filter(type => !known.includes(type))]
})
const filtered = computed(() => {
  const locationQuery = location.value.trim().toLowerCase()
  return periodRows.value.filter(row => {
    if (alertTypes.value.length && !alertTypes.value.includes(row.alertType)) return false
    if (alertType.value && row.alertType !== alertType.value) return false
    if (locationQuery && !String(row.location || '').toLowerCase().includes(locationQuery)) return false
    if (props.preset.status && row.status !== props.preset.status) return false
    const day = dayKey(row.dashboardTime)
    return (!startDate.value || day >= startDate.value) && (!endDate.value || (day && day <= endDate.value))
  })
})
const sortedRows = computed(() => [...filtered.value].sort((a, b) => String(b.dashboardTime).localeCompare(String(a.dashboardTime))))
const pageRows = computed(() => sortedRows.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
watch([filtered, pageSize], () => { page.value = 1 })

function reset() {
  alertType.value = ''
  alertTypes.value = []
  location.value = ''
  startDate.value = ''
  endDate.value = ''
  period.value = ''
}
</script>

<template>
  <div class="hd-ai-ledger">
    <div class="hd-filters hd-ai-filters" role="group" aria-label="AI 预警筛选">
      <select v-if="!showProject" v-model="period" class="hd-button" aria-label="预警时间范围">
        <option value="">全部时间</option>
        <option value="week">本周</option>
      </select>
      <select v-if="!hideAlertType" v-model="alertType" class="hd-button" aria-label="预警类型">
        <option value="">{{ alertTypes.length ? '其他类别' : '全部类型' }}</option>
        <option v-for="item in (alertTypes.length ? alertTypes : typeOptions)" :key="item">{{ item }}</option>
      </select>
      <input v-model="location" class="hd-button" type="search" placeholder="搜索发生位置" aria-label="发生位置">
      <span class="hd-filter-field hd-ai-date-label">预警时间</span>
      <input v-model="startDate" class="hd-button" type="date" :max="endDate || undefined" aria-label="预警开始日期">
      <span class="hd-filter-field" aria-hidden="true">至</span>
      <input v-model="endDate" class="hd-button" type="date" :min="startDate || undefined" aria-label="预警结束日期">
      <button class="hd-button" type="button" @click="reset">重置</button>
      <span class="hd-ai-count">共 {{ filtered.length }} 条</span>
    </div>
    <div class="hd-table-wrap hd-ai-table-wrap" role="region" tabindex="0" aria-label="AI 预警台账">
      <table class="hd-ai-ledger-table">
        <colgroup>
          <col style="width: var(--hd-ai-col-index, 46px)">
          <col v-if="showProject" style="width: 108px">
          <col style="width: var(--hd-ai-col-snapshot, 82px)">
          <col style="width: var(--hd-ai-col-time, 144px)">
          <col style="width: var(--hd-ai-col-type, 104px)">
          <col>
          <col style="width: var(--hd-ai-col-location, 144px)">
          <col style="width: var(--hd-ai-col-status, 84px)">
        </colgroup>
        <thead><tr>
          <th scope="col">序号</th>
          <th v-if="showProject" scope="col">所属项目</th>
          <th scope="col">预警截图</th>
          <th scope="col">预警时间</th>
          <th scope="col">预警类型</th>
          <th scope="col">预警内容</th>
          <th scope="col">发生位置</th>
          <th scope="col">预警状态</th>
        </tr></thead>
        <tbody>
          <tr v-for="(row, index) in pageRows" :key="row.id">
            <td>{{ (page - 1) * pageSize + index + 1 }}</td>
            <td v-if="showProject">{{ row.projectName }}</td>
            <td class="hd-ai-shot">
              <button class="hd-ai-snapshot hd-text-button" type="button" :data-alert-id="row.id"
                :aria-label="'查看预警截图 · ' + row.alertType" @click="$emit('select', row)">
                <ProjectAiAlertSnapshot :row="row" />
              </button>
            </td>
            <td class="hd-ai-time">{{ row.dashboardTime || '—' }}</td>
            <td>{{ row.alertType || '—' }}</td>
            <td class="hd-ai-content">{{ row.content || '—' }}</td>
            <td class="hd-ai-place">
              <span>{{ row.location || '—' }}</span>
              <small v-if="row.camera">{{ row.camera }}</small>
            </td>
            <td>
              <span class="hd-work-state" :class="{ 'is-warning': row.status === '未处置' }">{{ row.status }}</span>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="!sortedRows.length" class="hd-dialog-empty">
        {{ rows.length ? '当前条件下暂无预警记录' : '暂无 AI 预警记录' }}
      </div>
    </div>
    <SafetyPager v-if="sortedRows.length" label="AI预警台账分页"
      :total="sortedRows.length" :page="page" :page-size="pageSize"
      @update:page="page = $event" @update:page-size="pageSize = $event" />
  </div>
</template>
