<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { ArrowLeft, Close } from '@element-plus/icons-vue'
import { formatMachineAlertValue } from '../../utils/machineAlertReading.js'
import { getMapDeviceAlert, getMapMonitorSnapshot } from '../projectMapMonitor.js'
import { getPitDeviceSnapshot, pitCumulativeHistoryRows, pitDeviceIndicators, pitMeasureColumns } from '../pitDeviceMonitor.js'
import { exampleTrendTimes, majorTrendExamples, pitTrendExamples } from '../mock/mapTrendExamples.js'
import { getMachineTrendExamples } from '../mock/machineMonitorRecords.js'
import ProjectDeviceTrend from './ProjectDeviceTrend.vue'
import ProjectPitProfileTrend from './ProjectPitProfileTrend.vue'

const props = defineProps({
  device: { type: Object, required: true },
  project: { type: Object, required: true },
  today: { type: String, required: true },
  major: Boolean,
})
const emit = defineEmits(['close'])
const now = ref(new Date())
const showHistory = ref(false)
const closeButton = ref(null)
const historyAction = ref(null)
const pitCode = ref('')
const isPit = computed(() => props.major && props.device.type === 'pit')
const pitResults = computed(() => isPit.value ? pitDeviceIndicators(props.device).map(indicator => ({
  indicator, ...getPitDeviceSnapshot(props.device, indicator, props.today, now.value),
})) : [])
const pitResult = computed(() => pitResults.value.find(row => row.indicator.code === pitCode.value) || pitResults.value[0])
const indicator = computed(() => pitResult.value?.indicator)
const genericSnapshot = computed(() => isPit.value ? null : getMapMonitorSnapshot(props.device, props.today, now.value, props.major))
const readingGroups = computed(() => isPit.value
  ? pitResults.value.map(row => ({ ...row, hasReadings: Boolean(row.batch) }))
  : [{ ...genericSnapshot.value, hasReadings: genericSnapshot.value.readings.some(item => item.time) }])
const alert = computed(() => isPit.value
  ? pitResults.value.map(row => row.alert).filter(Boolean).sort((a, b) => b.time.localeCompare(a.time))[0]
  : getMapDeviceAlert(props.project, props.device, props.major, genericSnapshot.value.asOf))
const historyColumns = computed(() => isPit.value
  ? pitMeasureColumns(indicator.value).filter(column => column.key === 'cumulative')
  : genericSnapshot.value.columns)
const historyTimeKey = computed(() => isPit.value ? 'collectTime' : genericSnapshot.value.timeKey)
const historyTrend = computed(() => {
  const times = exampleTrendTimes(props.today, now.value)
  if (isPit.value) {
    const result = pitResult.value
    const batches = result?.batchesToday.filter(batch => !batch.example) || []
    const profiles = result?.profileBatchesToday.filter(batch => !batch.example) || []
    if (indicator.value?.profile && profiles.some(batch => batch.samples.some(sample => Number.isFinite(sample.cumulative)))) {
      return { profiles, example: false }
    }
    if (!indicator.value?.profile && batches.some(batch => Number.isFinite(batch.summary?.cumulative?.value))) {
      return { rows: pitCumulativeHistoryRows(batches), example: false }
    }
    const examples = pitTrendExamples(props.device, indicator.value, times)
    return { [indicator.value?.profile ? 'profiles' : 'rows']: examples, example: true }
  }
  if (!props.major) return { rows: getMachineTrendExamples(props.device, times), example: true }
  const { rows } = genericSnapshot.value
  const hasTrend = historyColumns.value.some(column => rows.filter(row => Number.isFinite(row[column.key])).length > 1)
  return { rows: hasTrend ? rows : majorTrendExamples(props.device, historyColumns.value, times), example: true }
})
const deviceLocation = computed(() => props.major
  ? [props.device.regionName, props.device.pointName].filter(Boolean).join(' · ')
  : props.device.location)
let clockTimer

onMounted(() => {
  closeButton.value?.focus({ preventScroll: true })
  clockTimer = window.setInterval(() => { now.value = new Date() }, 30_000)
})
onBeforeUnmount(() => window.clearInterval(clockTimer))

function toggleHistory(value) {
  showHistory.value = value
  nextTick(() => historyAction.value?.focus({ preventScroll: true }))
}
</script>

