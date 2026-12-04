<script setup>
import { ref, watch } from 'vue'

const props = defineProps({
  row: { type: Object, required: true },
})
const failed = ref(false)
watch(() => props.row.snapshotUrl, () => { failed.value = false })
</script>

<template>
  <figure class="alert-snapshot">
    <img v-if="row.snapshotUrl && !failed" :src="row.snapshotUrl" :alt="(row.alertType || 'AI预警') + '截图'"
      @error="failed = true">
    <span v-else class="snapshot-empty">暂无截图</span>
    <figcaption v-if="row.snapshotUrl && !failed && row.snapshotIsDemo">演示截图</figcaption>
  </figure>
</template>

<style scoped>
.alert-snapshot {
  position: relative;
  display: grid;
  place-items: center;
  min-width: 0;
  min-height: 32px;
  margin: 0;
  overflow: hidden;
  border: 1px solid #5a88a65c;
  border-radius: 4px;
  background: #0c1b2a;
}
.alert-snapshot img { display: block; width: 100%; max-height: 285px; object-fit: contain; }
.alert-snapshot:has(.snapshot-empty) { padding: 4px; }
.snapshot-empty { color: #b5cadb; font-size: 12px; }
.alert-snapshot figcaption {
  position: absolute;
  inset: auto 2px 2px auto;
  padding: 1px 3px;
  border-radius: 2px;
  background: #102338e8;
  color: #f0f7ff;
  font-size: 10px;
  line-height: 1.2;
  white-space: nowrap;
}
</style>
