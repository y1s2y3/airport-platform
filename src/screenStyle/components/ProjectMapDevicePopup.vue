<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowLeft, Close } from '@element-plus/icons-vue'
import { formatMachineAlertValue } from '../../utils/machineAlertReading.js'
import { getMapDeviceAlert, getMapMonitorSnapshot } from '../projectMapMonitor.js'
import ProjectDeviceMonitorLedger from './ProjectDeviceMonitorLedger.vue'
import ProjectDeviceTrend from './ProjectDeviceTrend.vue'

const props = defineProps({
  device: { type: Object, default: null },
  devices: { type: Array, default: () => [] },
  project: { type: Object, required: true },
  today: { type: String, required: true },
  major: Boolean,
})
const emit = defineEmits(['close'])
const now = ref(new Date())
const showHistory = ref(false)
const filteredRows = ref(null)
const closeButton = ref(null)
const historyAction = ref(null)
const device = computed(() => props.device || props.devices[0])
const snapshot = computed(() => getMapMonitorSnapshot(device.value, props.today, now.value, props.major))
const alert = computed(() => getMapDeviceAlert(props.project, device.value, props.major, snapshot.value.asOf))
const hasReadings = computed(() => snapshot.value.readings.some(item => item.time))
const deviceLocation = computed(() => props.major
  ? [device.value.regionName, device.value.pointName].filter(Boolean).join(' · ')
  : device.value.location)
let clockTimer

onMounted(() => {
  closeButton.value?.focus({ preventScroll: true })
  clockTimer = window.setInterval(() => { now.value = new Date() }, 30_000)
})
onBeforeUnmount(() => window.clearInterval(clockTimer))

function toggleHistory(value) {
  filteredRows.value = null
  showHistory.value = value
  nextTick(() => historyAction.value?.focus({ preventScroll: true }))
}
</script>

<template>
  <section v-if="device" id="hd-project-device-popup" class="hd-project-map-popup hd-map-device-popup"
    :class="{ 'is-history': showHistory }"
    role="dialog" aria-labelledby="hd-map-device-title" @keydown.esc.stop.prevent="emit('close')">
    <header>
      <h2 id="hd-map-device-title">{{ device.name }} · {{ showHistory ? '当日监测数据' : '监测详情' }}</h2>
      <button ref="closeButton" type="button" class="hd-icon-button" aria-label="关闭设备弹窗" @click="emit('close')"><Close aria-hidden="true" /></button>
    </header>
    <div class="hd-map-device-content">
      <div class="hd-map-device-meta">
        <span class="hd-map-device-status" :data-status="device.status">{{ device.status || '状态未知' }}</span>
        <span>{{ project.name }}</span>
        <span v-if="deviceLocation">{{ deviceLocation }}</span>
        <span>{{ device.deviceNo || device.number || '—' }}</span>
        <span class="hd-map-device-demo">演示数据</span>
      </div>
      <template v-if="showHistory">
        <div class="hd-map-device-history-actions">
          <button ref="historyAction" type="button" class="hd-button" @click="toggleHistory(false)"><ArrowLeft aria-hidden="true" />返回监测详情</button>
          <span>{{ today }}</span>
        </div>
        <ProjectDeviceTrend :rows="filteredRows ?? snapshot.rows" :columns="snapshot.columns" :time-key="snapshot.timeKey" />
        <ProjectDeviceMonitorLedger :device="device" :today="today" :major="major" :records="snapshot.rows" compact @filtered="filteredRows = $event" />
      </template>
      <template v-else>
        <section class="hd-map-device-section" aria-label="实时监测数据">
          <div class="hd-map-device-section-head">
            <h3>实时监测数据</h3>
            <button ref="historyAction" class="hd-button" type="button" @click="toggleHistory(true)">查看当日监测数据</button>
          </div>
          <p v-if="device.status === '离线'" class="hd-map-device-empty">设备离线<span v-if="snapshot.lastOnline"> · 最后在线 {{ snapshot.lastOnline }}</span></p>
          <dl v-if="hasReadings" class="hd-map-device-readings">
            <div v-for="item in snapshot.readings" :key="item.key">
              <dt>{{ item.label }}</dt><dd>{{ item.value ?? '—' }}</dd><small v-if="item.time">{{ item.time }}</small>
            </div>
          </dl>
          <p v-else class="hd-map-device-empty">暂无采集记录</p>
        </section>
        <section class="hd-map-device-section" aria-label="最新告警">
          <div class="hd-map-device-section-head">
            <h3>最新告警</h3>
            <div v-if="alert" class="hd-map-device-alert-tags">
              <span :data-level="alert.level">{{ alert.level || '—' }}</span>
              <span :data-status="alert.status">{{ alert.status || '—' }}</span>
            </div>
          </div>
          <template v-if="alert">
            <p class="hd-map-device-alert-title">{{ alert.title }}<time>{{ alert.time }}</time></p>
            <dl class="hd-map-device-alert-fields">
              <div><dt>监测指标</dt><dd>{{ alert.metric || '—' }}</dd></div>
              <div><dt>告警读数</dt><dd>{{ formatMachineAlertValue(alert.current, alert.unit) }}</dd></div>
              <div><dt>阈值</dt><dd>{{ formatMachineAlertValue(alert.threshold, alert.unit) }}</dd></div>
            </dl>
            <p v-if="alert.description" class="hd-map-device-alert-description">{{ alert.description }}</p>
          </template>
          <p v-else class="hd-map-device-empty">该设备暂无告警记录</p>
        </section>
      </template>
    </div>
  </section>
</template>
