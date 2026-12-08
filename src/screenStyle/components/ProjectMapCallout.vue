<script setup>
import { computed } from 'vue'

const props = defineProps({
  position: { type: Object, required: true },
  name: { type: String, required: true },
  subtitle: { type: String, default: '' },
  label: { type: String, required: true },
  theme: { type: String, default: 'device' },
  icon: { type: Object, default: null },
  compact: Boolean,
})
const emit = defineEmits(['activate'])

// 图层取自红花岭 IOC HTML 样板中的楼栋出租率卡片和设备点位卡片。
const assets = import.meta.glob('../assets/figma/map-point-*.svg', { eager: true, import: 'default', query: '?url' })
const colors = { project: '#22fff1', device: '#5cd9ff', offline: '#fef1b5' }
const artwork = computed(() => Object.fromEntries(['stem', 'icon', 'tile', 'panel', 'edge'].map(layer => {
  const theme = layer === 'icon' && props.theme === 'offline' ? 'device' : props.theme
  return [layer, assets[`../assets/figma/map-point-${theme}-${layer}.svg`]]
})))
</script>

<template>
  <button type="button" class="hd-map-callout" :class="{ 'is-compact': compact, 'is-flipped': position.flipped, 'is-below': position.below }" :data-tone="theme"
    :style="{ left: position.x + '%', top: position.y + '%', '--point-border': colors[theme] }"
    :title="label" :aria-label="label" @click="emit('activate', $event)">
    <span class="hd-map-callout-frame" aria-hidden="true">
      <img class="hd-map-callout-panel" :src="artwork.panel" alt="" draggable="false">
      <img class="hd-map-callout-edge" :src="artwork.edge" alt="" draggable="false">
      <span class="hd-map-callout-icon">
        <img class="hd-map-callout-icon-tile" :src="artwork.tile" alt="" draggable="false">
        <component :is="icon" v-if="icon" class="hd-map-callout-glyph" />
        <img v-else class="hd-map-callout-glyph" :src="artwork.icon" alt="" draggable="false">
      </span>
      <span class="hd-map-callout-copy">
        <strong>{{ name }}</strong><small v-if="subtitle">{{ subtitle }}</small>
      </span>
    </span>
    <img class="hd-map-callout-leader" :src="artwork.stem" alt="" draggable="false">
  </button>
</template>

<style scoped>
.hd-map-callout {
  --leader-height: 42px;
  --callout-x: -5px;
  --callout-y: calc(-100% + var(--leader-height) * .08);
  position: absolute; z-index: 1; display: grid; justify-items: start;
  min-width: 108px; width: max-content; max-width: 194px;
  transform: translate(var(--callout-x), var(--callout-y));
  padding: 0; border: 0; background: transparent; pointer-events: none;
  color: #f3fcff; text-align: left;
}
.hd-map-callout-frame {
  position: relative; isolation: isolate; display: grid; align-items: center; grid-template-columns: 28px minmax(0,1fr); gap: 6px;
  width: 100%; min-height: 42px; padding: 4px 8px 4px 4px; pointer-events: auto;
  border: 2px solid var(--point-border); border-radius: 3px; background: #0b1719d9;
  box-shadow: 0 2px 8px #030b1591;
}
.hd-map-callout[data-tone="offline"] .hd-map-callout-frame { background: #211d11e8; }
.hd-map-callout-panel, .hd-map-callout-edge {
  position: absolute; z-index: -1; width: 100%; pointer-events: none;
}
.hd-map-callout-panel { inset: 0; height: 100%; }
.hd-map-callout-edge { left: 0; bottom: 0; height: 2px; }
.hd-map-callout-icon { position: relative; display: grid; place-items: center; width: 28px; height: 28px; }
.hd-map-callout-icon-tile { position: absolute; width: 42px; height: 40px; max-width: none; }
.hd-map-callout-glyph { position: relative; width: 19px; height: 19px; }
.hd-map-callout-copy { display: grid; gap: 2px; min-width: 0; }
.hd-map-callout-copy strong, .hd-map-callout-copy small { text-overflow: ellipsis; white-space: nowrap; overflow: hidden; }
.hd-map-callout-copy strong { font-size: 15px; line-height: 1.15; }
.hd-map-callout-copy small { color: #e2f1f6; font-size: 11px; line-height: 1.2; }
.hd-map-callout-leader { display: block; width: 11px; height: var(--leader-height); pointer-events: auto; }
.hd-map-callout:is(:hover, :focus-visible, [aria-expanded="true"]) { z-index: 2; }
.hd-map-callout:is(:hover, [aria-expanded="true"]) .hd-map-callout-frame { filter: brightness(1.18); }
.hd-map-callout.is-compact { --leader-height: 23px; --callout-x: -4px; min-width: 0; width: 76px; }
.is-compact .hd-map-callout-frame {
  grid-template-columns: 14px minmax(0,1fr); gap: 3px; min-height: 24px; padding: 2px 3px;
  border-width: 1px; border-radius: 2px;
}
.is-compact .hd-map-callout-icon {
  width: 14px; height: 14px;
  border: 1px solid color-mix(in srgb, var(--point-border) 72%, #0a1a26);
  border-radius: 2px;
  background: color-mix(in srgb, var(--point-border) 26%, #0a1a26);
}
.is-compact .hd-map-callout-icon-tile { display: none; }
.is-compact .hd-map-callout-glyph { width: 11px; height: 11px; object-fit: contain; }
.is-compact .hd-map-callout-copy strong { font: 700 10px / 1.2 Arial, sans-serif; font-variant-numeric: tabular-nums; }
.is-compact .hd-map-callout-leader { width: 9px; }
.hd-map-callout.is-flipped { --callout-x: calc(-100% + 5px); }
.hd-map-callout.is-compact.is-flipped { --callout-x: calc(-100% + 4px); }
.is-flipped .hd-map-callout-leader { justify-self: end; }
.hd-map-callout.is-below { --callout-y: calc(var(--leader-height) * -.08); }
.is-below .hd-map-callout-leader { order: -1; transform: rotate(180deg); }
</style>
