<script setup>
import { computed, nextTick, ref } from 'vue'
import { Close, Document } from '@element-plus/icons-vue'
import { ElMessage } from 'element-plus'
import {
  detectAttachmentKind,
  resolveAttachmentPreviewUrl,
  triggerAttachmentDownload,
} from '../../utils/fileAttachmentPreview.js'

const props = defineProps({
  files: { type: Array, default: () => [] },
  emptyText: { type: String, default: '未上传' },
})

const preview = ref(null)
const closeButton = ref(null)
const previewIsImage = computed(() => preview.value?.kind === 'image')

function openPreview(file) {
  const src = resolveAttachmentPreviewUrl(file?.name, file?.url)
  if (!src) {
    ElMessage.warning('当前附件暂无预览内容')
    return
  }
  preview.value = { name: file?.name || '附件', kind: detectAttachmentKind(file?.name, src), src }
  nextTick(() => closeButton.value?.focus())
}

function closePreview() {
  preview.value = null
}

function download(file) {
  if (!triggerAttachmentDownload(file?.name, file?.url)) {
    ElMessage.warning('当前附件暂无内容，请重新上传后可下载')
    return
  }
  ElMessage.success('已开始下载附件')
}
</script>

<template>
  <div v-if="files.length" class="hd-sub-attach-list">
    <div v-for="(file, index) in files" :key="`${file.name}-${index}`" class="hd-sub-attach">
      <Document class="hd-sub-attach-icon" aria-hidden="true" />
      <span class="hd-sub-attach-name" :title="file.name">{{ file.name || '附件' }}</span>
      <button class="hd-text-button" type="button" :aria-label="'预览 ' + (file.name || '附件')"
        @click="openPreview(file)">预览</button>
      <button class="hd-text-button" type="button" :aria-label="'下载 ' + (file.name || '附件')"
        @click="download(file)">下载</button>
    </div>
  </div>
  <span v-else class="hd-sub-empty-text">{{ emptyText }}</span>

  <div v-if="preview" class="hd-sub-preview" role="dialog" aria-modal="true"
    :aria-label="'附件预览 · ' + preview.name" @click.self="closePreview">
    <div class="hd-sub-preview-panel">
      <header>
        <strong :title="preview.name">{{ preview.name }}</strong>
        <button ref="closeButton" class="hd-icon-button" type="button" aria-label="关闭附件预览"
          @click="closePreview"><Close /></button>
      </header>
      <img v-if="previewIsImage" :src="preview.src" :alt="preview.name">
      <iframe v-else :src="preview.src" :title="preview.name" />
    </div>
  </div>
</template>
