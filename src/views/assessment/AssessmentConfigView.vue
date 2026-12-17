<script setup>
import { isHazardSamplingIndicatorVisible } from '../../config/hazardSamplingVisibility.js'
/**
 * 考核配置。等级配置、考核项目仅指挥部可用（指标配置已并入「指标配置」页）。
 */
import { computed, defineComponent, h, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute } from 'vue-router'
import { ElMessage, ElMessageBox, ElSwitch, ElTableColumn } from 'element-plus'
import { CirclePlus, Delete } from '@element-plus/icons-vue'
import { useCurrentProject } from '../../composables/useCurrentProject'
import { projectStatusOptions } from '../../mock/projectBasicInfo'
import {
  ASSESSMENT_TYPES,
  INDICATOR_CATEGORIES,
  getAssessmentGrades,
  getAssessmentIndicators,
  getExcludeHistorical,
  listAssessmentProjects,
  saveAssessmentGrades,
  saveAssessmentProjects,
  saveProjectAssessmentType,
} from '../../mock/assessmentScore'

const { isHqSelected, selectedProjectId } = useCurrentProject()
const route = useRoute()
const canSave = computed(() => true)
/** 项目级：该项目在考核项目矩阵中是否有任一已启用指标为开 */
const projectIncluded = computed(() => isHqSelected.value || isProjectIncluded(selectedProjectId.value))
const section = computed(() => (route.path.includes('/grades') ? 'grades' : 'projects'))
const pageTitle = computed(() => ({ projects: '考核项目', grades: '等级配置' }[section.value]))

const projects = ref(listAssessmentProjects())
const assessmentTypes = ASSESSMENT_TYPES
/** 调整项目考核类型：即时保存（不产生未保存状态），历史期得分不重算 */
function changeProjectType(row, value) {
  const prevDirty = dirty.value
  const result = saveProjectAssessmentType(row.project_id, value)
  if (!result.ok) {
    ElMessage.error(result.msg)
    const origin = listAssessmentProjects().find((item) => item.project_id === row.project_id)
    row.assessment_type = origin?.assessment_type
    dirty.value = prevDirty
    return
  }
  row.assessment_type_name = assessmentTypes.find((item) => item.id === value)?.name || ''
  dirty.value = prevDirty
  ElMessage.success(result.msg)
}
const indicators = ref(getAssessmentIndicators())

/** 指标单位展示：内置「百分比」显示为 %，其余单位按录入文本原样展示（与指标配置页同一口径） */
function formatUnitText(value) {
  const unit = String(value || '').trim()
  if (!unit) return ''
  if (unit === '百分比') return '%'
  return unit
}

/** 指标按分类分组（顺序与指标配置页一致），用于考核项目矩阵的两行表头：分类 + 具体指标 */
const visibleIndicators = computed(() => indicators.value.filter((item) => isHazardSamplingIndicatorVisible(item.id)))
const indicatorGroups = computed(() =>
  INDICATOR_CATEGORIES.map((category) => ({
    ...category,
    indicators: visibleIndicators.value.filter((item) => item.category === category.id),
  })).filter((group) => group.indicators.length),
)

/**
 * 考核项目矩阵的「分类 → 指标」两级表头。
 * 说明：Element Plus 的 el-table-column 子列若用模板 v-for 渲染（Fragment + 动态插槽）会被内部过滤，
 * 因此这里用渲染函数直接生成两级列：父列＝分类（跨列合并），子列＝具体指标（含单位）。
 */
const MatrixGroupColumns = defineComponent({
  name: 'MatrixGroupColumns',
  props: {
    group: { type: Object, required: true },
    canSave: { type: Boolean, default: true },
    historicalLocked: { type: Function, required: true },
  },
  setup(props) {
    return () =>
      h(
        ElTableColumn,
        { label: props.group.name, align: 'center', 'label-class-name': 'matrix-group-head' },
        {
          default: () =>
            props.group.indicators.map((indicator) =>
              h(
                ElTableColumn,
                { key: indicator.id, width: 120, align: 'center' },
                {
                  header: () =>
                    h('span', { class: 'matrix-head' }, [
                      indicator.name,
                      formatUnitText(indicator.value_unit)
                        ? h('span', { class: 'matrix-unit' }, `（${formatUnitText(indicator.value_unit)}）`)
                        : null,
                    ]),
                  default: ({ row }) =>
                    h(ElSwitch, {
                      modelValue: !!row.switches?.[indicator.id],
                      'onUpdate:modelValue': (value) => {
                        row.switches[indicator.id] = value
                      },
                      disabled: !props.canSave || props.historicalLocked(row),
                    }),
                },
              ),
            ),
        },
      )
  },
})
const GRADE_PALETTE = ['#67c23a', '#409eff', '#e6a23c', '#f56c6c', '#91003d', '#909399']
const GRADE_COLOR_FALLBACK = ['#f56c6c', '#e6a23c', '#409eff', '#67c23a']

