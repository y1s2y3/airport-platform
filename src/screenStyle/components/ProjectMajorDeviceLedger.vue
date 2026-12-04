<script setup>
import { computed, ref, watch } from 'vue'
import SafetyPager from './SafetyPager.vue'
import { hazardTypes } from '../projectElementsData.js'

const props = defineProps({
  rows: { type: Array, required: true },
  preset: { type: Object, default: () => ({}) },
})
defineEmits(['device'])

const keyword = ref('')
const incomingType = hazardTypes.find(item => item.id === props.preset.type)
const chartScope = incomingType && { value: 'hazard:' + incomingType.id, label: incomingType.label + '（工程类型）' }
const type = ref(chartScope?.value || '')
const status = ref(props.preset?.status || '')
const page = ref(1)
const pageSize = ref(10)

const deviceTypes = computed(() => [...new Set(props.rows.map(row => row.deviceType).filter(Boolean))])
const filtered = computed(() => {
  const search = keyword.value.trim().toLowerCase()
  return props.rows.filter(row =>
    (!search || [row.name, row.deviceNo, row.regionName, row.deviceType].some(value => String(value || '').toLowerCase().includes(search))) &&
    (!type.value || (type.value === chartScope?.value ? row.type === incomingType.id : row.deviceType === type.value)) &&
    (!status.value || row.status === status.value),
  )
})
const pageRows = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))

watch([keyword, type, status], () => { page.value = 1 })
watch(pageSize, () => { page.value = 1 })
watch(pages, count => { page.value = Math.min(page.value, count) })

function reset() {
  keyword.value = ''
  type.value = ''
  status.value = ''
}
</script>

<template>
  <div class="hd-major-device-ledger">
    <div class="hd-filters hd-major-device-filters" role="group" aria-label="设备台账筛选">
      <input v-model="keyword" class="hd-button" type="search" placeholder="设备名称/编号/区域/类型" aria-label="设备名称/编号/区域/类型">
      <select v-model="type" class="hd-button" aria-label="设备类型">
        <option value="">全部类型</option>
        <option v-if="chartScope" :value="chartScope.value">{{ chartScope.label }}</option>
        <option v-for="item in deviceTypes" :key="item">{{ item }}</option>
      </select>
      <select v-model="status" class="hd-button" aria-label="在线状态">
        <option value="">全部状态</option>
        <option>在线</option>
        <option>离线</option>
      </select>
      <button class="hd-button" type="button" @click="reset">重置</button>
      <span class="hd-monitor-ledger-count">共 {{ filtered.length }} 台</span>
    </div>
    <div class="hd-table-wrap hd-major-device-table" role="region" tabindex="0" aria-label="设备台账">
      <table>
        <thead><tr>
          <th scope="col">序号</th>
          <th scope="col">设备名称</th>
          <th scope="col">设备SN</th>
          <th scope="col">设备类型</th>
          <th scope="col">所属区域</th>
          <th scope="col">联系人</th>
          <th scope="col">联系电话</th>
          <th scope="col">在线状态</th>
          <th scope="col">绑定时间</th>
          <th scope="col">最后在线时间</th>
        </tr></thead>
        <tbody>
          <tr v-for="(row, index) in pageRows" :key="row.id">
            <td>{{ (page - 1) * pageSize + index + 1 }}</td>
            <td><button class="hd-text-button" type="button" :data-device="row.id" @click="$emit('device', row)">
              {{ row.name || '—' }}
            </button></td>
            <td>{{ row.deviceNo || '—' }}</td>
            <td>{{ row.deviceType || '—' }}</td>
            <td>{{ row.regionName || '—' }}</td>
            <td>{{ row.contact || '—' }}</td>
            <td>{{ row.contactPhone || '—' }}</td>
            <td>
              <span class="hd-work-state" :class="{ 'is-warning': row.status === '离线' }">{{ row.status }}</span>
            </td>
            <td>{{ row.bindTime || '—' }}</td>
            <td>{{ row.lastOnlineTime || '—' }}</td>
          </tr>
        </tbody>
      </table>
      <div v-if="!pageRows.length" class="hd-dialog-empty">
        {{ rows.length ? '当前条件下暂无设备' : '暂无接入设备' }}
      </div>
    </div>
    <SafetyPager v-if="filtered.length" label="设备台账分页"
      :total="filtered.length" :page="page" :page-size="pageSize"
      @update:page="page = $event" @update:page-size="pageSize = $event" />
  </div>
</template>
