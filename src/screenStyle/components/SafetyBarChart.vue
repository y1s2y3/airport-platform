<script setup>
import { ArrowLeft, ArrowRight } from '@element-plus/icons-vue'
import { computed, ref, watch } from 'vue'

const props = defineProps({
  rows: { type: Array, required: true },
  maximum: { type: Number, default: 0 },
  unit: { type: String, required: true },
  counts: Boolean,
  pageSize: { type: Number, default: 0 },
  emptyText: { type: String, required: true },
})
defineEmits(['select'])
const page = ref(0)
const pages = computed(() => props.pageSize ? Math.max(1, Math.ceil(props.rows.length / props.pageSize)) : 1)
const visibleRows = computed(() => props.pageSize
  ? props.rows.slice(page.value * props.pageSize, (page.value + 1) * props.pageSize)
  : props.rows)
watch(pages, count => { page.value = Math.min(page.value, count - 1) })
const scale = computed(() => Math.max(1, props.maximum, ...props.rows.map(row => row.total)))
</script>

<template>
  <div v-if="rows.length" class="hd-bar-chart" :class="{ 'hd-has-counts': counts }">
    <div v-for="row in visibleRows" :key="row.id" class="hd-chart-row">
      <button class="hd-chart-name" type="button" :title="row.label" @click="$emit('select', row)">
        <b v-if="row.rank" class="hd-chart-rank">{{ row.rank }}</b><span>{{ row.label }}</span>
      </button>
      <div class="hd-chart-track">
        <button v-for="segment in row.segments.filter(item => item.value > 0)" :key="segment.label"
          type="button" :style="{ width: segment.value / scale * 100 + '%', '--hd-series': segment.color }"
          :aria-label="row.label + ' ' + segment.label + ' ' + segment.value + ' ' + unit"
          :title="segment.label + ' ' + segment.value + ' ' + unit" @click="$emit('select', row, segment)"></button>
      </div>
      <span class="hd-chart-total">{{ row.total }} <small>{{ unit }}</small></span>
      <div v-if="counts" class="hd-chart-counts">
        <button v-for="segment in row.segments.filter(item => item.value > 0)" :key="segment.label"
          type="button" :title="segment.label" @click="$emit('select', row, segment)">
          <i :style="{ background: segment.color }"></i>{{ segment.short || segment.label }} <b>{{ segment.value }}</b>
        </button>
      </div>
    </div>
    <div v-if="pages > 1" class="hd-mini-pager" role="group" aria-label="图表分页">
      <button type="button" aria-label="上一页" :disabled="page === 0" @click="page--"><ArrowLeft /></button>
      <span>{{ page + 1 }}/{{ pages }}</span>
      <button type="button" aria-label="下一页" :disabled="page === pages - 1" @click="page++"><ArrowRight /></button>
    </div>
  </div>
  <div v-else class="hd-chart-empty">{{ emptyText }}</div>
</template>