function gradeRowsFromState(list) {
  return [...list]
    .sort((left, right) => Number(left.min) - Number(right.min) || Number(left.max) - Number(right.max))
    .map((item, index) => ({
      id: item.id,
      name: item.name,
      min: item.min,
      max: item.max,
      color: item.color || GRADE_COLOR_FALLBACK[index] || '#909399',
      min_cmp: index === 0 || item.min_inclusive ? 'gte' : 'gt',
      max_cmp: 'lte',
    }))
}

const grades = ref(gradeRowsFromState(getAssessmentGrades()))

const projectKeyword = ref('')
const projectStatus = ref('')
const excludeHistorical = ref(getExcludeHistorical())
const filteredProjects = computed(() => {
  const text = projectKeyword.value.trim()
  const base = excludeHistorical.value ? projects.value : projects.value.filter((row) => row.project_status !== '历史')
  return base.filter((row) => {
    const nameOk = !text || String(row.project_name || '').includes(text)
    const statusOk = !projectStatus.value || row.project_status === projectStatus.value
    return nameOk && statusOk
  })
})

function setRowIndicators(row, value) {
  visibleIndicators.value.forEach((item) => {
    row.switches[item.id] = value
  })
}

function historicalLocked(row) {
  return excludeHistorical.value && row.project_status === '历史'
}

/** 「是否参与评分」独立开关：仅控制该项目是否参与评分，不与各行指标开关联动 */
function setRowParticipate(row, value) {
  row.participate = value
}

watch(excludeHistorical, (value) => {
  if (!value) return
  projects.value.forEach((row) => {
    if (row.project_status === '历史') {
      setRowIndicators(row, false)
      row.participate = false
    }
  })
})

watch(() => route.path, () => {
  indicators.value = getAssessmentIndicators()
  projects.value = listAssessmentProjects()
  dirty.value = false
})

/** 未保存改动跟踪（考核项目矩阵与等级配置共用） */
const dirty = ref(false)
watch(projects, () => { dirty.value = true }, { deep: true })
watch(excludeHistorical, () => { dirty.value = true })
watch(grades, () => { dirty.value = true }, { deep: true })

/** 离开页面：有未保存改动先确认，避免静默丢弃 */
onBeforeRouteLeave(async () => {
  if (!dirty.value) return true
  try {
    await ElMessageBox.confirm('当前有未保存的修改，离开后将丢弃，是否继续？', '未保存修改', {
      type: 'warning',
      confirmButtonText: '放弃修改并离开',
      cancelButtonText: '取消',
    })
    return true
  } catch {
    return false
  }
})

/** 刷新 / 关闭浏览器时提示（提示文案由浏览器控制） */
function handleBeforeUnload(event) {
  if (!dirty.value) return
  event.preventDefault()
  event.returnValue = ''
}
onMounted(() => window.addEventListener('beforeunload', handleBeforeUnload))
onBeforeUnmount(() => window.removeEventListener('beforeunload', handleBeforeUnload))

function saveProjects() {
  const result = saveAssessmentProjects(projects.value, { excludeHistorical: excludeHistorical.value })
  if (!result.ok) {
    ElMessage.warning(result.msg)
    return
  }
  projects.value = listAssessmentProjects()
  excludeHistorical.value = getExcludeHistorical()
  dirty.value = false
  ElMessage.success('考核项目已保存：自次月统计起生效，已结束月份名次不变')
}

function saveGrades() {
  const result = saveAssessmentGrades(grades.value)
  if (!result.ok) {
    ElMessage.warning(result.msg)
    return
  }
  grades.value = gradeRowsFromState(getAssessmentGrades())
  dirty.value = false
  ElMessage.success('等级已保存；自次月统计起生效，已结束月份名次不变')
}

function resetGrades() {
  grades.value = gradeRowsFromState(getAssessmentGrades())
  dirty.value = false
}

