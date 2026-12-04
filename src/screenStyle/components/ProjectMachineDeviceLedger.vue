<script setup>
import { computed, ref, watch } from 'vue'
import SafetyPager from './SafetyPager.vue'
import { machineTypes } from '../projectElementsData.js'

const props = defineProps({
  rows: { type: Array, required: true },
  preset: { type: Object, default: () => ({}) },
})
defineEmits(['device'])

const keyword = ref('')
const type = ref(props.preset?.type || '')
const area = ref('')
const status = ref(props.preset?.status || '')
const page = ref(1)
const pageSize = ref(10)

const typeLabel = id => machineTypes.find(item => item.id === id)?.label || id
const areas = computed(() => [...new Set(props.rows.map(row => row.location).filter(Boolean))])
const filtered = computed(() => {
  const search = keyword.value.trim().toLowerCase()
  return props.rows.filter(row =>
    (!search || [row.name, row.number].some(value => String(value || '').toLowerCase().includes(search))) &&
    (!type.value || row.type === type.value) &&
    (!area.value || row.location === area.value) &&
    (!status.value || row.status === status.value),
  )
})
const pageRows = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))

watch([keyword, type, area, status], () => { page.value = 1 })
watch(pageSize, () => { page.value = 1 })
watch(pages, count => { page.value = Math.min(page.value, count) })

function reset() {
  keyword.value = ''
  type.value = ''
  area.value = ''
  status.value = ''
}
</script>

<template>
  <div class="hd-machine-device-ledger">
    <div class="hd-filters hd-machine-device-filters" role="group" aria-label="设备台账筛选">
      <input v-model="keyword" class="hd-button" type="search" placeholder="设备名称/SN" aria-label="设备名称或SN">
      <select v-model="type" class="hd-button" aria-label="设备类型">
        <option value="">全部类型</option>
        <option v-for="item in machineTypes" :key="item.id" :value="item.id">{{ item.label }}</option>
      </select>
      <select v-model="area" class="hd-button" aria-label="区域">
        <option value="">全部区域</option>
        <option v-for="item in areas" :key="item">{{ item }}</option>
      </select>
      <select v-model="status" class="hd-button" aria-label="设备状态">
        <option value="">全部状态</option>
        <option>在线</option>
        <option>离线</option>
      </select>
      <button class="hd-button" type="button" @click="reset">重置</button>
      <span class="hd-machine-ledger-count">共 {{ filtered.length }} 台</span>
    </div>
    <div class="hd-table-wrap hd-machine-device-table" role="region" tabindex="0" aria-label="设备台账">
      <table>
        <thead><tr>
          <th scope="col">设备类型</th>
          <th scope="col">设备名称</th>
          <th scope="col">设备SN</th>
          <th scope="col">区域</th>
          <th scope="col">状态</th>
          <th scope="col">联系人</th>
          <th scope="col">联系电话</th>
        </tr></thead>
        <tbody>
          <tr v-for="row in pageRows" :key="row.id">
            <td>{{ typeLabel(row.type) }}</td>
            <td>
              <button class="hd-text-button" type="button" :data-device="row.id" @click="$emit('device', row)">
                {{ row.name || '—' }}
              </button>
            </td>
            <td>{{ row.number || '—' }}</td>
            <td>{{ row.location || '—' }}</td>
            <td>
              <span class="hd-work-state" :class="{ 'is-warning': row.status === '离线' }">{{ row.status }}</span>
            </td>
            <td>{{ row.contact || '—' }}</td>
            <td>{{ row.contactPhone || '—' }}</td>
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
