<script setup>
import { computed, inject } from 'vue'
import { dashboardCountProgress } from '../dashboardMotion.js'

const props = defineProps({
  value: { type: [Number, String], required: true },
})

const progress = inject(dashboardCountProgress, null)
const text = computed(() => String(props.value))
const number = computed(() => {
  const match = text.value.match(/^(-?[\d,]+)(\.\d+)?(%?)$/)
  if (!match) return null

  const digits = match[2] ? match[2].length - 1 : 0
  return {
    target: Number(match[1].replaceAll(',', '') + (match[2] || '')),
    suffix: match[3],
    formatter: new Intl.NumberFormat('zh-CN', {
      useGrouping: match[1].includes(','),
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    }),
  }
})
const display = computed(() => {
  const item = number.value
  if (!item || !progress || progress.value === 1) return text.value
  const eased = 1 - (1 - progress.value) ** 3
  return item.formatter.format(item.target * eased) + item.suffix
})
</script>

<template>
  <span class="hd-motion-value">
    <span aria-hidden="true">{{ display }}</span>
    <span class="hd-motion-value-text">{{ text }}</span>
  </span>
</template>
