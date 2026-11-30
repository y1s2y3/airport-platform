<script setup>
import { computed, reactive, toRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { DISPATCH_HAZARD_TODO_BIZ, resolveDispatchHazardProcessRecord } from '../../../mock/personalCenter.js'
import DispatchHazardDetailContent from '../../../components/hazard/DispatchHazardDetailContent.vue'
import { resolveDispatchHazardPhotoName, resolveDispatchHazardPhotoSrc } from '../../../utils/dispatchHazardStorage.js'
import DispatchImageAttachments from '../../../coc/components/DispatchImageAttachments.vue'
import { usePersonalTodoSubmit } from '../composables/usePersonalTodoSubmit.js'
import '../styles/todoHandleBlocks.css'

const props = defineProps({
  todo: { type: Object, required: true },
  todoId: { type: String, default: '' },
  isReadonly: { type: Boolean, default: false },
})

const emit = defineEmits(['back'])

const todoRef = toRef(props, 'todo')
const todoIdRef = computed(() => props.todoId)
const { submitDispatchHazardRectifyTodo, submitDispatchHazardAcceptTodo } = usePersonalTodoSubmit({
  todo: todoRef,
  todoId: todoIdRef,
  goBack: () => emit('back'),
})

const mergedHazard = computed(() => resolveDispatchHazardProcessRecord(props.todo))
const dispatchStageLabel = computed(() => ({
  施工单位项目经理验收: '施工单位项目经理验收',
  监理工程师复核: '复查',
  监理总监验收: '监理总监验收',
  指挥部项目经理确认: '项目经理审批',
  项目部长确认: '项目部长确认',
})[mergedHazard.value?.currentNode] || '办理')
const dispatchFieldPrefix = computed(() => mergedHazard.value?.currentNode === '监理工程师复核' ? dispatchStageLabel.value : '办理')
const dispatchDecisionLabel = computed(() => dispatchFieldPrefix.value + '结果')
const dispatchOpinionLabel = computed(() => dispatchFieldPrefix.value + '意见')

const route = useRoute()
const labelPosition = computed(() => route.path.startsWith('/app/') ? 'top' : 'right')
const todayText = () => new Date().toLocaleDateString('sv-SE')
const dispatchHazardForm = reactive({
  processDate: todayText(),
  remark: '',
  photos: [],
  decision: 'pass',
})

function resetForm() {
  const hazard = mergedHazard.value
  const previousRectification = !props.isReadonly && hazard?.currentNode === '施工单位整改'
  Object.assign(dispatchHazardForm, {
    processDate: todayText(),
    remark: previousRectification ? hazard.rectifyRemark || '' : '',
    photos: previousRectification ? (hazard.rectifyPhotos || []).map((photo, index) => ({
      name: resolveDispatchHazardPhotoName(photo, index),
      url: resolveDispatchHazardPhotoSrc(photo, index),
    })) : [],
    decision: 'pass',
  })
}

watch(() => props.todo, resetForm, { immediate: true })
</script>

<template>
  <section class="block block--panel">
    <div class="block-head">
      <div class="block-title">调度隐患详情</div>
      <el-tag size="small" type="warning" effect="light">
        {{ mergedHazard?.rectifyStatus || '待整改' }}
      </el-tag>
    </div>
    <DispatchHazardDetailContent :record="mergedHazard" embedded-in-process />
  </section>

  <section v-if="!isReadonly && mergedHazard" class="block block--panel block--action">
    <div class="block-head">
      <div class="block-title">{{ todo.bizType === DISPATCH_HAZARD_TODO_BIZ.RECTIFY ? '施工单位整改' : dispatchStageLabel }}</div>
    </div>

    <template v-if="todo.bizType === DISPATCH_HAZARD_TODO_BIZ.RECTIFY">
      <el-form :label-position="labelPosition" label-width="150px" class="op-form">
        <el-form-item label="整改日期" required>
          <el-date-picker v-model="dispatchHazardForm.processDate" type="date" value-format="YYYY-MM-DD" placeholder="选择日期" style="width: 100%" aria-label="整改日期" />
        </el-form-item>
        <el-form-item label="整改说明" required>
          <el-input
            v-model="dispatchHazardForm.remark"
            type="textarea"
            :rows="4"
            placeholder="请描述整改措施及完成情况"
            aria-label="请描述整改措施及完成情况"
          />
        </el-form-item>
        <el-form-item label="整改照片" required>
          <DispatchImageAttachments v-model="dispatchHazardForm.photos" name-prefix="整改照片" :min="1" :max="9" />
        </el-form-item>
      </el-form>
      <div class="op-actions">
        <el-button @click="emit('back')">取消</el-button>
        <el-button type="primary" @click="submitDispatchHazardRectifyTodo(mergedHazard, dispatchHazardForm)">
          提交整改
        </el-button>
      </div>
    </template>

    <template v-else-if="todo.bizType === DISPATCH_HAZARD_TODO_BIZ.ACCEPT">
      <el-form :label-position="labelPosition" label-width="150px" class="op-form">
        <el-form-item label="办理日期" required>
          <el-date-picker v-model="dispatchHazardForm.processDate" type="date" value-format="YYYY-MM-DD" placeholder="选择日期" style="width: 100%" aria-label="办理日期" />
        </el-form-item>
        <el-form-item :label="dispatchDecisionLabel" required>
          <el-radio-group v-model="dispatchHazardForm.decision">
            <el-radio value="pass">通过</el-radio>
            <el-radio value="reject">不通过</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item :label="dispatchOpinionLabel" required>
          <el-input
            v-model="dispatchHazardForm.remark"
            type="textarea"
            :rows="3"
            :placeholder="`请填写${dispatchOpinionLabel}`"
            :aria-label="dispatchOpinionLabel"
          />
        </el-form-item>
      </el-form>
      <div class="op-actions">
        <el-button @click="emit('back')">取消</el-button>
        <el-button
          :type="dispatchHazardForm.decision === 'pass' ? 'success' : 'danger'"
          @click="submitDispatchHazardAcceptTodo(mergedHazard, dispatchHazardForm)"
        >
          {{ dispatchHazardForm.decision === 'pass' ? '提交' : '退回整改' }}
        </el-button>
      </div>
    </template>
  </section>
</template>
