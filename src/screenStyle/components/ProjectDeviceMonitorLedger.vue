<script setup>
import { computed, ref, watch } from 'vue'
import SafetyPager from './SafetyPager.vue'
import { getMachineMonitorRecords, getMonitorColumns } from '../mock/machineMonitorRecords.js'
import { getMajorDeviceMonitorRecords, getMajorMonitorColumns } from '../majorDeviceMonitor.js'

const props = defineProps({
  device: { type: Object, required: true },
  today: { type: String, required: true },
  major: Boolean,
  compact: Boolean,
  records: { type: Array, default: null },
})
const emit = defineEmits(['filtered'])

const rows = computed(() => props.records ?? (props.major
  ? getMajorDeviceMonitorRecords(props.device, props.today)
  : getMachineMonitorRecords(props.device, props.today)))
const timeKey = computed(() => props.major ? 'collectTime' : 'pushTime')
const columns = computed(() => {
  const definitions = props.major ? getMajorMonitorColumns(props.device.type) : getMonitorColumns(props.device.type)
  if (!props.compact) return definitions
  return [...definitions.filter(column => column.key === timeKey.value), ...definitions.filter(column => column.key !== timeKey.value)]
})
const timeLabel = computed(() => props.major ? '采集' : '推送')
const hasPilePoint = computed(() => columns.value.some(column => column.key === 'pilePoint'))
const pilePoints = computed(() => [...new Set(rows.value.map(row => row.pilePoint).filter(Boolean))])

const timeFrom = ref('00:00')
const timeTo = ref('23:59')
const pilePoint = ref('')
const page = ref(1)
const pageSize = ref(10)

const filtered = computed(() => rows.value.filter(row => {
  const time = String(row[timeKey.value] || '').slice(11, 16)
  if (timeFrom.value && time < timeFrom.value) return false
  if (timeTo.value && time > timeTo.value) return false
  if (pilePoint.value && row.pilePoint !== pilePoint.value) return false
  return true
}))
const pageRows = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))

watch([timeFrom, timeTo, pilePoint], () => { page.value = 1 })
watch(pageSize, () => { page.value = 1 })
watch(pages, count => { page.value = Math.min(page.value, count) })
watch(filtered, value => emit('filtered', value), { immediate: true })

function reset() {
  timeFrom.value = '00:00'
  timeTo.value = '23:59'
  pilePoint.value = ''
}
</script>

<template>
  <div class="hd-machine-monitor-ledger">
    <div class="hd-filters hd-machine-monitor-filters" role="group" aria-label="监测记录筛选">
      <label class="hd-filter-field">{{ timeLabel }}时段
        <input v-model="timeFrom" class="hd-button" type="time" :aria-label="timeLabel + '开始时间'">
      </label>
      <label class="hd-filter-field">
        <input v-model="timeTo" class="hd-button" type="time" :aria-label="timeLabel + '结束时间'">
      </label>
      <select v-if="hasPilePoint" v-model="pilePoint" class="hd-button" aria-label="桩点位置">
        <option value="">全部桩点</option>
        <option v-for="item in pilePoints" :key="item">{{ item }}</option>
      </select>
      <button class="hd-button" type="button" @click="reset">重置</button>
      <span class="hd-machine-ledger-count">共 {{ filtered.length }} 条记录</span>
    </div>
    <div class="hd-table-wrap hd-machine-monitor-table" role="region" tabindex="0" aria-label="设备监测台账">
      <table>
        <thead><tr>
          <th scope="col">序号</th>
          <th v-if="major && !compact" scope="col">监测区域</th>
          <th v-if="major && !compact" scope="col">监测点</th>
          <th v-if="!compact" scope="col">设备名称</th>
          <th v-if="!compact" scope="col">设备SN</th>
          <th v-for="column in columns" :key="column.key" scope="col">{{ column.label }}</th>
        </tr></thead>
        <tbody>
          <tr v-for="(row, index) in pageRows" :key="row.id">
            <td>{{ (page - 1) * pageSize + index + 1 }}</td>
            <td v-if="major && !compact">{{ row.regionName || '—' }}</td>
            <td v-if="major && !compact">{{ row.pointName || '—' }}</td>
            <td v-if="!compact">{{ row.deviceName || '—' }}</td>
            <td v-if="!compact">{{ row.deviceSN || '—' }}</td>
            <td v-for="column in columns" :key="column.key">{{ row[column.key] ?? '—' }}</td>
          </tr>
        </tbody>
      </table>
      <div v-if="!pageRows.length" class="hd-dialog-empty">
        {{ rows.length ? '当前条件下暂无监测记录' : '当天暂无监测记录' }}
      </div>
    </div>
    <SafetyPager v-if="filtered.length" label="监测记录分页"
      :total="filtered.length" :page="page" :page-size="pageSize"
      @update:page="page = $event" @update:page-size="pageSize = $event" />
  </div>
</template>
