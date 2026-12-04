<script setup>
import { computed, ref, watch } from 'vue'
import SafetyPager from './SafetyPager.vue'
import { hazardTypes } from '../projectElementsData.js'
import { dayKey } from '../dashboardData.js'

const props = defineProps({
  rows: { type: Array, required: true },
  showProject: Boolean,
  compactFilters: Boolean,
  regions: { type: Array, required: true },
  preset: { type: Object, default: () => ({}) },
})
defineEmits(['select'])
const keyword = ref('')
const type = ref(props.preset.type || '')
const region = ref('')
const level = ref('')
const status = ref(props.preset.status || '')
const start = ref(props.preset.date || '')
const end = ref(props.preset.date || '')
const page = ref(1)
const pageSize = ref(10)
const regionOptions = computed(() => props.regions.filter(item => !type.value || item.hazardType === type.value))
const filtered = computed(() => {
  const search = keyword.value.trim().toLowerCase()
  return props.rows.filter(row => {
    if (search && ![row.region, row.point, row.deviceName, row.indicatorName]
      .some(value => String(value || '').toLowerCase().includes(search))) return false
    if (type.value && row.hazardType !== type.value) return false
    if (region.value && row.regionId !== region.value) return false
    if (level.value && row.level !== level.value) return false
    if (status.value && row.status !== status.value) return false
    const day = dayKey(row.time)
    return (!start.value || day >= start.value) && (!end.value || (day && day <= end.value))
  })
})
const pageRows = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))

watch(type, () => { region.value = '' })
watch([() => props.rows, keyword, type, region, level, status, start, end, pageSize], () => { page.value = 1 })
watch(pages, count => { page.value = Math.min(page.value, count) })

function reading(row) {
  const value = row.currentValue ?? '—'
  const threshold = row.threshold ?? '—'
  return value + ' / ' + threshold + (row.unit ? ' ' + row.unit : '')
}
function reset() {
  keyword.value = type.value = region.value = level.value = status.value = start.value = end.value = ''
}
</script>

<template>
  <div class="hd-monitor-alert-ledger">
    <div class="hd-filters hd-monitor-alert-filters hd-major-alert-filters" role="group" aria-label="预警台账筛选">
      <input v-model="keyword" class="hd-button" type="search" placeholder="区域/点位/设备" aria-label="区域/点位/设备">
      <select v-if="!compactFilters" v-model="type" class="hd-button" aria-label="工程类型">
        <option value="">全部工程类型</option>
        <option v-for="item in hazardTypes" :key="item.id" :value="item.id">{{ item.label }}</option>
      </select>
      <select v-if="!compactFilters" v-model="region" class="hd-button" aria-label="监测区域">
        <option value="">全部监测区域</option>
        <option v-for="item in regionOptions" :key="item.id" :value="item.id">{{ item.name }}</option>
      </select>
      <select v-model="level" class="hd-button" aria-label="预警等级">
        <option value="">全部预警等级</option>
        <option>重大预警</option><option>较大预警</option><option>一般预警</option>
      </select>
      <select v-if="!compactFilters" v-model="status" class="hd-button" aria-label="处置状态">
        <option value="">全部处置状态</option>
        <option>未处置</option><option>已处置</option>
      </select>
      <label class="hd-filter-field">开始时间 <input v-model="start" class="hd-button" type="date"></label>
      <label class="hd-filter-field">结束时间 <input v-model="end" class="hd-button" type="date"></label>
      <button class="hd-button" type="button" @click="reset">重置</button>
      <span class="hd-monitor-ledger-count">共 {{ filtered.length }} 条</span>
    </div>
    <div class="hd-table-wrap hd-major-alert-table" role="region" tabindex="0" aria-label="预警台账">
      <table>
        <thead><tr>
          <th scope="col">序</th>
          <th v-if="showProject" scope="col">所属项目</th>
          <th scope="col">预警类型</th>
          <th scope="col">监测区域</th>
          <th scope="col">监测点位</th>
          <th scope="col">设备名称</th>
          <th scope="col">超限指标</th>
          <th scope="col">当前值/阈值</th>
          <th scope="col">等级</th>
          <th scope="col">发生时间</th>
          <th scope="col">状态</th>
        </tr></thead>
        <tbody>
          <tr v-for="(row, index) in pageRows" :key="row.id">
            <td>{{ (page - 1) * pageSize + index + 1 }}</td>
            <td v-if="showProject">{{ row.projectName }}</td>
            <td><button class="hd-text-button" type="button" :data-alert-id="row.id" @click="$emit('select', row)">{{ row.alertType || '—' }}</button></td>
            <td>{{ row.region || '—' }}</td>
            <td>{{ row.point || '—' }}</td>
            <td>{{ row.deviceName || '—' }}</td>
            <td>{{ row.indicatorName || '—' }}</td>
            <td>{{ reading(row) }}</td>
            <td>{{ row.level || '—' }}</td>
            <td>{{ row.time || '—' }}</td>
            <td><span class="hd-work-state" :class="{ 'is-warning': row.status === '未处置' }">{{ row.status || '—' }}</span></td>
          </tr>
        </tbody>
      </table>
      <div v-if="!pageRows.length" class="hd-dialog-empty">{{ rows.length ? '当前条件下暂无预警' : '暂无预警记录' }}</div>
    </div>
    <SafetyPager v-if="filtered.length" label="预警台账分页"
      :total="filtered.length" :page="page" :page-size="pageSize"
      @update:page="page = $event" @update:page-size="pageSize = $event" />
  </div>
</template>
