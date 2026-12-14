<script setup>
import { ref, reactive, computed, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { ElMessage } from 'element-plus'
import { useCurrentProject } from '../../composables/useCurrentProject'
import { getCurrentUserSnapshot } from '../../mock/currentUser'
import { getPitContext, getPitRuleDevices } from '../../mock/majorHazard'
import {
  getPitIndicator, listPitAlertRules, pitAlertConditions, pitAlertType, pitIndicators, pitMeasures, savePitAlertRule,
} from '../../mock/deepFoundationPit'
import { nowStr } from '../../utils/datetime'

const router = useRouter()
const route = useRoute()
const { isHqSelected, laborProjectId } = useCurrentProject()

const isReadonly = computed(() => route.query.readonly === '1')
const projectId = computed(() => isHqSelected.value && isReadonly.value && typeof route.query.project === 'string'
  ? route.query.project : laborProjectId.value)
const pageTitle = computed(() => {
  if (isReadonly.value) return '预警配置详情'
  if ((route.query.type && route.query.create !== '1') || route.query.ruleId) return '编辑预警配置'
  return '新增预警配置'
})

const deviceIndicators = {
  '塔吊预警': ['载重(t)', '力矩(tm)', '回转(°)', '高度(m)', '风力(m/s)', '幅度(m)'],
  '升降机预警': ['载重(t)', '人数', '高度(m)'],
  '桩基预警': ['地面高程(m)', '倾角(°)', '深度(m)', '电流(A)'],
  '复合地基预警': ['地面高程(m)', '施工电流(A)', '材料用量(m³)', '深度(m)', '压力(MPa)', '速率(m/min)'],
  '高支模预警': ['沉降(mm)', '位移(mm)', '倾斜(°)'],
  [pitAlertType]: [],
  '地铁铁路安全监管预警': ['沉降(mm)', '水平位移(mm)', '振动(mm/s)'],
}
const alertTypeOptions = Object.keys(deviceIndicators)
const conditionOptions = ['大于', '小于', '大于等于', '小于等于', '等于', '不等于']
const levelOptions = ['重大预警', '较大预警', '一般预警']
const personOptions = ['王工', '李工', '张工', '赵工', '陈工', '刘工', '唐美丽', '王也', '系统管理员']

const deviceOptions = {
  '塔吊预警': ['塔吊QTZ160（#1）', '塔吊QTZ160（#2）', '塔吊QTZ80（#7）'],
  '升降机预警': ['升降机SC200（#2）', '升降机SC200（#4）'],
  '桩基预警': ['桩基钻孔机#5', '桩基旋挖机#8'],
  '复合地基预警': ['复合地基桩机#3', '复合地基桩机#6'],
  '高支模预警': ['高支模监测设备01', '高支模监测设备02'],
  '地铁铁路安全监管预警': ['地铁监测设备01', '铁路监测设备01'],
}

const form = reactive({
  alertType: '',
  devices: [],
  handler: [],
  enabled: true,
})

const isPit = computed(() => form.alertType === pitAlertType)
const thresholdRows = ref([])
const pitDevices = computed(() => {
  void route.fullPath
  return isPit.value ? getPitRuleDevices(projectId.value) : []
})
function pitDeviceItems(device) {
  if (device?.monitoringItems?.length) return device.monitoringItems.map((item) => item.code)
  return device?.monitoringCode ? [device.monitoringCode] : []
}

function pitDeviceLabel(device) {
  const labels = pitDeviceItems(device).map((code) => getPitIndicator(code)?.label || code)
  return `${device.name}（${labels.length ? labels.join('、') : '未设置监测项'}）`
}

const availablePitDevices = computed(() => pitDevices.value)
const selectedPitIndicators = computed(() => [...new Set(pitDevices.value
  .filter((device) => form.devices.includes(device.id))
  .flatMap((device) => pitDeviceItems(device)))])
const rule = computed(() => route.query.ruleId && projectId.value
  ? listPitAlertRules(projectId.value, getPitRuleDevices(projectId.value)).find((item) => item.id === route.query.ruleId)
  : null)
const deviceNames = computed(() => {
  if (isPit.value && rule.value && !rule.value.applyAll) return rule.value.deviceNames || []
  if (isPit.value) return ['全部设备']
  return form.devices
})

const pushForm = reactive({
  remindInterval: 30,
  autoPush: false,
})

function defaultRow(indicator = '') {
  return {
    indicator, condition: isPit.value ? '' : '大于', threshold: '',
    level: isPit.value ? '一般预警' : levelOptions[0], measure: '', stage: 'Warning',
  }
}

function addRow() {
  thresholdRows.value.push(defaultRow(currentIndicators.value.length === 1 ? currentIndicators.value[0].value : ''))
}
function removeRow(idx) {
  if (thresholdRows.value.length <= 1) return
  thresholdRows.value.splice(idx, 1)
}

const currentIndicators = computed(() => {
  if (isPit.value) return pitIndicators.map((item) => ({ value: item.code, label: item.label }))
  return (deviceIndicators[form.alertType] || []).map((value) => ({ value, label: value }))
})

function changeType() {
  form.devices = []
  thresholdRows.value = [defaultRow()]
}

function changeDevices() {
  if (!isPit.value) return
  const selected = selectedPitIndicators.value
  const rows = thresholdRows.value.filter((row) => selected.includes(row.indicator))
  for (const code of selected) if (!rows.some((row) => row.indicator === code)) rows.push(defaultRow(code))
  thresholdRows.value = rows.length ? rows : [defaultRow()]
}

function indicatorLabel(value) {
  return isPit.value ? getPitIndicator(value)?.label || '—' : value
}

function thresholdUnit(row) {
  const unit = getPitIndicator(row.indicator)?.unit
  return isPit.value && unit && row.measure ? unit + (row.measure === 'rate' ? '/d' : '') : ''
}

function submitForm() {
  if (!form.alertType) { ElMessage.warning('请选择预警类型'); return }
  if (isPit.value && !form.handler.length) { ElMessage.warning('请选择处理人'); return }
  if (!isPit.value && !form.devices.length) { ElMessage.warning('请选择预警设备'); return }
  if (form.enabled === '' || form.enabled === null || form.enabled === undefined) { ElMessage.warning('请选择是否启用'); return }
  if (!pushForm.remindInterval) { ElMessage.warning('请填写预警未处理提醒时间间隔'); return }
  if (isPit.value) {
    if (isReadonly.value || !projectId.value) return
    try {
      savePitAlertRule(projectId.value, {
        ...form, applyAll: isPit.value, devices: isPit.value ? [] : form.devices,
        id: route.query.ruleId || '', thresholds: thresholdRows.value, ...pushForm,
        updatedBy: getCurrentUserSnapshot().name, updatedAt: nowStr(),
      }, pitDevices.value, getPitContext(projectId.value).points)
    } catch (error) {
      ElMessage.warning(error.message)
      return
    }
  } else {
    const validRows = thresholdRows.value.filter(r => r.indicator && r.condition && r.threshold && r.level)
    if (!validRows.length) { ElMessage.warning('请至少配置一条有效的触发条件'); return }
    if (validRows.length !== thresholdRows.value.length) { ElMessage.warning('请填写完整触发条件必填项'); return }
  }
  ElMessage.success('预警配置已保存')
  router.back()
}

function goBack() { router.back() }

watch([() => route.fullPath, projectId], () => {
  const queryType = typeof route.query.type === 'string' ? route.query.type : ''
  Object.assign(form, { alertType: route.query.ruleId || queryType === '深基坑预警' ? pitAlertType : queryType, devices: [], handler: [], enabled: true })
  Object.assign(pushForm, { remindInterval: 30, autoPush: false })
  const saved = rule.value
  if (saved) {
    Object.assign(form, { devices: [...saved.devices], handler: [...saved.handler], enabled: saved.enabled })
    Object.assign(pushForm, { remindInterval: saved.remindInterval, autoPush: saved.autoPush })
    thresholdRows.value = saved.thresholds.map((row) => ({ ...row, threshold: String(row.threshold) }))
  } else if (queryType && route.query.create !== '1' && !isPit.value) {
    if (route.query.device) form.devices = [route.query.device]
    if (route.query.handler) form.handler = String(route.query.handler).split(/[、,，]/).map((s) => s.trim()).filter(Boolean)
    if (route.query.enabled) form.enabled = route.query.enabled === '1'
    thresholdRows.value = [{ ...defaultRow(deviceIndicators[form.alertType]?.[0] || ''), threshold: '80' }]
  } else {
    thresholdRows.value = [defaultRow()]
  }
}, { immediate: true })
</script>

<template>
  <div class="form-page">
    <div class="form-head">
      <el-button text @click="goBack">← 返回</el-button>
      <h3 class="form-title">{{ pageTitle }}</h3>
    </div>
    <div class="form-body">
      <template v-if="isReadonly">
        <div class="detail-section">
          <div class="section-title">基础信息</div>
          <div class="detail-grid">
            <div class="detail-item"><span class="detail-label">预警类型</span><span class="detail-value">{{ form.alertType || '-' }}</span></div>
            <div class="detail-item"><span class="detail-label">预警设备</span><span class="detail-value">{{ deviceNames.join('、') || '-' }}</span></div>
            <div class="detail-item"><span class="detail-label">处理人</span><span class="detail-value">{{ form.handler.join('、') || '-' }}</span></div>
            <div class="detail-item"><span class="detail-label">是否启用</span><span class="detail-value">{{ form.enabled ? '是' : '否' }}</span></div>
          </div>
        </div>

        <el-divider style="margin:20px 0 12px" />
        <div class="detail-section">
          <div class="section-title">触发条件设置</div>
          <el-table :data="thresholdRows" border size="small" style="width:100%;margin-top:12px">
            <el-table-column type="index" label="序号" width="50" align="center" />
            <el-table-column label="预警指标" min-width="140">
              <template #default="{ row }">{{ indicatorLabel(row.indicator) }}</template>
            </el-table-column>
            <el-table-column v-if="isPit" label="判定数据" width="108">
              <template #default="{ row }">{{ pitMeasures[row.measure] }}</template>
            </el-table-column>
            <el-table-column prop="condition" label="预警条件" width="120" align="center" />
            <el-table-column label="阈值" width="120" align="center">
              <template #default="{ row }">{{ row.threshold }} {{ thresholdUnit(row) }}</template>
            </el-table-column>
            <el-table-column prop="level" label="预警等级" width="130" align="center" />
          </el-table>
        </div>

        <el-divider style="margin:20px 0 12px" />
        <div class="detail-section">
          <div class="section-title">推送条件设置</div>
          <div class="detail-grid single">
            <div class="detail-item"><span class="detail-label wide">预警未处理提醒时间间隔</span><span class="detail-value">{{ pushForm.remindInterval }} 分钟</span></div>
          </div>
        </div>
      </template>

      <el-form v-else :model="form" label-width="100px">

        <!-- ====== 基础信息 ====== -->
        <div class="section-title">基础信息</div>
        <el-row :gutter="16" style="margin-top:12px">
          <el-col :span="8">
            <el-form-item label="预警类型" required>
              <el-select v-model="form.alertType" placeholder="请选择" style="width:100%" aria-label="预警类型"
                :disabled="Boolean(route.query.ruleId)" @change="changeType">
                <el-option v-for="t in alertTypeOptions" :key="t" :label="t" :value="t" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="预警设备" :required="!isPit">
              <el-input v-if="isPit" model-value="全部设备" disabled aria-label="预警设备" />
              <el-select v-else v-model="form.devices" multiple filterable collapse-tags collapse-tags-tooltip placeholder="请选择" style="width:100%"
                aria-label="预警设备" no-data-text="暂无设备" @change="changeDevices">
                <el-option v-for="d in deviceOptions[form.alertType] || []" :key="d" :label="d" :value="d" />
              </el-select>
            </el-form-item>
          </el-col>
          <el-col :span="8">
            <el-form-item label="处理人" required>
              <el-select v-model="form.handler" multiple filterable collapse-tags collapse-tags-tooltip placeholder="请选择（可多选）" style="width:100%" :disabled="isReadonly">
                <el-option v-for="p in personOptions" :key="p" :label="p" :value="p" />
              </el-select>
            </el-form-item>
          </el-col>
        </el-row>
        <el-row :gutter="16">
          <el-col :span="8">
            <el-form-item label="是否启用" required>
              <el-switch v-model="form.enabled" active-text="是" inactive-text="否" :disabled="isReadonly" />
            </el-form-item>
          </el-col>
        </el-row>

        <!-- ====== 触发条件设置 ====== -->
        <el-divider style="margin:20px 0 12px" />
        <div class="section-title">触发条件设置</div>
        <div style="margin-bottom:10px;font-size:12px;color:#999">配置预警指标的触发条件</div>
        <div v-if="isPit" class="config-rule-tip">按监测项、判定数据和预警等级添加条件。阈值可填正数、负数或 0，同一组分级阈值须使用相同的比较条件。</div>
        <div v-else class="config-rule-tip">说明：同一个设备的同一个指标只允许存在一条配置（含编辑保存），请勿重复添加同一设备的相同指标。</div>
        <el-table :data="thresholdRows" border size="small" style="width:100%">
          <el-table-column type="index" label="序号" width="50" align="center" />
          <el-table-column min-width="130">
            <template #header><span class="required-column-title">预警指标</span></template>
            <template #default="{ row }">
              <el-select v-model="row.indicator" placeholder="请选择" style="width:100%" size="small" aria-label="预警指标">
                <el-option v-for="ind in currentIndicators" :key="ind.value" :label="ind.label" :value="ind.value" />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column v-if="isPit" min-width="122">
            <template #header><span class="required-column-title">判定数据</span></template>
            <template #default="{ row }">
              <el-select v-model="row.measure" aria-label="判定数据" placeholder="请选择" size="small" style="width:100%">
                <el-option v-for="(label, measure) in pitMeasures" :key="measure" :label="label" :value="measure" />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column :width="isPit ? 139 : 110">
            <template #header><span class="required-column-title">预警条件</span></template>
            <template #default="{ row }">
              <el-select v-model="row.condition" style="width:100%" size="small" aria-label="预警条件">
                <el-option v-if="isPit && row.condition.startsWith('绝对值')" :label="row.condition + '（旧规则）'" :value="row.condition" disabled />
                <el-option v-for="c in isPit ? pitAlertConditions : conditionOptions" :key="c" :label="c" :value="c" />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column :width="isPit ? 115 : 90">
            <template #header><span class="required-column-title">阈值</span></template>
            <template #default="{ row }">
              <el-input v-model="row.threshold" :placeholder="isPit ? '可填负数' : '输入数值'" size="small" aria-label="阈值">
                <template v-if="thresholdUnit(row)" #suffix>{{ thresholdUnit(row) }}</template>
              </el-input>
            </template>
          </el-table-column>
          <el-table-column width="110">
            <template #header><span class="required-column-title">预警等级</span></template>
            <template #default="{ row }">
              <el-select v-model="row.level" style="width:100%" size="small" aria-label="预警等级">
                <el-option v-for="level in levelOptions" :key="level" :label="level" :value="level" />
              </el-select>
            </template>
          </el-table-column>
          <el-table-column label="操作" width="55" align="center">
            <template #default="{ $index }">
              <el-button link type="danger" size="small" @click="removeRow($index)">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
        <el-button size="small" @click="addRow" style="margin-top:6px">+ 添加</el-button>

        <!-- ====== 推送条件设置 ====== -->
        <el-divider style="margin:20px 0 12px" />
        <div class="section-title">推送条件设置</div>
        <div style="margin-top:12px;padding:16px;border:1px solid #eee;border-radius:6px;background:#fafbfc">
          <el-row :gutter="16" style="align-items:center">
            <el-col :span="24">
              <el-form-item label="预警未处理提醒时间间隔" label-width="max-content" required class="reminder-interval">
                <div style="display:flex;align-items:center;gap:8px">
                  <el-input-number v-model="pushForm.remindInterval" :min="1" :max="1440" size="small" style="width:160px" />
                  <span style="font-size:12px;color:#999;white-space:nowrap">分钟</span>
                </div>
              </el-form-item>
            </el-col>
          </el-row>
        </div>

        <div style="margin-top:24px;display:flex;gap:12px">
          <el-button @click="goBack">取消</el-button>
          <el-button type="primary" @click="submitForm">保存</el-button>
        </div>
      </el-form>
    </div>
  </div>
</template>

<style scoped>
.reminder-interval { margin-bottom:0; }
.reminder-interval :deep(.el-form-item__label) { white-space:nowrap; }
.config-rule-tip { margin:0 0 12px; padding:8px 12px; border-left:3px solid #8F0045; background:#fdf3f7; color:#8F0045; font-size:12px; line-height:1.6; }
.form-page { padding:0; }
.form-head { display:flex; align-items:center; gap:12px; margin-bottom:20px; }
.form-title { font-size:18px; font-weight:600; color:#1f2329; margin:0; }
.form-body { background:#fff; border-radius:8px; padding:24px; box-shadow:0 1px 4px rgba(0,0,0,0.06); }
.section-title { font-size:14px; font-weight:600; color:#1f2329; }
.detail-section { margin-bottom:8px; }
.detail-grid { display:grid; grid-template-columns:repeat(2, minmax(0, 1fr)); gap:12px 24px; margin-top:12px; }
.detail-grid.single { grid-template-columns:1fr; }
.detail-item { display:flex; align-items:flex-start; font-size:13px; min-height:28px; }
.detail-label { width:90px; color:#666; flex-shrink:0; }
.detail-label.wide { width:170px; }
.detail-value { color:#1f2329; line-height:20px; }

.el-form-item__label::before {
  content: '' !important;
}
.el-form-item.is-required .el-form-item__label::after {
  content: '*';
  color: #e74c3c;
  margin-left: 4px;
  font-weight: bold;
}
.required-column-title::after {
  content: '*';
  color: #e74c3c;
  margin-left: 4px;
  font-weight: bold;
}
</style>
