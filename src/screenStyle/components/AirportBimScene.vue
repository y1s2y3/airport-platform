<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Minus, Plus, RefreshRight, Top } from '@element-plus/icons-vue'
import { airportHomeView, airportTopView, airportViewSize, airportZoom, airportZoomLimits } from '../airportBimModel.js'
import { drawAirportModel } from '../airportBimRenderer.js'

const props = defineProps({
  view: { type: Object, required: true },
  framing: { type: Number, default: 1 },
  viewport: { type: Object, default: () => airportViewSize },
  selected: { type: String, default: '' },
  equipment: { type: Array, default: () => [] },
  pickable: Boolean,
  active: Boolean,
  focused: Boolean,
  decorative: Boolean,
  interactive: Boolean,
})
const emit = defineEmits(['update:view', 'select-project'])
const canvas = ref(null)
const hovered = ref('')
const dragging = ref(false)
const canvasStyle = computed(() => ({
  width: props.viewport.width + 'px',
  height: props.viewport.height + 'px',
  left: (airportViewSize.width - props.viewport.width) / 2 + 'px',
  top: (airportViewSize.height - props.viewport.height) / 2 + 'px',
}))
let context, frame, pointer
let hitAreas = []

const clamp = (value, min, max) => Math.min(max, Math.max(min, value))
function update(view) {
  emit('update:view', { ...props.view, ...view })
}
function zoom(factor) {
  update({ zoom: airportZoom(props.view.zoom * factor) })
}
function redraw() {
  if (!context || frame || !props.active) return
  frame = requestAnimationFrame(() => {
    frame = null
    hitAreas = drawAirportModel(context, props.view, {
      hovered: hovered.value, selected: props.selected, pickable: props.pickable, equipment: props.equipment,
      framing: props.framing, viewport: props.viewport,
    })
  })
}
onMounted(() => {
  context = canvas.value.getContext('2d')
  redraw()
})
onUnmounted(() => cancelAnimationFrame(frame))
watch(() => [props.view, props.framing, props.viewport, props.active, props.selected, props.pickable, props.equipment, hovered.value], redraw)

function hit(event) {
  if (!props.pickable || !context) return ''
  const rect = canvas.value.getBoundingClientRect()
  const x = (event.clientX - rect.left) * props.viewport.width / rect.width
  const y = (event.clientY - rect.top) * props.viewport.height / rect.height
  return hitAreas.find(area => context.isPointInPath(area.outline, x, y))?.id || ''
}
function pointerDown(event) {
  if (event.button !== 0) return
  const ratio = props.viewport.width / canvas.value.getBoundingClientRect().width
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, ratio, view: props.view }
  canvas.value.setPointerCapture(event.pointerId)
}
function pointerMove(event) {
  if (pointer?.id !== event.pointerId) {
    hovered.value = hit(event)
    return
  }
  const dx = (event.clientX - pointer.x) * pointer.ratio
  const dy = (event.clientY - pointer.y) * pointer.ratio
  if (Math.hypot(dx, dy) < 5 && !dragging.value) return
  dragging.value = true
  hovered.value = ''
  update({ yaw: pointer.view.yaw + dx * .005, pitch: clamp(pointer.view.pitch + dy * .0038, .48, Math.PI / 2) })
}
function pointerFinish(event) {
  if (pointer?.id !== event.pointerId) return
  const project = !dragging.value && event.type === 'pointerup' && hit(event)
  pointer = null
  dragging.value = false
  if (project) emit('select-project', project, canvas.value)
}
function handleKey(event) {
  const actions = {
    ArrowLeft: () => update({ yaw: props.view.yaw - .18 }),
    ArrowRight: () => update({ yaw: props.view.yaw + .18 }),
    ArrowUp: () => update({ pitch: clamp(props.view.pitch + .13, .48, Math.PI / 2) }),
    ArrowDown: () => update({ pitch: clamp(props.view.pitch - .13, .48, Math.PI / 2) }),
  }
  if (!actions[event.key]) return
  event.preventDefault()
  actions[event.key]()
}
</script>

