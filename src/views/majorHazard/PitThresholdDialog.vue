<script setup>
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { blankPitTemplate, getPitIndicator, listPitTemplates, pitIndicators, pitLevels, savePitTemplate } from '../../mock/deepFoundationPit'

const props = defineProps({ projectId: { type: String, required: true } })
const visible = defineModel({ type: Boolean, default: false })
const emit = defineEmits(['saved'])
const templates = ref([])
const form = ref(null)
const unit = computed(() => getPitIndicator(form.value?.code)?.unit || '')

function load() {
  templates.value = listPitTemplates(props.projectId)
  form.value = null
}

watch([visible, () => props.projectId], ([open]) => { if (open) load() }, { immediate: true })

function edit(row) {
  form.value = row ? { ...row } : blankPitTemplate()
}

function save() {
  try {
    savePitTemplate(props.projectId, form.value)
    load()
    emit('saved')
    ElMessage.success('阈值模板已保存')
  } catch (error) {
    ElMessage.warning(error.message)
  }
}
</script>

<template>
  <el-dialog v-model="visible" title="深基坑阈值模板" width="min(770px, 95vw)" :close-on-click-modal="false">
    <template v-if="form">
      <el-form label-width="132px">
        <el-form-item label="模板名称" required><el-input v-model="form.name" aria-label="模板名称" maxlength="60" /></el-form-item>
        <el-form-item label="监测项" required>
          <el-select v-model="form.code" aria-label="模板监测项" :disabled="Boolean(form.id)">
            <el-option v-for="item in pitIndicators" :key="item.code" :value="item.code" :label="item.label" />
          </el-select>
        </el-form-item>
        <el-form-item label="比较方向">
          <el-select v-model="form.comparison" aria-label="比较方向">
            <el-option label="绝对值超上限" value="absolute" />
            <el-option label="原值超上限" value="upper" />
            <el-option label="原值低于下限" value="lower" />
          </el-select>
          <el-checkbox v-model="form.inclusive" class="inline-checkbox">等于阈值时触发</el-checkbox>
        </el-form-item>
        <el-form-item label="累计变化量">
          <div class="limits">
            <el-input-number v-model="form.cumulativeWarning" :controls="false" placeholder="预警值" aria-label="累计预警值" />
            <el-input-number v-model="form.cumulativeControl" :controls="false" placeholder="控制值" aria-label="累计控制值" />
            <span>{{ unit }}</span>
          </div>
        </el-form-item>
        <el-form-item label="变化速率">
          <div class="limits">
            <el-input-number v-model="form.rateWarning" :controls="false" placeholder="预警值" aria-label="速率预警值" />
            <el-input-number v-model="form.rateControl" :controls="false" placeholder="控制值" aria-label="速率控制值" />
            <span>{{ unit ? unit + '/d' : '' }}</span>
          </div>
        </el-form-item>
        <el-form-item label="触发条件">
          <el-select v-model="form.combine" aria-label="触发条件">
            <el-option label="已配置指标任一触发" value="any" />
            <el-option label="已配置指标同时触发" value="all" />
          </el-select>
        </el-form-item>
        <el-form-item label="缺少成果速率时">
          <el-select v-model="form.rateBasis" aria-label="缺少成果速率时">
            <el-option label="保留为空" value="source" />
            <el-option label="按实际间隔天数计算" value="elapsed" />
            <el-option label="按实际间隔计算，不满一天按一天" value="minDay" />
          </el-select>
        </el-form-item>
        <el-form-item label="超预警推送等级" required>
          <el-select v-model="form.warningLevel" aria-label="超预警推送等级">
            <el-option v-for="level in pitLevels" :key="level" :label="level" :value="level" />
          </el-select>
        </el-form-item>
        <el-form-item label="超控制推送等级" required>
          <el-select v-model="form.controlLevel" aria-label="超控制推送等级">
            <el-option v-for="level in pitLevels" :key="level" :label="level" :value="level" />
          </el-select>
        </el-form-item>
      </el-form>
    </template>
    <template v-else>
      <el-button type="primary" class="ap-btn-primary" @click="edit()">新增模板</el-button>
      <el-table :data="templates" empty-text="暂无阈值模板" border size="small" class="templates">
        <el-table-column prop="name" label="模板名称" min-width="160" />
        <el-table-column label="监测项" min-width="145">
          <template #default="{ row }">{{ getPitIndicator(row.code)?.label }}</template>
        </el-table-column>
        <el-table-column prop="version" label="版本" width="70" align="center" />
        <el-table-column label="操作" width="75" align="center">
          <template #default="{ row }"><el-button link type="primary" @click="edit(row)">编辑</el-button></template>
        </el-table-column>
      </el-table>
    </template>
    <template #footer>
      <template v-if="form">
        <el-button @click="form = null">返回模板列表</el-button>
        <el-button type="primary" class="ap-btn-primary" @click="save">保存模板</el-button>
      </template>
      <el-button v-else @click="visible = false">关闭</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.templates { margin-top: 12px; }
.limits { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.inline-checkbox { margin-left: 10px; }
.el-select { max-width: 100%; width: 285px; }
</style>
