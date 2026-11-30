<script setup>
import { canExecuteInspectionStep } from '../../utils/inspectionWorkflowIdentity'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { getVisibleMobileRectification, submitInspectionWorkflowStep } from '../../composables/useMobileRectification'
import { useMobileRouteBase, usePendingVoidDetailRedirect } from '../../composables/useMobileRouteBase'
import MobileRectifyDetailView from './MobileRectifyDetailView.vue'

import { currentWorkflowStep, workflowSteps, isAcceptanceStage } from '../../utils/inspectionRectificationWorkflow'

function today() {
 const date = new Date()
 return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}

const route = useRoute()
const router = useRouter()
const { rectifyBase } = useMobileRouteBase()
const rid = computed(() => route.params.id)

const record = computed(() => getVisibleMobileRectification(rid.value))
usePendingVoidDetailRedirect(record)
const missing = computed(() => !record.value)
const canHandle = computed(() => Boolean(expectedStage.value) && canExecuteInspectionStep(record.value, expectedStage.value))
const expectedStage = ref('')
watch(rid, () => {
  const stage = currentWorkflowStep(record.value)?.key
  expectedStage.value = ['contractorAcceptance', 'review', 'directorAcceptance'].includes(stage) ? stage : ''
}, { immediate: true })
const acceptanceStage = computed(() => isAcceptanceStage(expectedStage.value))
const actionStep = computed(() => workflowSteps(record.value).find(step => step.key === expectedStage.value))
const actionLabel = computed(() => actionStep.value?.label || '复核')
const actionInputLabel = computed(() => {
  if (acceptanceStage.value) return '办理'
  return expectedStage.value === 'review' ? '监理复核' : '复核'
})

const reviewComment = ref('')
const reviewDate = ref(today())
onMounted(() => document.querySelector('.page-viewport')?.scrollTo({ top: 0 }))

function handleReview(pass) {
  if (missing.value) {
    ElMessage.error('未找到整改单，无法复核')
    return
  }
  if (!canHandle.value) return
  if ((!pass || !acceptanceStage.value) && !reviewComment.value.trim()) {
    ElMessage.warning(`请输入${acceptanceStage.value ? actionInputLabel.value : actionLabel.value}意见`)
    return
  }
  if (!reviewDate.value) {
    if (acceptanceStage.value) {
      reviewDate.value = today()
    } else {
      ElMessage.warning(`请选择${actionLabel.value}日期`)
      return
    }
  }
  const ok = submitInspectionWorkflowStep(rid.value, expectedStage.value, pass, {
    date: reviewDate.value,
    comment: reviewComment.value.trim(),
  })
  if (!ok) {
    ElMessage.error('提交失败，当前节点可能已变更，请返回列表刷新后重试')
    return
  }
  ElMessage.success(pass ? `处理通过，已流转至${record.value.currentNode}` : `处理不通过，已退回${record.value.currentNode}`)
  const tab = route.query.tab
  router.push(tab ? `${rectifyBase.value}?tab=${tab}` : rectifyBase.value)
}

function goBack() {
  const tab = route.query.tab
  router.push(tab ? `${rectifyBase.value}?tab=${tab}` : rectifyBase.value)
}
</script>

<template>
  <div class="mp">
    <header class="mh">
      <button class="mb" @click="goBack">‹</button>
      <h1 class="mt">{{ actionLabel }}</h1>
    </header>

    <div v-if="missing" class="empty-tip">未找到该整改单，请返回列表重试。</div>

    <template v-else>
      <MobileRectifyDetailView :record="record" embedded />

      <div v-if="record.approvalRejected" class="approval-reject-tip">
        <strong>项目经理审批不通过</strong>
        <span>{{ record.approvalReason || '--' }}</span>
        <small>请复核人重新核验并提交审批</small>
      </div>

      <div v-if="canHandle" class="sc review">
        <div class="sct">{{ actionLabel }}意见</div>
        <div v-if="!acceptanceStage" class="fr"><span class="fl-label">{{ actionInputLabel }}日期 <i class="req">*</i></span><input type="date" v-model="reviewDate" class="fi-input" /></div>
        <div class="fr">
          <span class="fl-label">{{ actionInputLabel }}意见 <i v-if="!acceptanceStage" class="req">*</i></span>
          <textarea v-model="reviewComment" class="fta" :placeholder="acceptanceStage ? `${actionInputLabel}意见（通过选填，不通过必填）` : `请输入${actionLabel}意见`" rows="3"></textarea>
        </div>
        <div class="ra" :role="acceptanceStage ? 'group' : undefined" :aria-label="acceptanceStage ? '办理结果' : undefined">
          <span v-if="acceptanceStage" class="fl-label">办理结果 <i class="req">*</i></span>
          <button class="ab reject" :disabled="!canHandle" @click="handleReview(false)">❌ 不通过</button>
          <button class="ab pass" :disabled="!canHandle" @click="handleReview(true)">✅ 通过</button>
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
.empty-tip { margin:40px 16px; padding:24px; text-align:center; color:#999; background:#fff; border-radius:10px; }

.approval-reject-tip { margin:12px 16px 0; padding:12px 14px; border-radius:10px; background:#fff2f2; border:1px solid #ffc9c9; display:flex; flex-direction:column; gap:4px; color:#d93025; font-size:13px; }
.approval-reject-tip small { color:#999; }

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
</style>