<template>
  <div class="airport-bim-scene" :class="{ 'is-focused': focused, 'is-decorative': decorative, 'is-interactive': interactive }" :aria-hidden="decorative || undefined">
    <canvas ref="canvas" class="airport-bim-canvas" :width="viewport.width" :height="viewport.height" :style="canvasStyle"
      :class="{ 'is-dragging': dragging, 'is-picking': hovered }"
      :tabindex="decorative ? undefined : 0" :aria-label="decorative ? undefined : '机场三维模型，拖动或用方向键旋转，滚轮缩放'"
      @pointerdown="pointerDown" @pointermove="pointerMove" @pointerup="pointerFinish"
      @pointercancel="pointerFinish" @lostpointercapture="pointerFinish" @pointerleave="hovered = ''" @keydown="handleKey"
      @wheel.prevent="zoom($event.deltaY < 0 ? 1.12 : 1 / 1.12)" />
    <div v-if="!decorative" class="airport-bim-caption">
      <strong>机场三维示意</strong>
      <span>拖动旋转 · 滚轮缩放{{ pickable ? ' · 点击项目' : '' }}</span>
    </div>
    <div v-if="!decorative" class="airport-bim-controls" role="group" aria-label="模型视角">
      <button type="button" title="缩小" aria-label="缩小模型" :disabled="view.zoom <= airportZoomLimits.min"
        @click="zoom(1 / 1.25)"><Minus aria-hidden="true" /></button>
      <span class="airport-bim-scale" aria-label="模型缩放比例">{{ Math.round(view.zoom * 100) }}%</span>
      <button type="button" title="放大" aria-label="放大模型" :disabled="view.zoom >= airportZoomLimits.max"
        @click="zoom(1.25)"><Plus aria-hidden="true" /></button>
      <button type="button" title="俯视" aria-label="切换俯视" @click="update(airportTopView)"><Top aria-hidden="true" /></button>
      <button type="button" title="复位" aria-label="重置模型视角" @click="update(airportHomeView)"><RefreshRight aria-hidden="true" /></button>
    </div>
  </div>
</template>

<style scoped>
.airport-bim-scene, .airport-bim-canvas { position: absolute; inset: 0; width: 100%; height: 100%; }
.airport-bim-scene { pointer-events: none; }
.airport-bim-scene::after {
  position: absolute; inset: 0 0 auto; height: 126px; content: "";
  background: linear-gradient(#071626b8, #07162643 70%, transparent);
}
.airport-bim-canvas { display: block; pointer-events: auto; touch-action: none; cursor: grab; }
.is-decorative:not(.is-interactive) .airport-bim-canvas { pointer-events: none; }
.airport-bim-canvas.is-picking { cursor: pointer; }
.airport-bim-canvas.is-dragging { cursor: grabbing; }
.airport-bim-canvas:focus-visible { outline: 1px solid #83dbf3; outline-offset: -42px; }
.airport-bim-caption {
  position: absolute; z-index: 3; top: 123px; right: 520px; display: grid; justify-items: end; gap: 1px;
  color: #b1d1e3; text-shadow: 0 2px 8px #061726; font-size: 13px;
}
.airport-bim-caption strong { color: #e8f7ff; font-size: 18px; line-height: 1.3; }
.airport-bim-controls {
  position: absolute; z-index: 4; right: 520px; bottom: 83px; display: flex; gap: 4px; padding: 4px;
  border: 1px solid #71a7c2; border-radius: 5px;
  background: #12283bea; box-shadow: 0 5px 18px #030c16a1; pointer-events: auto;
}
.airport-bim-controls button {
  display: grid; place-items: center; width: 35px; height: 32px; padding: 0;
  border: 1px solid #52778e; border-radius: 3px; background: #24445e; color: #ecf8ff;
}
.airport-bim-controls button:hover { background: #355f7c; }
.airport-bim-controls button svg { width: 17px; height: 17px; }
.airport-bim-scale { align-self: center; min-width: 48px; text-align: center; font-size: 13px; font-variant-numeric: tabular-nums; }
.is-focused :is(.airport-bim-caption, .airport-bim-controls) { right: 82px; }
</style>
