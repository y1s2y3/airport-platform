<script setup>
/**
 * 机械设备监测告警台账
 * 列与后台「预警记录」一致，预警类型缺省时回退到设备类型。
 */
import { computed, ref, watch } from 'vue'
import { formatMachineAlertComparison, formatMachineAlertMetric } from '../../utils/machineAlertReading.js'
import SafetyPager from './SafetyPager.vue'

const props = defineProps({
  rows: { type: Array, required: true },
  showProject: Boolean,
  hideAlertType: Boolean,
  preset: { type: Object, default: () => ({}) },
})
defineEmits(['select'])

const keyword = ref('')
const alertType = ref('')
const level = ref('')
const date = ref(props.preset?.date || '')
const page = ref(1)
const pageSize = ref(10)

const typeOf = row => row.alertType || row.type || ''
const typeOptions = computed(() => [...new Set(props.rows.map(typeOf).filter(Boolean))])
const filtered = computed(() => {
  const search = keyword.value.trim().toLowerCase()
  return props.rows.filter(row => {
    if (search) {
      const target = [row.device, row.summary].map(value => String(value || '').toLowerCase()).join(' ')
      if (!target.includes(search)) return false
    }
    if (alertType.value && typeOf(row) !== alertType.value) return false
    if (level.value && row.severity !== level.value) return false
    if (props.preset.status && row.status !== props.preset.status) return false
    if (date.value && String(row.time || '').slice(0, 10) !== date.value) return false
    return true
  })
})
const pageRows = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))

watch([filtered, pageSize], () => { page.value = 1 })

function reset() {
  keyword.value = ''
  alertType.value = ''
  level.value = ''
  date.value = ''
}
</script>

<template>
  <div class="hd-monitor-alert-ledger">
    <div class="hd-filters hd-monitor-alert-filters" role="group" aria-label="告警台账筛选">
      <input v-model="keyword" class="hd-button" type="search" placeholder="请输入设备名称、预警内容" aria-label="关键字">
      <select v-if="!hideAlertType" v-model="alertType" class="hd-button" aria-label="预警类型">
        <option value="">全部预警类型</option>
        <option v-for="item in typeOptions" :key="item">{{ item }}</option>
      </select>
      <select v-model="level" class="hd-button" aria-label="预警等级">
        <option value="">全部预警等级</option>
        <option>重大预警</option>
        <option>较大预警</option>
        <option>一般预警</option>
      </select>
      <input v-model="date" class="hd-button" type="date" aria-label="预警日期">
      <button class="hd-button" type="button" @click="reset">重置</button>
      <span class="hd-monitor-ledger-count">共 {{ filtered.length }} 条</span>
    </div>
    <div class="hd-table-wrap hd-monitor-alert-table" role="region" tabindex="0" aria-label="告警台账">
      <table>
        <thead><tr>
          <th scope="col">序号</th>
          <th v-if="showProject" scope="col">所属项目</th>
          <th scope="col">预警类型</th>
          <th scope="col">设备名称</th>
          <th scope="col">预警内容</th>
          <th scope="col">预警区域</th>
          <th scope="col">超限指标</th>
          <th scope="col">当前值/阈值</th>
          <th scope="col">预警等级</th>
          <th scope="col">预警时间</th>
        </tr></thead>
        <tbody>
          <tr v-for="(row, index) in pageRows" :key="row.id">
            <td>{{ (page - 1) * pageSize + index + 1 }}</td>
            <td v-if="showProject" class="hd-alert-project">{{ row.projectName }}</td>
            <td><button class="hd-text-button" type="button" :data-alert-id="row.id" @click="$emit('select', row)">{{ typeOf(row) || '—' }}</button></td>
            <td><span class="hd-alert-cell" :title="row.device">{{ row.device || '—' }}</span></td>
            <td><span class="hd-alert-cell hd-alert-content" :title="row.summary">{{ row.summary || '—' }}</span></td>
            <td><span class="hd-alert-cell" :title="row.location">{{ row.location || '—' }}</span></td>
            <td>{{ formatMachineAlertMetric(row.metric, row.unit) }}</td>
            <td>{{ formatMachineAlertComparison(row.current, row.threshold, row.unit) }}</td>
            <td>
              <span class="hd-work-state" :class="{ 'is-danger': row.severity === '重大预警', 'is-warning': row.severity === '较大预警' }">{{ row.severity || '—' }}</span>
            </td>
            <td>{{ row.time || '—' }}</td>
          </tr>
        </tbody>
      </table>
      <div v-if="!pageRows.length" class="hd-dialog-empty">
        {{ rows.length ? '当前条件下暂无告警' : '暂无告警记录' }}
      </div>
    </div>
    <SafetyPager v-if="filtered.length" label="告警台账分页"
      :total="filtered.length" :page="page" :page-size="pageSize"
      @update:page="page = $event" @update:page-size="pageSize = $event" />
  </div>
</template>