/** 在当前分档下方新增一档（min 预填当前档 max，首尾相接；最高档 100 不显示新增） */
function addGradeAfter(index) {
  const prev = grades.value[index]
  const min = Number(prev?.max ?? 0)
  grades.value.splice(index + 1, 0, { id: `g-new-${Date.now()}`, name: '新档位', min, max: min, color: '#909399', min_cmp: 'gt', max_cmp: 'lte' })
}

/** 删除档位：0 档与 100 档固定不可删（按钮不渲染），其余可删 */
function removeGrade(index) {
  const row = grades.value[index]
  if (!row || Number(row.min) === 0 || Number(row.max) === 100) {
    ElMessage.warning('最低档（0）与最高档（100）固定，不支持删除')
    return
  }
  grades.value.splice(index, 1)
}

</script>

<template>
  <div class="qm-page page-card">
    <div class="page-header">
      <div class="page-breadcrumb">考核评分 / {{ pageTitle }}</div>
      <div class="page-heading">
        <h1 class="page-title">{{ pageTitle }}</h1>
      </div>
    </div>

    <el-empty v-if="!isHqSelected" description="考核配置仅指挥部可用" />

    <template v-else>
      <template v-if="section === 'projects'">
        <div class="filter-bar">
          <el-input v-model="projectKeyword" clearable placeholder="项目名称" style="width: 240px" aria-label="项目名称" />
          <el-select v-model="projectStatus" clearable placeholder="项目状态" style="width: 160px" aria-label="项目状态">
            <el-option v-for="item in projectStatusOptions" :key="item.value" :label="item.label" :value="item.label" />
          </el-select>
          <el-switch v-model="excludeHistorical" :disabled="!canSave" aria-label="历史项目不参与评分" />
          <span class="role-label">历史项目不参与评分</span>
        </div>
        <el-table class="matrix-table" :data="filteredProjects" stripe border empty-text="暂无项目">
          <el-table-column label="项目名称" min-width="180" prop="project_name" fixed="left" show-overflow-tooltip />
          <el-table-column label="项目状态" width="100" align="center" fixed="left">
            <template #default="{ row }">{{ row.project_status || '--' }}</template>
          </el-table-column>
          <el-table-column label="考核类型" width="130" align="center" fixed="left">
            <template #default="{ row }">
              <el-select
                v-model="row.assessment_type"
                size="small"
                :disabled="!canSave || historicalLocked(row)"
                aria-label="考核类型"
                @change="(value) => changeProjectType(row, value)"
              >
                <el-option v-for="type in assessmentTypes" :key="type.id" :label="type.name" :value="type.id" />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="是否参与评分" width="120" align="center" fixed="left">
            <template #default="{ row }">
              <el-switch
                :model-value="!!row.participate"
                :disabled="!canSave || historicalLocked(row)"
                aria-label="是否参与评分"
                @change="(value) => setRowParticipate(row, value)"
              />
            </template>
          </el-table-column>
          <MatrixGroupColumns
            v-for="group in indicatorGroups"
            :key="group.id"
            :group="group"
            :can-save="canSave"
            :historical-locked="historicalLocked"
          />
        </el-table>
        <div class="save-bar">
          <el-button type="primary" :disabled="!canSave" @click="saveProjects">保存</el-button>
        </div>
      </template>

      <template v-else>
        <div class="grade-tip">
          等级默认 4 档（优 / 良 / 中 / 差），支持新增或删除档位，至少保留一档（[0，100]）；名称、颜色与区间边界可改，多档时最低档下限 0 与最高档上限 100 固定不可改；区间须从低到高首尾相接、不重不漏地覆盖 0～100 分，开闭规则固定为前开后闭（下限不含、上限含，0 与 100 恒含）。
        </div>
        <div class="grade-board">
          <div class="grade-head">
            <span class="grade-col-name">等级</span>
            <span class="grade-col-color">颜色</span>
            <span>分数区间</span>
            <span class="grade-col-op">操作</span>
          </div>
          <div v-for="(row, index) in grades" :key="row.id" class="grade-line">
            <div class="grade-name">
              <el-input
                v-model="row.name"
                maxlength="8"
                :disabled="!canSave"
                :class="{ 'grade-input-error': !String(row.name || '').trim() }"
              />
              <span v-if="!String(row.name || '').trim()" class="band-error">请输入</span>
            </div>
            <div class="grade-color">
              <el-color-picker v-model="row.color" :disabled="!canSave" :predefine="GRADE_PALETTE" aria-label="等级颜色" />
            </div>
            <div class="band-line">
              <el-input-number v-model="row.min" :min="0" :max="100" :controls="false" :disabled="!canSave || row.min === 0" />
              <span class="band-cmp-tag" :class="{ 'is-incl': row.min_cmp === 'gte' }">{{ row.min_cmp === 'gte' ? '≤' : '<' }}</span>
              <span class="band-name">分数</span>
              <span class="band-cmp-tag is-incl">≤</span>
              <el-input-number v-model="row.max" :min="0" :max="100" controls-position="right" :disabled="!canSave || row.max === 100" />
            </div>
            <div class="grade-ops">
              <el-tooltip v-if="row.max !== 100" content="在当前分档下方新增一档" placement="top">
                <el-button class="grade-op grade-op-add" link type="primary" :icon="CirclePlus" :disabled="!canSave" :aria-label="`在 ${row.name} 下方新增`" @click="addGradeAfter(index)" />
              </el-tooltip>
              <el-tooltip v-if="row.min !== 0 && row.max !== 100" content="删除该分档" placement="top">
                <el-button class="grade-op" link type="danger" :icon="Delete" :disabled="!canSave" :aria-label="`删除 ${row.name}`" @click="removeGrade(index)" />
              </el-tooltip>
            </div>
          </div>
          <div class="grade-footer">
            <el-button type="primary" :disabled="!canSave" @click="saveGrades">保存</el-button>
            <el-button :disabled="!canSave" @click="resetGrades">取消</el-button>
          </div>
        </div>
      </template>
    </template>


  </div>
