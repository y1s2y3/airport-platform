<script setup>
import { computed, ref, watch } from 'vue'
import { VideoCamera } from '@element-plus/icons-vue'
import demoSnapshot from '../../coc/assets/video-monitor-thumb.png'

const props = defineProps({
  device: { type: Object, required: true },
  demo: Boolean,
})
const playing = ref(false)
const failed = ref(false)
const online = computed(() => props.device.deviceStatus === '在线')
const stream = computed(() => {
  if (!online.value || !props.device.streamUrl) return ''
  try {
    const url = new URL(props.device.streamUrl, document.baseURI)
    return ['http:', 'https:'].includes(url.protocol) ? url.href : ''
  } catch {
    return ''
  }
})
watch(stream, () => { playing.value = false; failed.value = false })
const showDemo = computed(() => online.value && !stream.value && props.demo)
const playerState = computed(() => {
  if (!online.value) return (props.device.deviceStatus || '状态未知') + '，暂无实时画面'
  if (failed.value) return '视频流暂时无法播放'
  return stream.value ? '' : '尚未接入实时视频流'
})
</script>

<template>
  <div class="hd-video-player">
    <video v-if="stream && !failed" :key="stream" class="hd-video-media" :src="stream" controls muted autoplay playsinline
      :aria-label="device.deviceName + '实时画面'" @playing="playing = true" @pause="playing = false" @error="failed = true" />
    <img v-else-if="showDemo" class="hd-video-media" :src="demoSnapshot" alt="施工现场演示画面">
    <span v-if="(playing && !failed) || showDemo" class="hd-video-live" :class="{ 'is-demo': showDemo }">
      <i v-if="!showDemo" aria-hidden="true"></i>{{ showDemo ? '演示画面' : '实时' }}
    </span>
    <div v-if="playerState" class="video-state" :class="{ 'over-demo': showDemo }" role="status">
      <VideoCamera v-if="!showDemo" aria-hidden="true" />
      <span>{{ playerState }}</span>
    </div>
  </div>
</template>

<style scoped>
.hd-video-player {
  position: relative; width: 100%; aspect-ratio: 16 / 9; overflow: hidden;
  border: 1px solid #2f5a78; border-radius: 4px;
  background: radial-gradient(ellipse at 50% 38%, #173650, #061019 68%, #03080e);
}
.hd-video-media { display: block; width: 100%; height: 100%; object-fit: cover; }
.hd-video-live {
  position: absolute; top: 9px; left: 10px; display: inline-flex; align-items: center; gap: 6px;
  padding: 2px 8px; border: 1px solid #ff6b7a; border-radius: 3px;
  background: #2a0b12e6; color: #ffc2c8; font-size: 12px; pointer-events: none;
}
.hd-video-live i { width: 6px; height: 6px; border-radius: 50%; background: #ff6776; }
.hd-video-live.is-demo { border-color: #557c98; background: #0c2038eb; color: #d7eeff; }
.video-state {
  position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; gap: 9px;
  color: #c8dbea; font-size: 14px; text-align: center;
}
.video-state svg { width: 25px; height: 25px; color: #8eafc7; }
.video-state.over-demo {
  inset: auto 0 0; display: block; padding: 6px 10px;
  background: #081826e8; text-align: left; font-size: 12px;
}
</style>
