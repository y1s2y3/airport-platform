<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { ArrowLeft, Close } from '@element-plus/icons-vue'
import ProjectAiAlertLedger from './ProjectAiAlertLedger.vue'
import ProjectAiAlertSnapshot from './ProjectAiAlertSnapshot.vue'
import ProjectAlertDetail from './ProjectAlertDetail.vue'
import ProjectVideoFeed from './ProjectVideoFeed.vue'

const props = defineProps({
  device: { type: Object, required: true },
  project: { type: Object, required: true },
})
const emit = defineEmits(['close'])
const showHistory = ref(false)
const selectedAlert = ref(null)
const closeButton = ref(null)
const historyButton = ref(null)
const historyBackButton = ref(null)
const latestSnapshot = ref(null)
const alertBackButton = ref(null)
const alertTime = row => row.dashboardTime || row.occurredAt || ''
const latestAlert = computed(() => props.device.alerts.reduce((latest, row) =>
  !latest || alertTime(row) > alertTime(latest) ? row : latest, null))
let snapshotButton

onMounted(() => closeButton.value?.focus({ preventScroll: true }))

function openHistory() {
  showHistory.value = true
  nextTick(() => historyBackButton.value?.focus())
}

function closeHistory() {
  showHistory.value = false
  nextTick(() => historyButton.value?.focus())
}

function openAlert(row) {
  snapshotButton = document.activeElement
  selectedAlert.value = row
  nextTick(() => alertBackButton.value?.focus())
}

function closeAlert() {
  selectedAlert.value = null
  nextTick(() => {
    const button = snapshotButton?.isConnected ? snapshotButton : latestSnapshot.value
    button?.focus()
    snapshotButton = null
  })
}

function goBack() {
  if (selectedAlert.value) closeAlert()
  else if (showHistory.value) closeHistory()
  else emit('close')
}
</script>

<template>
  <section id="hd-project-camera-popup" class="hd-project-map-popup hd-map-camera-popup"
    role="dialog" aria-labelledby="hd-project-camera-title"
    @keydown.esc.stop.prevent="goBack">
    <header>
      <h2 id="hd-project-camera-title">{{ device.deviceName || 'AI摄像头' }} - {{ device.deviceId || '—' }}</h2>
      <button ref="closeButton" type="button" class="hd-icon-button" aria-label="关闭摄像头弹窗" @click="emit('close')">
        <Close aria-hidden="true" />
      </button>
    </header>
    <div class="camera-popup-content">
      <dl class="camera-popup-meta">
        <div><dt>区域</dt><dd>{{ [project.name, device.area].filter(Boolean).join(' · ') }}</dd></div>
        <div><dt>状态</dt><dd class="hd-map-device-status" :data-status="device.deviceStatus">{{ device.deviceStatus || '未知' }}</dd></div>
      </dl>
      <template v-if="!showHistory && !selectedAlert">
        <section class="camera-live-panel" aria-label="实时画面">
          <ProjectVideoFeed :device="device" :demo="device.isDemo" />
        </section>
        <section class="camera-latest-alert" aria-labelledby="hd-project-camera-latest">
          <div class="camera-section-heading">
            <h3 id="hd-project-camera-latest">最新AI预警</h3>
            <button ref="historyButton" type="button" class="hd-button" @click="openHistory">查看历史预警</button>
          </div>
          <div v-if="latestAlert" class="camera-alert-preview">
            <button ref="latestSnapshot" type="button" class="camera-alert-snapshot hd-text-button"
              :aria-label="'查看最新预警详情 · ' + latestAlert.alertType" @click="openAlert(latestAlert)">
              <ProjectAiAlertSnapshot :row="latestAlert" />
            </button>
            <div class="camera-alert-info">
              <div class="camera-alert-title">
                <strong>{{ latestAlert.alertType || 'AI预警' }}</strong>
                <span class="hd-work-state" :class="{ 'is-warning': latestAlert.status === '未处置' }">{{ latestAlert.status || '—' }}</span>
              </div>
              <p>{{ latestAlert.content || '—' }}</p>
              <div class="camera-alert-meta">
                <time>{{ alertTime(latestAlert) || '—' }}</time>
                <span>发生位置 {{ latestAlert.location || '—' }}</span>
              </div>
            </div>
          </div>
          <p v-else class="camera-alert-empty">暂无 AI 预警记录</p>
        </section>
      </template>
      <section v-if="showHistory" v-show="!selectedAlert" aria-labelledby="hd-project-camera-ledger">
        <div class="camera-section-heading camera-history-heading">
          <button ref="historyBackButton" type="button" class="hd-back-button" @click="closeHistory">
            <ArrowLeft aria-hidden="true" />返回实时画面
          </button>
          <h3 id="hd-project-camera-ledger">AI预警台账</h3>
        </div>
        <ProjectAiAlertLedger :rows="device.alerts" :week-rows="device.weekAlerts" @select="openAlert" />
      </section>
      <section v-if="selectedAlert" aria-label="预警详情">
        <button ref="alertBackButton" type="button" class="hd-back-button" @click="closeAlert">
          <ArrowLeft aria-hidden="true" />{{ showHistory ? '返回AI预警台账' : '返回实时画面' }}
        </button>
        <ProjectAlertDetail :alert="{ sourceKey: 'video', record: selectedAlert, project: project.name }" />
      </section>
    </div>
  </section>
</template>

<style scoped>
.camera-popup-content { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; padding: 13px 17px 16px; }
.camera-popup-content h3 { margin: 0 0 7px; font-size: 16px; }
.camera-popup-meta, .camera-popup-meta > div { display: flex; align-items: center; gap: 7px; }
.camera-popup-meta { margin: 0; flex-wrap: wrap; gap: 8px 22px; font-size: 13px; }
.camera-popup-meta dt { color: #a4c7dd; }
.camera-popup-meta dd { margin: 0; }
.camera-live-panel {
  display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; padding: 10px;
  border: 1px solid #365f7c; border-radius: 4px; background: #091d2c;
}
.camera-live-panel .hd-video-player { width: 100%; justify-self: stretch; margin-inline-end: 0; }
.camera-latest-alert {
  display: grid; gap: 10px; padding: 10px;
  border: 1px solid #365f7c; border-radius: 4px; background: #091d2c;
}
.camera-section-heading, .camera-alert-title { display: flex; align-items: center; gap: 8px; }
.camera-section-heading { justify-content: space-between; }
.camera-section-heading h3 { margin: 0; }
.camera-history-heading { margin-bottom: 9px; justify-content: flex-start; gap: 14px; }
.camera-alert-preview { display: grid; grid-template-columns: 112px minmax(0, 1fr); align-items: start; gap: 11px; }
.camera-alert-snapshot { width: 100%; margin: 0; }
.camera-alert-info { display: grid; gap: 5px; font-size: 13px; overflow-wrap: anywhere; }
.camera-alert-title strong { color: #f3faff; font-size: 14px; }
.camera-alert-meta { display: flex; flex-wrap: wrap; gap: 4px 12px; color: #a4c7dd; font-size: 12px; }
.camera-alert-empty { padding: 9px 0; color: #b1c9da; font-size: 13px; }
.camera-popup-content .hd-back-button svg { width: 15px; height: 15px; }
</style>
