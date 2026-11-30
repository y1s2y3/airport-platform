<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getVisibleMobileRectification, submitInspectionWorkflowStep } from '../../composables/useMobileRectification'
import { useMobileRouteBase, usePendingVoidDetailRedirect } from '../../composables/useMobileRouteBase'
import MobileRectifyDetailView from './MobileRectifyDetailView.vue'

import { currentWorkflowStep } from '../../utils/inspectionRectificationWorkflow'
import { canExecuteInspectionStep } from '../../utils/inspectionWorkflowIdentity'

function today() {
 const date = new Date()
 return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

const route = useRoute()
const router = useRouter()
const { rectifyBase } = useMobileRouteBase()
const record = computed(() => getVisibleMobileRectification(route.params.id))
usePendingVoidDetailRedirect(record)
const missing = computed(() => !record.value)
const processDate = ref(today())
const processComment = ref('')
const step = computed(() => currentWorkflowStep(record.value))
const expectedStage = ref('')
watch(() => route.params.id, () => {
  expectedStage.value = step.value?.key || ''
}, { immediate: true })
const canHandle = computed(() => ['approval', 'departmentConfirmation'].includes(expectedStage.value)
  && step.value?.key === expectedStage.value && canExecuteInspectionStep(record.value, expectedStage.value))
const approvalLabel = computed(() => canHandle.value ? step.value.label : '整改单审批')
onMounted(() => document.querySelector('.page-viewport')?.scrollTo({ top: 0 }))

const formMeta = {
  dateLabel: '办理日期',
  commentLabel: '办理意见',
}

function handleApproval(pass) {
  if (missing.value) {
    ElMessage.error('未找到整改单，无法办理')
    return
  }
  if (!processDate.value) {
    ElMessage.warning(`请选择${formMeta.dateLabel}`)
    return
  }
  if (!processComment.value.trim()) {
    ElMessage.warning(`请输入${formMeta.commentLabel}`)
    return
  }
  if (!canHandle.value) return
  const ok = submitInspectionWorkflowStep(record.value.id, expectedStage.value, pass, {
    date: processDate.value,
    comment: processComment.value.trim(),
  })
  if (!ok) {
    ElMessage.error('提交失败，当前节点可能已变更，请返回列表刷新后重试')
    return
  }
  ElMessage.success(!pass ? '已退回整改人重新整改'
    : record.value.status === '已关闭' ? '确认通过，整改流程已关闭' : '确认通过，已转项目部长确认')
  if (route.query.from === 'message') router.push('/mobile/messages')
  else goBack()
}

function goBack() {
  const tab = route.query.tab
  router.push(tab ? `${rectifyBase.value}?tab=${tab}` : rectifyBase.value)
}
</script>

<template>
  <div class="mp">
    <header class="mh">
      <button class="mb" aria-label="返回" @click="goBack">‹</button>
      <h1 class="mt">{{ approvalLabel }}</h1>
      <span v-if="!missing" class="header-status">{{ record.status }}</span>
    </header>

    <div v-if="missing" class="empty-tip">未找到该整改单，请返回列表重试。</div>

    <template v-else>
      <MobileRectifyDetailView :record="record" embedded />

      <div v-if="canHandle" class="sc">
        <div class="sct">{{ approvalLabel }}意见</div>
        <div class="fr">
          <span class="fl-label">{{ formMeta.dateLabel }} <i class="req">*</i></span>
          <input v-model="processDate" type="date" class="fi-input" />
        </div>
        <div class="fr">
          <span class="fl-label">{{ formMeta.commentLabel }} <i class="req">*</i></span>
          <textarea v-model="processComment" class="fta" rows="3" placeholder="请输入办理意见" />
        </div>
        <div class="ra" role="group" aria-label="办理结果">
          <span class="fl-label">办理结果 <i class="req">*</i></span>
          <button class="ab reject" :disabled="!canHandle" @click="handleApproval(false)">❌ 不通过</button>
          <button class="ab pass" :disabled="!canHandle" @click="handleApproval(true)">✅ 通过</button>
        </div>
      </div>

    </template>
  </div>
</template>

<style scoped>
.mp { width:100%; max-width:402px; margin:0 auto; min-height:100vh; background:#f5f5f5; padding-bottom:env(safe-area-inset-bottom,0); }
.mh { display:flex; align-items:center; padding:12px 16px; background:#8f0045; color:#fff; position:sticky; top:0; z-index:10; }
.mb { background:none; border:none; color:#fff; font-size:28px; padding:0 4px 0 0; line-height:1; cursor:pointer; }
.mt { flex:1; font-size:18px; font-weight:600; margin:0; }
.header-status { color:#ffd875; font-size:12px; font-weight:600; }
.empty-tip { margin:40px 16px; padding:24px; text-align:center; color:#999; background:#fff; border-radius:10px; }

.sc { background:#fff; border-radius:10px; padding:14px 16px; margin:12px 16px; box-shadow:0 1px 3px rgba(0,0,0,0.04); }
.sct { font-size:13px; font-weight:600; color:#1f2329; margin-bottom:10px; padding-left:8px; border-left:3px solid #8f0045; }

.fr { display:flex; gap:8px; margin-bottom:10px; align-items:flex-start; }
.fl-label { font-size:13px; color:#666; flex-shrink:0; width:72px; padding-top:4px; }
.req { color:#e53935; font-style:normal; margin-left:2px; }
.fi-input { flex:1; min-width:0; box-sizing:border-box; padding:8px 10px; border:1px solid #ddd; border-radius:8px; font-size:13px; background:#fff; }
.fta { flex:1; min-width:0; width:100%; padding:10px 12px; border:1px solid #ddd; border-radius:8px; font-size:13px; font-family:inherit; resize:none; background:#fff; box-sizing:border-box; }
.ra { display:flex; gap:10px; margin-top:10px; }
.ab { flex:1; padding:14px; border-radius:10px; font-size:15px; font-weight:600; cursor:pointer; text-align:center; border:1.5px solid; }
.ab.pass { background:#e8f5e9; color:#34a853; border-color:#34a853; }
.ab.reject { background:#ffebee; color:#e53935; border-color:#e53935; }
.ab:disabled { opacity:.55; cursor:not-allowed; }

</style>
