<script setup>
import { computed, ref } from 'vue'
import ProjectVideoViewer from './ProjectVideoViewer.vue'

const props = defineProps({
  rows: { type: Array, required: true },
  preset: { type: Object, default: () => ({}) },
})

const nameKeyword = ref('')
const idKeyword = ref('')
const area = ref('')
const status = ref(props.preset?.status || '')
const activeDevice = ref(null)

const areas = computed(() => [...new Set(props.rows.map(row => row.area).filter(Boolean))])
const filtered = computed(() => {
  const name = nameKeyword.value.trim().toLowerCase()
  const deviceId = idKeyword.value.trim().toLowerCase()
  return props.rows.filter(row =>
    (!name || String(row.deviceName || '').toLowerCase().includes(name)) &&
    (!deviceId || String(row.deviceId || '').toLowerCase().includes(deviceId)) &&
    (!area.value || row.area === area.value) &&
    (!status.value || row.deviceStatus === status.value),
  )
})

function reset() {
  nameKeyword.value = ''
  idKeyword.value = ''
  area.value = ''
  status.value = ''
}
</script>

<template>
  <div class="hd-video-device-ledger">
    <div class="hd-filters hd-video-filters" role="group" aria-label="视频设备筛选">
      <input v-model="nameKeyword" class="hd-button" type="search" placeholder="设备名称" aria-label="设备名称">
      <input v-model="idKeyword" class="hd-button" type="search" placeholder="设备编号" aria-label="设备编号">
      <select v-model="area" class="hd-button" aria-label="区域">
        <option value="">全部区域</option>
        <option v-for="item in areas" :key="item">{{ item }}</option>
      </select>
      <select v-model="status" class="hd-button" aria-label="设备状态">
        <option value="">全部状态</option>
        <option>在线</option>
        <option>离线</option>
        <option>未激活</option>
      </select>
      <button class="hd-button" type="button" @click="reset">重置</button>
      <span class="hd-video-device-count">共 {{ filtered.length }} 台</span>
    </div>
    <div class="hd-table-wrap hd-video-device-table" role="region" tabindex="0" aria-label="视频设备台账">
      <table>
        <thead><tr>
          <th scope="col">设备名称</th>
          <th scope="col">设备编号</th>
          <th scope="col">通道</th>
          <th scope="col">区域</th>
          <th scope="col">设备状态</th>
        </tr></thead>
        <tbody>
          <tr v-for="row in filtered" :key="row.id">
            <td>
              <button class="hd-text-button" type="button" :data-device="row.id" @click="activeDevice = row">
                {{ row.deviceName || '—' }}
              </button>
            </td>
            <td>{{ row.deviceId || '—' }}</td>
            <td>{{ row.channelId || '—' }}</td>
            <td>{{ row.area || '—' }}</td>
            <td>
              <span class="hd-work-state" :class="{
                'is-warning': row.deviceStatus === '离线',
                'is-idle': row.deviceStatus === '未激活',
              }">{{ row.deviceStatus }}</span>
            </td>
          </tr>
        </tbody>
      </table>
      <div v-if="!filtered.length" class="hd-dialog-empty">
        {{ rows.length ? '当前条件下暂无设备' : '暂无接入视频设备' }}
      </div>
    </div>
    <ProjectVideoViewer v-if="activeDevice" :device="activeDevice" @close="activeDevice = null" />
  </div>
</template>
