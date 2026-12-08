<script setup>
defineProps({
  title: { type: String, required: true },
  showDetails: { type: Boolean, default: true },
})
defineEmits(['details'])
</script>

<template>
  <section class="hd-panel" :aria-label="title">
    <header class="hd-panel-head">
      <slot name="heading"><h2>{{ title }}</h2></slot>
      <div class="hd-panel-actions">
        <span v-if="$slots.meta" class="hd-panel-meta"><slot name="meta" /></span>
        <button v-if="showDetails" type="button" class="hd-view" :aria-label="'查看' + title" @click="$emit('details')">查看</button>
      </div>
    </header>
    <div class="hd-panel-body"><slot /></div>
  </section>
</template>
