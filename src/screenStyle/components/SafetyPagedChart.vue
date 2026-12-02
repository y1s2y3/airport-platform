<script setup>
import { ArrowLeft, ArrowRight } from '@element-plus/icons-vue'
import { computed, ref, watch } from 'vue'

const props = defineProps({
  rows: { type: Array, required: true },
  limit: { type: Number, required: true },
  emptyText: { type: String, required: true },
})
const page = ref(0)
const pages = computed(() => Math.max(1, Math.ceil(props.rows.length / props.limit)))
watch(pages, count => { page.value = Math.min(page.value, count - 1) })
const visible = computed(() => props.rows.slice(page.value * props.limit, (page.value + 1) * props.limit))
</script>

<template>
  <div v-if="rows.length" class="hd-paged-chart">
    <slot :rows="visible" />
    <div v-if="pages > 1" class="hd-mini-pager" role="group" aria-label="图表分页">
      <button type="button" aria-label="上一页" :disabled="page === 0" @click="page--"><ArrowLeft /></button>
      <span>{{ page + 1 }}/{{ pages }}</span>
      <button type="button" aria-label="下一页" :disabled="page === pages - 1" @click="page++"><ArrowRight /></button>
    </div>
  </div>
  <div v-else class="hd-chart-empty">{{ emptyText }}</div>
</template>
