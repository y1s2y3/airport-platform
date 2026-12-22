<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ArrowLeft, Close } from '@element-plus/icons-vue'
import { getMapAccessEvents } from '../projectMapAccess.js'
import ProjectAccessCapture from './ProjectAccessCapture.vue'

const props = defineProps({
  device: { type: Object, required: true },
  project: { type: Object, required: true },
  today: { type: String, required: true },
  kind: { type: String, required: true },
})
const emit = defineEmits(['close'])
const now = ref(new Date())
const selectedCapture = ref(null)
const closeButton = ref(null)
const backButton = ref(null)
const vehicle = computed(() => props.kind === 'vehicle')
const subjectLabel = computed(() => vehicle.value ? '车牌号' : '姓名')
const accessLabel = computed(() => vehicle.value ? '今日车辆通行' : '今日人员通行')
const rows = computed(() => getMapAccessEvents(props.project.id, props.device, props.kind, props.today, now.value))
const entries = computed(() => rows.value.filter(row => row.direction === '进场').length)
const exits = computed(() => rows.value.filter(row => row.direction === '出场').length)
let timer
let photoTrigger

onMounted(() => {
  closeButton.value?.focus({ preventScroll: true })
  timer = window.setInterval(() => { now.value = new Date() }, 30_000)
})
onBeforeUnmount(() => window.clearInterval(timer))
watch(() => props.today, () => {
  now.value = new Date()
  selectedCapture.value = null
})

function viewCapture(row, event) {
  photoTrigger = event.currentTarget
  selectedCapture.value = row
  nextTick(() => backButton.value?.focus({ preventScroll: true }))
}

function backToRecords() {
  selectedCapture.value = null
  nextTick(() => photoTrigger?.focus({ preventScroll: true }))
}
</script>

<template>
  <section id="hd-project-access-popup" class="hd-project-map-popup hd-map-access-popup" role="dialog"
    aria-labelledby="hd-project-access-title" @keydown.esc.stop.prevent="selectedCapture ? backToRecords() : emit('close')">
    <header>
      <h2 id="hd-project-access-title">{{ device.name }} · {{ accessLabel }}</h2>
      <button ref="closeButton" type="button" class="hd-icon-button" :aria-label="vehicle ? '关闭车辆道闸弹窗' : '关闭闸机弹窗'"
        @click="emit('close')"><Close aria-hidden="true" /></button>
    </header>
    <div class="access-content">
      <div class="access-meta">
        <span>{{ project.name }}</span><time>{{ today }}</time>
        <span v-if="device.number" :title="device.number">{{ device.number }}</span>
        <span v-if="device.status" class="hd-map-device-status" :data-status="device.status">{{ device.status }}</span>
        <span v-if="rows.some(row => row.example)" class="hd-map-device-demo">演示记录</span>
      </div>
      <div v-show="!selectedCapture">
        <div class="access-counts"><span>进场 <strong>{{ entries }}</strong></span><span>出场 <strong>{{ exits }}</strong></span></div>
        <div v-if="rows.length" class="access-records" role="region" aria-label="今日通行记录" tabindex="0">
          <table>
            <thead><tr>
              <th scope="col">抓拍照片</th><th scope="col">{{ subjectLabel }}</th>
              <th v-if="vehicle" scope="col">车辆类型</th><th scope="col">方向</th><th scope="col">通行时间</th>
            </tr></thead>
            <tbody><tr v-for="row in rows" :key="row.id">
              <td>
                <button v-if="row.photoUrl || row.example" type="button" class="access-photo-button" :aria-label="`查看 ${row.subject} ${row.direction}抓拍`"
                  @click="viewCapture(row, $event)"><ProjectAccessCapture :row="row" :vehicle="vehicle" /></button>
                <ProjectAccessCapture v-else :row="row" :vehicle="vehicle" />
              </td>
              <td>{{ row.subject }}</td><td v-if="vehicle">{{ row.vehicleType }}</td>
              <td><span class="access-direction" :data-direction="row.direction">{{ row.direction }}</span></td>
              <td><time :datetime="row.time.replace(' ', 'T')">{{ row.time.slice(11) }}</time></td>
            </tr></tbody>
          </table>
        </div>
        <p v-else class="access-empty">该设备今天暂无通行记录</p>
      </div>
      <div v-if="selectedCapture" class="access-preview" aria-label="通行抓拍预览">
        <button ref="backButton" type="button" class="hd-button" @click="backToRecords"><ArrowLeft aria-hidden="true" />返回通行记录</button>
        <p>{{ selectedCapture.subject }} · {{ selectedCapture.direction }} · {{ selectedCapture.time }}</p>
        <ProjectAccessCapture :key="selectedCapture.id" :row="selectedCapture" :vehicle="vehicle" large />
      </div>
    </div>
  </section>
</template>

<style scoped>
.access-content { display: grid; gap: 12px; padding: 14px 16px 16px; }
.access-meta, .access-counts { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; color: #b7d2e5; font-size: 13px; }
.access-counts { gap: 8px; margin-bottom: 10px; }
.access-counts > span { flex: 1; padding: 6px 10px; border: 1px solid #3d6682; border-radius: 4px; background: #19364b; }
.access-counts strong { margin-left: 6px; color: #c7f3ff; font-size: 17px; }
.access-records { max-height: 382px; overflow: auto; border: 1px solid #456985; border-radius: 4px; }
.access-records table { width: 100%; border-spacing: 0; color: #e6f3ff; text-align: left; font-size: 13px; }
.access-records th { position: sticky; top: 0; z-index: 1; background: #244b65; white-space: nowrap; }
.access-records :is(th, td) { padding: 7px 9px; border-bottom: 1px solid #45698566; }
.access-records td:first-child { width: 90px; }
.access-records time { white-space: nowrap; font-variant-numeric: tabular-nums; }
.access-records tr:nth-child(even) { background: #203e5566; }
.access-photo-button { padding: 0; border: 0; background: transparent; color: inherit; cursor: zoom-in; }
.access-direction { white-space: nowrap; border-radius: 3px; padding: 2px 6px; background: #254c65; }
.access-direction[data-direction="进场"] { color: #a4ebd2; background: #235847; }
.access-empty { padding: 30px 0; color: #b7d2e5; text-align: center; }
.access-preview { display: grid; justify-items: start; gap: 10px; color: #dbe9f4; font-size: 13px; }
.access-preview .hd-button { display: inline-flex; gap: 5px; align-items: center; }
.access-preview svg { width: 14px; height: 14px; }
</style>