</template>

<style scoped>
.page-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; }
.page-title { margin: 4px 0; font-size: 20px; }
.filter-bar { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; margin-bottom: 16px; }
.role-label { font-size: 13px; color: var(--ap-text-muted, #909399); }
.save-bar { margin-top: 16px; }
.unit { margin-left: 6px; }
.rule-text { display: inline-block; line-height: 1.6; color: var(--ap-text, #303133); }
.score-rule { white-space: normal; }
.score-rule-line { display: block; }
.score-rule-deduct { color: #f56c6c; }
.formula-editor { display: flex; gap: 16px; align-items: flex-start; }
.formula-editor-main { flex: 1; min-width: 0; }
.formula-editor.is-locked .formula-editor-main { width: 100%; }
.formula-editor-side { width: 320px; flex: none; max-height: 520px; overflow: auto; padding: 8px 12px; border: 1px solid var(--el-border-color, #dcdfe6); border-radius: 4px; }
.field-side-title { margin-bottom: 4px; font-size: 13px; font-weight: 600; }
.field-side-note { margin: 0 0 12px; font-size: 12px; line-height: 1.5; color: var(--ap-text-muted, #909399); }
.field-group { margin-bottom: 12px; }
.field-group-title { margin-bottom: 6px; font-size: 13px; font-weight: 600; }
.field-chip { display: inline-flex; align-items: center; max-width: 100%; margin: 0 0 8px; padding: 4px 8px; border: 1px solid var(--el-border-color, #dcdfe6); border-radius: 4px; background: #fff; color: var(--ap-text, #303133); cursor: pointer; text-align: left; line-height: 1.4; white-space: normal; }
.field-chip:hover { border-color: #91003d; color: #91003d; }
.field-grain { flex: none; margin-right: 6px; padding: 0 4px; border-radius: 2px; background: #f4e8ee; color: #91003d; font-size: 12px; line-height: 18px; }
.rule-box { border: 1px solid var(--el-border-color, #dcdfe6); border-radius: 4px; overflow: hidden; }
.rule-box.is-error { border-color: #f56c6c; }
.rule-ops { display: flex; flex-wrap: wrap; gap: 8px; padding: 8px; border-bottom: 1px solid var(--el-border-color, #dcdfe6); background: #fafafa; }
.rule-box :deep(.el-textarea__inner) { border: 0; box-shadow: none; border-radius: 0; }
.rule-editor { min-height: 168px; padding: 8px 10px; outline: none; line-height: 32px; white-space: pre-wrap; word-break: break-all; }
.rule-editor:empty::before { content: '点击或拖入右侧字段，也可输入数字和运算符'; color: #c0c4cc; }
.rule-tag { display: inline-flex; align-items: center; max-width: 100%; margin: 0 4px; padding: 0 8px; height: 24px; border: 1px solid #e4c3d0; border-radius: 4px; background: #f4e8ee; color: #91003d; font-size: 12px; line-height: 22px; vertical-align: middle; user-select: none; white-space: nowrap; }
.row-actions { display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
.formula-preview { margin: 6px 0 0; color: var(--ap-text-muted, #909399); font-size: 12px; line-height: 1.4; }
.matrix-head { display: inline-block; white-space: normal; line-height: 1.4; font-size: 12px; }
.matrix-unit { font-size: 12px; font-weight: 400; color: var(--ap-text-muted, #909399); }
/* 考核项目矩阵：分类表头（第一行）与指标表头（第二行）区分展示 */
:deep(.matrix-group-head) { background: #f5f7fa; font-weight: 600; color: var(--ap-text, #303133); }
.rule-form-row { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 16px; }
.rule-form-label { width: 96px; flex: none; line-height: 32px; text-align: right; color: var(--ap-text, #303133); }
.rule-form-label.required::before { content: '*'; color: #f56c6c; margin-right: 4px; }
.rule-form-value { flex: 1; min-width: 0; line-height: 32px; }
.band-line { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px; margin-bottom: 14px; }
.band-punct { line-height: 32px; white-space: nowrap; }
.band-deduct :deep(.el-input__inner) { color: #f56c6c; }
.band-op { width: 72px; }
.band-name { line-height: 32px; white-space: nowrap; }
.band-unit { line-height: 32px; color: #606266; }
.unit-input { display: flex; flex-direction: column; align-items: flex-start; }
.unit-input :deep(.el-input) { width: 220px; }
.band-max { display: flex; flex-direction: column; }
.band-error { color: #f56c6c; font-size: 12px; line-height: 1.4; margin-top: 2px; }
.band-line :deep(.el-input-number) { width: 110px; }
.grade-tip { margin-bottom: 12px; font-size: 12px; line-height: 1.6; color: var(--ap-text-muted, #909399); }
.grade-board { max-width: 920px; }
.grade-head, .grade-line { display: flex; align-items: flex-start; gap: 24px; }
.grade-head { margin-bottom: 12px; font-weight: 600; }
.grade-col-name, .grade-name { width: 180px; flex: none; }
.grade-col-color, .grade-color { width: 56px; flex: none; }
.grade-col-op, .grade-ops { width: 76px; flex: none; display: flex; gap: 4px; align-items: center; }
.grade-op { padding: 4px; }
.grade-op-add { color: #409eff; }
.grade-op-add:hover { color: #409eff; }
.band-cmp-tag { display: inline-flex; align-items: center; justify-content: center; min-width: 22px; height: 22px; padding: 0 4px; border-radius: 4px; background: #f0f2f5; color: #475467; font-size: 12px; font-weight: 600; }
.grade-name { display: flex; flex-direction: column; }
.grade-input-error :deep(.el-input__wrapper) { box-shadow: 0 0 0 1px #f56c6c inset; }
.grade-footer { display: flex; justify-content: center; gap: 12px; margin-top: 28px; }
.type-rule-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap: 12px; margin-bottom: 16px; }
.type-rule-card { border: 1px solid var(--ap-border, #ebeef5); border-radius: 8px; padding: 12px 14px; background: #fafbfc; }
.type-rule-head { display: flex; align-items: baseline; justify-content: space-between; margin-bottom: 6px; }
.type-rule-name { font-size: 14px; font-weight: 700; color: var(--ap-primary, #91003d); }
.type-rule-total { font-size: 12px; color: #67c23a; }
.type-rule-total.is-bad { color: #f56c6c; font-weight: 600; }
.type-rule-desc { margin: 0 0 8px; font-size: 12px; color: var(--ap-text-muted, #909399); line-height: 1.6; }
.type-rule-tags { display: flex; flex-wrap: wrap; gap: 6px; }
.type-rule-tip { margin: 0 0 12px; font-size: 12px; color: var(--ap-text-muted, #909399); line-height: 1.7; }
.type-rule-footer { margin-top: 8px; }
.type-rule-link { font-size: 12px; color: var(--ap-primary, #91003d); text-decoration: none; }
.type-rule-link:hover { text-decoration: underline; }
</style>
