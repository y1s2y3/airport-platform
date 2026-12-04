<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { Close, VideoCamera } from '@element-plus/icons-vue'

const props = defineProps({
  device: { type: Object, required: true },
})
const emit = defineEmits(['close'])

const now = ref(new Date())
const closeButton = ref(null)
let timer
const isOnline = computed(() => props.device.deviceStatus === '在线')
const clockText = computed(() => {
  const d = now.value
  const pad = n => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
})

onMounted(() => {
  timer = setInterval(() => { now.value = new Date() }, 1000)
  nextTick(() => closeButton.value?.focus())
})
onBeforeUnmount(() => clearInterval(timer))
</script>

<template>
  <div class="hd-video-viewer" role="dialog" aria-modal="true"
    :aria-label="'实时监控画面 · ' + (device.deviceName || '')" @click.self="emit('close')">
    <div class="hd-video-viewer-panel">
      <header>
        <div class="hd-video-viewer-title">
          <strong :title="device.deviceName">{{ device.deviceName || '视频设备' }}</strong>
          <span>{{ device.deviceId || '—' }} · {{ device.area || '未分区' }} · {{ device.deviceType || '—' }}</span>
        </div>
        <button ref="closeButton" class="hd-icon-button" type="button" aria-label="关闭监控画面" @click="emit('close')"><Close /></button>
      </header>

      <div class="hd-video-player" :class="{ 'is-offline': !isOnline }">
        <span class="hd-video-live" :class="{ 'is-offline': !isOnline }"><i aria-hidden="true"></i>{{ isOnline ? 'LIVE' : 'OFFLINE' }}</span>
        <span class="hd-video-badge"><VideoCamera aria-hidden="true" /> {{ device.channelId ? '通道 ' + device.channelId : '视频通道' }}</span>
        <div class="hd-video-feed" aria-hidden="true">
          <span class="hd-video-scan" />
          <span class="hd-video-grid" />
        </div>
        <div v-if="!isOnline" class="hd-video-offline">
          <strong>设备离线，暂无实时画面</strong>
          <span>{{ device.deviceStatus }} · 请检查设备供电与网络连接</span>
        </div>
        <div v-else class="hd-video-watermark">
          <span>{{ device.deviceName }}</span>
          <small>{{ device.area || '未分区' }}</small>
        </div>
        <div class="hd-video-meta">
          <span>{{ device.area || '未分区' }} · {{ device.deviceStatus }}</span>
          <span>{{ clockText }}</span>
        </div>
      </div>

      <footer>
        <span>演示画面 · 接入 GB28181 后展示实时视频流</span>
        <span class="hd-video-foot-meta">{{ device.vendor || '—' }} · {{ device.deviceType || '—' }}</span>
      </footer>
    </div>
  </div>
</template>
