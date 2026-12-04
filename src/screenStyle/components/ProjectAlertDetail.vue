<script setup>
import { computed } from 'vue'
import { formatMachineAlertMetric, formatMachineAlertValue } from '../../utils/machineAlertReading.js'
import ProjectAiAlertSnapshot from './ProjectAiAlertSnapshot.vue'

const props = defineProps({ alert: { type: Object, required: true } })
const isVideo = computed(() => props.alert.sourceKey === 'video')
const alertDetails = computed(() => {
  const { record, sourceKey, project } = props.alert
  if (sourceKey === 'video') {
    return [
      ['预警类型', record.alertType], ['预警状态', record.status],
      ['预警时间', record.dashboardTime], ['所属项目', project],
      ['发生位置', record.location], ['摄像头名称', record.camera],
      ['预警编号', record.alertNo],
    ]
  }
  if (sourceKey === 'major') {
    return [
      ['预警类型', record.alertType], ['监测区域', record.region],
      ['监测点位', record.point], ['设备名称', record.deviceName],
      ['超限指标', record.indicatorName], ['当前数值', reading(record.currentValue, record.unit)],
      ['预警阈值', reading(record.threshold, record.unit)], ['预警等级', record.level],
      ['发生时间', record.time], ['处置状态', record.status],
      ['预警内容', record.detail || record.content, true],
    ]
  }
  return [
    ['预警类型', record.alertType], ['设备名称', record.device],
    ['超限指标', formatMachineAlertMetric(record.metric, record.unit)], ['当前数值', formatMachineAlertValue(record.current, record.unit)],
    ['预警阈值', formatMachineAlertValue(record.threshold, record.unit)], ['预警时间', record.time],
    ['预警区域', record.location, true],
    ['预警内容', record.summary, true],
    ['预警等级', record.severity], ['预警状态', record.status],
  ]
})

const disposalDetails = computed(() => {
  const { record, sourceKey } = props.alert
  if (record.status !== '已处置') return []
  if (sourceKey === 'video') {
    return [
      ['处置结果', record.disposition], ['处置人', record.disposedBy || record.handler],
      ['处置时间', record.dashboardDisposedAt || record.disposedAt], ['处置说明', record.disposalNote],
      ['处置附件', record.disposalAttachments?.map(file => file.name || file).join('、')],
    ]
  }
  if (sourceKey === 'major') {
    return [
      ['处置结果', record.handlingResult], ['处置人', record.handler], ['处置时间', record.handlingTime],
      ['处置说明', record.handlingContent], ['处置附件', record.handlingAttachments?.join('、')],
    ]
  }
  return [['处理结果', record.result], ['预警说明', record.content], ['处理人', record.handler], ['处理时间', record.handleTime]]
})

function reading(value, unit) {
  return value == null || value === '' ? '' : [value, unit].filter(item => item != null && item !== '').join(' ')
}
</script>

<template>
  <div class="hd-task-detail hd-alert-detail" :class="{ 'has-snapshot': isVideo }">
    <section v-if="isVideo" class="snapshot-panel" aria-label="预警截图">
      <h3>预警截图</h3>
      <ProjectAiAlertSnapshot :row="alert.record" />
    </section>
    <section aria-label="预警信息">
      <h3>预警信息</h3>
      <dl class="alert-detail-fields">
        <div v-for="[label, value, wide] in alertDetails" :key="label" :class="{ 'is-wide': wide }">
          <dt>{{ label }}</dt>
          <dd>
            <span v-if="label === '预警等级' || label.endsWith('状态')" class="hd-work-state"
              :class="{ 'is-danger': value === '重大预警', 'is-warning': value === '未处置' || value === '较大预警' }">{{ value || '—' }}</span>
            <template v-else>{{ value || '—' }}</template>
          </dd>
        </div>
      </dl>
      <template v-if="isVideo">
        <h3 class="alert-description-title">预警内容</h3>
        <p class="alert-description">{{ alert.record.content || '—' }}</p>
      </template>
    </section>
    <section v-if="disposalDetails.length" class="alert-disposal" aria-label="处置信息">
      <h3>处置信息</h3>
      <dl class="alert-detail-fields">
        <div v-for="[label, value] in disposalDetails" :key="label"><dt>{{ label }}</dt><dd>{{ value || '—' }}</dd></div>
      </dl>
    </section>
  </div>
</template>

<style scoped>
.hd-alert-detail { padding-block: 12px; }
.has-snapshot { display: grid; grid-template-columns: minmax(0, 1.1fr) minmax(260px, 1fr); align-items: start; gap: 20px; }
.hd-alert-detail h3 { margin: 0 0 8px; font-size: 15px; }
.alert-detail-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  margin: 0;
  border-top: 1px solid #40637d;
  border-left: 1px solid #40637d;
}
.alert-detail-fields > div {
  display: grid;
  grid-template-columns: 106px minmax(0, 1fr);
  border-right: 1px solid #40637d;
  border-bottom: 1px solid #40637d;
}
.alert-detail-fields > .is-wide, .alert-disposal { grid-column: 1 / -1; }
.alert-detail-fields :is(dt, dd) { margin: 0; padding: 7px 9px; overflow-wrap: anywhere; }
.alert-detail-fields dt { background: #244359; color: #c6deef; }
.alert-detail-fields dd { background: #152b41; }
.has-snapshot .alert-detail-fields { grid-template-columns: minmax(0, 1fr); }
.hd-alert-detail .alert-description-title { margin-top: 14px; }
.alert-description { padding: 9px; border-radius: 3px; background: #203b53; }
.alert-disposal { margin-top: 14px; }
@media (max-width: 680px) {
  .has-snapshot, .alert-detail-fields { grid-template-columns: minmax(0, 1fr); }
}
</style>