<template>
  <section v-if="device" id="hd-project-device-popup" class="hd-project-map-popup hd-map-device-popup"
    :class="{ 'is-history': showHistory }"
    role="dialog" aria-labelledby="hd-map-device-title" @keydown.esc.stop.prevent="emit('close')">
    <header>
      <h2 id="hd-map-device-title">{{ device.name }} · {{ showHistory ? '当日监测趋势' : '监测详情' }}</h2>
      <button ref="closeButton" type="button" class="hd-icon-button" aria-label="关闭设备弹窗" @click="emit('close')"><Close aria-hidden="true" /></button>
    </header>
    <div class="hd-map-device-content">
      <div class="hd-map-device-meta">
        <span class="hd-map-device-status" :data-status="device.status">{{ device.status || '状态未知' }}</span>
        <span>{{ project.name }}</span>
        <span v-if="deviceLocation">{{ deviceLocation }}</span>
        <span>{{ device.deviceNo || device.number || '—' }}</span>
        <span v-if="showHistory ? historyTrend.example : !isPit" class="hd-map-device-demo">演示数据</span>
      </div>
      <template v-if="showHistory">
        <div class="hd-map-device-history-actions">
          <button ref="historyAction" type="button" class="hd-button" @click="toggleHistory(false)"><ArrowLeft aria-hidden="true" />返回监测详情</button>
          <span>{{ today }}</span>
        </div>
        <div v-if="indicator" class="hd-map-device-filters">
          <label v-if="pitResults.length > 1">监测项
            <select class="hd-button" :value="indicator.code" @change="pitCode = $event.target.value">
              <option v-for="row in pitResults" :key="row.indicator.code" :value="row.indicator.code">{{ row.indicator.label }}</option>
            </select>
          </label>
          <span v-else>{{ indicator.label }}</span>
        </div>
        <ProjectPitProfileTrend v-if="indicator?.profile" :batches="historyTrend.profiles" />
        <ProjectDeviceTrend v-else :key="indicator?.code || device.id" :rows="historyTrend.rows" :columns="historyColumns" :time-key="historyTimeKey"
          :today="today" :cumulative="isPit" />
      </template>
      <template v-else>
        <section class="hd-map-device-section" :aria-label="isPit ? '最新监测成果' : '实时监测数据'">
          <div class="hd-map-device-section-head">
            <h3>{{ isPit ? '最新监测成果' : '实时监测数据' }}</h3>
            <button ref="historyAction" class="hd-button" type="button" @click="toggleHistory(true)">查看当日监测趋势</button>
          </div>
          <p v-if="device.status === '离线'" class="hd-map-device-empty">设备离线<span v-if="device.lastOnlineTime"> · 最后在线 {{ device.lastOnlineTime }}</span></p>
          <div v-for="group in readingGroups" :key="group.indicator?.code || device.id" :class="{ 'hd-pit-device-reading-group': group.indicator }">
            <h4 v-if="group.indicator">{{ group.indicator.label }}</h4>
            <p v-if="group.batch" class="hd-map-device-batch">
              <time>{{ group.batch.time }}</time>
              <span :data-verdict="group.batch.status">监测判定 {{ group.batch.status || '未判定' }}</span>
              <span v-if="group.batch.example" class="hd-map-device-demo">演示数据</span>
            </p>
            <dl v-if="group.hasReadings" class="hd-map-device-readings">
              <div v-for="item in group.readings" :key="item.key">
                <dt>{{ item.label }}</dt><dd>{{ item.value ?? '—' }}</dd>
                <small v-if="item.depth != null">深度 {{ item.depth }} m</small>
                <small v-else-if="item.time">{{ item.time }}</small>
              </div>
            </dl>
            <p v-else class="hd-map-device-empty">{{ isPit ? '该测点暂无设备采集成果' : '暂无采集记录' }}</p>
            <details v-if="group.indicator?.profile && group.batch?.samples.length" class="hd-map-device-depths">
              <summary>查看各深度成果</summary>
              <table>
                <thead><tr>
                  <th scope="col">深度（m）</th>
                  <th v-for="column in pitMeasureColumns(group.indicator, 'depth')" :key="column.key" scope="col">{{ column.label }}</th>
                </tr></thead>
                <tbody><tr v-for="sample in group.batch.samples" :key="sample.depth">
                  <td>{{ sample.depth }}</td><td>{{ sample.cumulative ?? '—' }}</td>
                  <td>{{ sample.delta ?? '—' }}</td><td>{{ sample.rate ?? '—' }}</td>
                </tr></tbody>
              </table>
            </details>
          </div>
        </section>
        <section class="hd-map-device-section" aria-label="最新告警">
          <div class="hd-map-device-section-head">
            <h3>最新告警</h3>
            <div v-if="alert" class="hd-map-device-alert-tags">
              <span v-if="alert.verdict" :data-verdict="alert.verdict">{{ alert.verdict }}</span>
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
              <div v-if="alert.depth != null"><dt>触发深度</dt><dd>{{ alert.depth }} m</dd></div>
            </dl>
            <p v-if="alert.description" class="hd-map-device-alert-description">{{ alert.description }}</p>
          </template>
          <p v-else class="hd-map-device-empty">该设备暂无告警记录</p>
        </section>
      </template>
    </div>
  </section>
</template>
