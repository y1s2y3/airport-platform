<script setup>
import { ref } from 'vue'
import demoCapture from '../assets/access-capture-demo.png'

defineProps({
  row: { type: Object, required: true },
  vehicle: Boolean,
  large: Boolean,
})
const failed = ref(false)
</script>

<template>
  <span class="access-capture" :class="{ 'is-large': large }">
    <img v-if="row.photoUrl && !failed" :src="row.photoUrl" :alt="row.subject + '的通行抓拍'" referrerpolicy="no-referrer" @error="failed = true">
    <span v-else-if="row.example && !row.photoUrl" class="access-demo-photo" role="img" :aria-label="vehicle ? '车辆道闸演示照片' : '人员闸机演示照片'"
      :style="{ backgroundImage: `url(${demoCapture})`, backgroundPosition: vehicle ? 'right center' : 'left center' }">
      <span>演示图</span>
    </span>
    <span v-else class="access-capture-empty">暂无抓拍</span>
  </span>
</template>

<style scoped>
.access-capture { display: inline-grid; width: 72px; height: 58px; place-items: center; overflow: hidden; border-radius: 4px; background: #183247; }
.access-capture.is-large { display: grid; width: min(340px, 100%); height: auto; min-height: 156px; margin-inline: auto; }
.access-capture img { width: 100%; height: 100%; object-fit: cover; }
.access-capture.is-large img { max-height: 390px; object-fit: contain; }
.access-demo-photo { position: relative; width: 100%; height: 100%; background-size: 200% auto; background-repeat: no-repeat; }
.is-large .access-demo-photo { aspect-ratio: 1; }
.access-demo-photo > span { position: absolute; right: 3px; bottom: 3px; padding: 1px 4px; border-radius: 2px; background: #081c2dea; color: #fff; font-size: 11px; }
.access-capture-empty { color: #a8c4d6; font-size: 12px; }
</style>
