<script setup>
/**
 * 数字周报 · 切页图表容器
 * 统一 echarts 初始化 / 自适应 / 销毁；option 变化时整体替换，避免残影。
 * 对外抛出 chart-click（图表元素点击），供「点击项目看明细」等交互使用。
 */
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import * as echarts from 'echarts'

const props = defineProps({
  option: { type: Object, required: true },
})
const emit = defineEmits(['chart-click'])

const el = ref(null)
let instance = null
let observer = null

function render() {
  if (!el.value || !props.option) return
  if (!instance) {
    instance = echarts.init(el.value, null, { renderer: 'canvas' })
    instance.on('click', (params) => emit('chart-click', params))
  }
  instance.setOption(props.option, true)
  instance.resize()
}

onMounted(() => {
  render()
  if (typeof ResizeObserver !== 'undefined' && el.value) {
    observer = new ResizeObserver(() => instance?.resize())
    observer.observe(el.value)
  }
})

watch(
  () => props.option,
  () => render(),
  { deep: true },
)

onBeforeUnmount(() => {
  if (observer) observer.disconnect()
  if (instance) instance.dispose()
  observer = null
  instance = null
})
</script>

<template>
  <div ref="el" class="ws-chart"></div>
</template>

<style scoped>
.ws-chart {
  width: 100%;
  height: 100%;
  min-height: 0;
}
</style>
