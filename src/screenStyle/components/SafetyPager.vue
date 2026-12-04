<script setup>
import { computed } from 'vue'

const props = defineProps({
  label: { type: String, default: '分页' },
  total: { type: Number, required: true },
  page: { type: Number, required: true },
  pageSize: { type: Number, required: true },
  sizes: { type: Array, default: () => [10, 20, 50] },
})
const emit = defineEmits(['update:page', 'update:pageSize'])

const pages = computed(() => Math.max(1, Math.ceil(props.total / props.pageSize)))
const pageNumbers = computed(() => {
  const start = Math.max(1, Math.min(props.page - 2, pages.value - 4))
  const end = Math.min(pages.value, start + 4)
  return Array.from({ length: end - start + 1 }, (_, index) => start + index)
})

function changePage(value) {
  const next = Math.min(Math.max(1, value), pages.value)
  if (next !== props.page) emit('update:page', next)
}
</script>

<template>
  <div class="hd-pagination" role="group" :aria-label="label">
    <span>共 {{ total }} 条</span>
    <select :value="pageSize" aria-label="每页条数" @change="emit('update:pageSize', Number($event.target.value))">
      <option v-for="size in sizes" :key="size" :value="size">{{ size }} 条/页</option>
    </select>
    <button type="button" :disabled="page <= 1" aria-label="上一页" @click="changePage(page - 1)">上一页</button>
    <button v-for="number in pageNumbers" :key="number" type="button" class="hd-page-number"
      :class="{ 'is-current': number === page }" :aria-current="number === page ? 'page' : undefined"
      :aria-label="'第 ' + number + ' 页'" @click="changePage(number)">{{ number }}</button>
    <button type="button" :disabled="page >= pages" aria-label="下一页" @click="changePage(page + 1)">下一页</button>
  </div>
</template>
