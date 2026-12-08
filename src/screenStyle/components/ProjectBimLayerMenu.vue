<script setup>
defineProps({
  layers: { type: Array, required: true },
  activeLayer: { type: String, default: '' },
})
const emit = defineEmits(['select', 'back'])
</script>

<template>
  <div class="hd-project-map-modes" role="group" aria-label="地图标签">
    <ul class="bim-layer-list">
      <li v-for="layer in layers" :key="layer.id">
        <button type="button" class="hd-project-map-mode" :aria-pressed="layer.id === activeLayer"
          @click="emit('select', layer.id)">{{ layer.label }}</button>
      </li>
    </ul>
    <button v-if="activeLayer" type="button" class="hd-project-map-back" @click="emit('back')">← 返回</button>
  </div>
</template>

<style scoped>
.bim-layer-list { display: grid; gap: 20px; margin: 0; padding: 0; list-style: none; }
/* 红花岭 IOC HTML 样板 BimMenu 的普通、悬停和选中按钮素材。 */
.hd-project-map-mode {
  display: grid; place-items: center; width: 123px; height: 42px; padding: 0;
  pointer-events: auto; border: 0;
  background: url("../assets/figma/bim-menu-normal.png") 0 0 / 100% 100% no-repeat;
  color: #fff; font-size: 18px; font-weight: 700; line-height: normal;
  text-align: center; text-shadow: 0 2.384px 1.192px #00254a;
}
.hd-project-map-mode:is(:hover, [aria-pressed="true"]) {
  background-image: url("../assets/figma/bim-menu-active.png");
}
</style>
