<script setup>
import { ref, computed, watch } from 'vue'
import { Download, Search, Plus, Upload } from '@element-plus/icons-vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { useLaborProjectScope } from '../../composables/useCurrentProject'
import {
  bindingDeviceTypes, emptyDeviceForm, getAllDevices, getPoints, getRegions, importMonitorDevices,
  pitDeviceType, projectTree, removeDevice, saveDevice,
} from '../../mock/majorHazard'
import { getPitIndicator, pitIndicators } from '../../mock/deepFoundationPit'

const { isHqSelected, treeProjectId, scopeProjectId, scopeProjectLabel, onTreeNodeClick } = useLaborProjectScope()
const isReadOnly = computed(() => isHqSelected.value)

const keyword = ref('')
const filterStatus = ref('')
const filterDeviceType = ref('')
const deviceKeywordPlaceholder = computed(() => filterDeviceType.value === pitDeviceType
  ? '设备名称/区域/类型'
  : '设备名称/编号/区域/类型')
const filterPointName = ref('')
const filterMonitoringCode = ref('')
const list = ref([])
const formVisible = ref(false)
const isEdit = ref(false)
const form = ref(emptyDeviceForm())
const editingId = ref('')
const pitBinding = ref({ regionId: '', regionName: '', pointName: '', code: '' })
const pitRegions = computed(() => scopeProjectId.value ? getRegions(scopeProjectId.value, 'pit') : [])
const isPit = computed(() => form.value.deviceType === pitDeviceType)

const importVisible = ref(false)
const importDeviceType = ref('')
const importFile = ref(null)
const importError = ref('')
const importing = ref(false)
const importUpload = ref(null)

watch(importDeviceType, () => {
  importFile.value = null
  importError.value = ''
  importUpload.value?.clearFiles()
})

function deviceItemLabel(row) {
  if (row.monitoringItems?.length > 1) return '待重新绑定'
  return getPitIndicator(row.monitoringCode)?.label || '--'
}

const treeData = computed(() =>
  projectTree.map((g) => ({ id: g.id, label: g.label, children: g.children?.map((c) => ({ id: c.id, label: c.label.replace(/\(\d+\)$/, '') })) }))
)

const stats = computed(() => {
  const all = list.value
  return {
    total: all.length,
    online: all.filter(d => d.online).length,
    offline: all.filter(d => !d.online).length,
  }
})

const filteredList = computed(() => {
  let l = list.value
  const kw = keyword.value.trim()
  if (kw) l = l.filter((device) => {
    const sn = device.deviceType === pitDeviceType ? '' : device.deviceNo
    return [device.name, sn, device.regionName, device.deviceType].some((value) => value?.includes(kw))
  })
  if (filterStatus.value === 'online') l = l.filter(d => d.online)
  if (filterStatus.value === 'offline') l = l.filter(d => !d.online)
  if (filterDeviceType.value) l = l.filter(d => d.deviceType === filterDeviceType.value)
  const pointKw = filterPointName.value.trim().toLowerCase()
  if (pointKw) l = l.filter(d => d.deviceType === pitDeviceType && (d.pointName || '').toLowerCase().includes(pointKw))
  if (filterMonitoringCode.value) {
    l = l.filter(d => d.deviceType === pitDeviceType && d.monitoringCode === filterMonitoringCode.value)
  }
  return l
})

// 监测点位/监测项只属于深基坑设备；地铁、高支模单元格显示 —


function load() {
  list.value = getAllDevices(scopeProjectId.value)
}

watch(scopeProjectId, () => {
  keyword.value = ''
  filterStatus.value = ''
  filterDeviceType.value = ''
  formVisible.value = false
  importVisible.value = false
  load()
}, { immediate: true })

function preparePitBinding(row) {
  const point = row?.pointId ? getPoints(scopeProjectId.value, 'pit').find((item) => item.id === row.pointId) : null
  // 新增时“所属区域”为自由输入，不预填（输入不存在的名称会自动创建区域）；
  // 编辑时仍按原区域回填，供下拉选择使用。
  const region = row
    ? (pitRegions.value.find((item) => item.id === (point?.regionId || row?.regionId)) ||
      pitRegions.value.find((item) => item.name === row?.regionName) || null)
    : null
  pitBinding.value = {
    regionId: region?.id || '',
    regionName: region?.name || row?.regionName || '',
    pointName: point?.name || '',
    code: (point?.monitoringItems || []).find((item) => item.source === 'device')?.code || row?.monitoringItems?.[0]?.code || row?.monitoringCode || '',
  }
}

function openAdd() {
  isEdit.value = false; editingId.value = ''
  form.value = emptyDeviceForm({ deviceType: pitDeviceType })
  preparePitBinding()
  formVisible.value = true
}

function openEdit(row) {
  isEdit.value = true; editingId.value = row.id
  form.value = emptyDeviceForm(row)
  preparePitBinding(row)
  formVisible.value = true
}

function saveForm() {
  const name = form.value.name.trim()
  const deviceNo = isPit.value ? '' : form.value.deviceNo.trim()
  if (!name) { ElMessage.warning('请输入设备名称'); return }
  if (!form.value.deviceType) { ElMessage.warning('请选择设备类型'); return }
  if (!isPit.value && !deviceNo) { ElMessage.warning('请输入设备SN'); return }
  if (isPit.value) {
    if (!pitBinding.value.pointName.trim()) { ElMessage.warning('请输入监测点位'); return }
    if (!pitBinding.value.code) { ElMessage.warning('请选择监测项'); return }
  }
  try {
    const binding = isPit.value
      ? {
        ...pitBinding.value,
        regionName: isEdit.value ? '' : pitBinding.value.regionName.trim(),
        pointName: pitBinding.value.pointName.trim(),
      }
      : pitBinding.value
    saveDevice({ ...form.value, name, deviceNo, id: editingId.value, projectId: scopeProjectId.value }, isEdit.value, binding)
  } catch (error) {
    ElMessage.warning(error.message)
    return
  }
  ElMessage.success(isEdit.value ? '设备信息已更新' : '设备已添加')
  formVisible.value = false
  load()
}

function handleDelete(row) {
  ElMessageBox.confirm(`确认删除设备「${row.name}」？`, '提示', { type: 'warning' }).then(() => {
    try {
      removeDevice(row.id)
      ElMessage.success('已删除')
      load()
    } catch (error) {
      ElMessage.error(error.message)
    }
  }).catch(() => {})
}

function openImport() {
  importDeviceType.value = filterDeviceType.value
  importFile.value = null
  importError.value = ''
  importVisible.value = true
}

async function downloadImportTemplate() {
  const deviceType = importDeviceType.value
  try {
    const { downloadMonitorDeviceTemplate } = await import('../../utils/monitorDeviceImport')
    await downloadMonitorDeviceTemplate(deviceType)
  } catch (error) {
    importError.value = error.message
  }
}

function chooseImportFile(uploadFile) {
  const file = uploadFile.raw
  importUpload.value?.clearFiles()
  importFile.value = null
  importError.value = ''
  if (!file) return
  if (!/\.xlsx?$/i.test(file.name) || file.size > 50 * 1024 * 1024) {
    importError.value = '请选择 50 MB 以内的 .xlsx 或 .xls 文件'
    return
  }
  importFile.value = file
}

async function submitImport() {
  if (importing.value || !importFile.value || !importDeviceType.value || isReadOnly.value) return
  const projectId = scopeProjectId.value
  const deviceType = importDeviceType.value
  const file = importFile.value
  importing.value = true
  importError.value = ''
  try {
    const { parseMonitorDeviceFile } = await import('../../utils/monitorDeviceImport')
    const rows = parseMonitorDeviceFile(await file.arrayBuffer(), deviceType)
    if (projectId !== scopeProjectId.value || isReadOnly.value || !importVisible.value) return
    const count = importMonitorDevices(projectId, deviceType, rows)
    importVisible.value = false
    resetFilter()
    filterDeviceType.value = deviceType
    load()
    ElMessage.success('已导入 ' + count + ' 台监测设备')
  } catch (error) {
    if (importVisible.value) importError.value = error.message
  } finally {
    importing.value = false
  }
}

function resetFilter() {
  keyword.value = ''
  filterStatus.value = ''
  filterDeviceType.value = ''
  filterPointName.value = ''
  filterMonitoringCode.value = ''
}
</script>

<template>
  <div class="page page-card">
    <div class="page-layout" :class="{ 'with-tree': isHqSelected }">
      <aside v-if="isHqSelected" class="project-tree-panel">
        <div class="panel-title">项目列表</div>
        <el-tree :data="treeData" node-key="id" highlight-current default-expand-all
          :current-node-key="treeProjectId" :expand-on-click-node="false" class="project-tree"
          @node-click="onTreeNodeClick" />
      </aside>

      <section class="content-panel">
        <div class="filter-bar">
          <el-input v-model="keyword" :placeholder="deviceKeywordPlaceholder" clearable style="width: 240px" :prefix-icon="Search" :aria-label="deviceKeywordPlaceholder"/>
          <el-select v-model="filterDeviceType" placeholder="设备类型" clearable style="width: 180px" aria-label="设备类型">
            <el-option v-for="t in bindingDeviceTypes" :key="t" :label="t" :value="t" />
          </el-select>
          <el-input v-model="filterPointName" placeholder="监测点位" clearable style="width: 130px" aria-label="监测点位" />
          <el-select v-model="filterMonitoringCode" placeholder="监测项" clearable filterable style="width: 155px" aria-label="监测项">
            <el-option v-for="item in pitIndicators" :key="item.code" :label="item.label" :value="item.code" />
          </el-select>
          <el-select v-model="filterStatus" placeholder="在线状态" clearable style="width: 110px" aria-label="在线状态">
            <el-option label="在线" value="online" /><el-option label="离线" value="offline" />
          </el-select>
          <el-button @click="resetFilter">重置</el-button>
          <div v-if="!isReadOnly" class="device-actions">
            <el-button :icon="Upload" @click="openImport">批量导入</el-button>
            <el-button type="primary" class="ap-btn-primary" :icon="Plus" @click="openAdd">绑定设备</el-button>
          </div>
        </div>

        <div class="panel-head">
          <div v-if="isHqSelected" class="panel-title">{{ scopeProjectLabel || '请选择项目' }}</div>
          <div class="panel-stats">
            <span>设备 <b>{{ stats.total }}</b> 台</span>
            <span class="stat-normal">在线 <b>{{ stats.online }}</b> 台</span>
            <span class="stat-alert">离线 <b>{{ stats.offline }}</b> 台</span>
          </div>
        </div>

        <el-table :data="filteredList" border stripe class="ap-table" style="width:100%">
          <el-table-column type="index" label="序号" width="50" align="center" />
          <el-table-column prop="name" label="设备名称" min-width="140" />
          <el-table-column v-if="filterDeviceType !== pitDeviceType" label="设备SN" min-width="120">
            <template #default="{ row }">{{ row.deviceType === pitDeviceType ? '--' : (row.deviceNo || '--') }}</template>
          </el-table-column>
          <el-table-column prop="deviceType" label="设备类型" width="160" />
          <el-table-column prop="regionName" label="所属区域" min-width="150" show-overflow-tooltip />
          <el-table-column prop="pointName" label="监测点位" min-width="110" show-overflow-tooltip>
            <template #default="{ row }">{{ row.deviceType === pitDeviceType ? (row.pointName || '—') : '—' }}</template>
          </el-table-column>
          <el-table-column label="监测项" min-width="160" show-overflow-tooltip>
            <template #default="{ row }">{{ row.deviceType === pitDeviceType ? deviceItemLabel(row) : '—' }}</template>
          </el-table-column>
          <el-table-column prop="contact" label="联系人" width="75" align="center" />
          <el-table-column prop="contactPhone" label="联系电话" width="105" align="center" />
          <el-table-column label="在线状态" width="70" align="center">
            <template #default="{ row }">
              <span class="ap-status-tag" :class="row.online ? 'ap-tag-enabled' : 'ap-tag-disabled'">{{ row.online ? '在线' : '离线' }}</span>
            </template>
          </el-table-column>
          <el-table-column prop="bindTime" label="绑定时间" width="100" align="center" />
          <el-table-column prop="lastOnlineTime" label="最后在线时间" width="155" />
          <el-table-column label="操作" width="110" align="center">
            <template #default="{ row }">
              <el-button link type="primary" size="small" @click="openEdit(row)" v-if="!isReadOnly">编辑</el-button>
              <el-button link type="danger" size="small" @click="handleDelete(row)" v-if="!isReadOnly">删除</el-button>
            </template>
          </el-table-column>
        </el-table>
      </section>
    </div>

    <el-dialog v-model="importVisible" title="批量导入监测设备" width="min(540px, 95vw)" destroy-on-close
      :close-on-click-modal="false" :close-on-press-escape="!importing" :show-close="!importing">
      <el-form label-width="88px">
        <el-form-item label="所属项目">{{ scopeProjectLabel }}</el-form-item>
        <el-form-item label="设备类型" required>
          <el-select v-model="importDeviceType" placeholder="请选择设备类型" aria-label="导入设备类型"
            :disabled="importing" style="width:100%">
            <el-option v-for="type in bindingDeviceTypes" :key="type" :label="type" :value="type" />
          </el-select>
        </el-form-item>
        <el-form-item label="导入文件">
          <div class="import-file-actions">
            <el-button :icon="Download" :disabled="!importDeviceType || importing" @click="downloadImportTemplate">下载模板</el-button>
            <el-upload ref="importUpload" accept=".xlsx,.xls" :auto-upload="false" :show-file-list="false"
              :disabled="!importDeviceType || importing" :on-change="chooseImportFile">
              <el-button :disabled="!importDeviceType || importing">选择文件</el-button>
            </el-upload>
          </div>
          <div v-if="importFile" class="import-selection">{{ importFile.name }}</div>
        </el-form-item>
      </el-form>
      <p v-if="importDeviceType === pitDeviceType" class="import-tip">深基坑须填写设备名称、监测点位和监测项。监测项从模板下拉列表选择。</p>
      <p v-else-if="importDeviceType" class="import-tip">设备名称和设备 SN 为必填项。</p>
      <el-alert v-if="importError" :title="importError" type="error" :closable="false" show-icon />
      <template #footer>
        <el-button :disabled="importing" @click="importVisible = false">取消</el-button>
        <el-button type="primary" :loading="importing" :disabled="!importDeviceType || !importFile" @click="submitImport">开始导入</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="formVisible" :title="isEdit ? '编辑设备' : '绑定设备'" width="min(540px, 95vw)" :close-on-click-modal="false">
      <el-form :model="form" label-width="110px">
        <el-form-item label="设备名称" required><el-input v-model="form.name" placeholder="请输入设备名称" aria-label="请输入设备名称"/></el-form-item>
        <el-form-item label="设备类型" required>
          <el-select v-model="form.deviceType" placeholder="请选择" style="width:100%" aria-label="设备类型">
            <el-option v-for="t in bindingDeviceTypes" :key="t" :label="t" :value="t" />
          </el-select>
        </el-form-item>
        <el-form-item v-if="form.deviceType && !isPit" label="设备SN" required><el-input v-model="form.deviceNo" placeholder="请输入设备SN" aria-label="请输入设备SN"/></el-form-item>
        <template v-if="isPit">
          <el-form-item label="所属区域">
            <el-input
              v-if="!isEdit"
              v-model="pitBinding.regionName"
              placeholder="可选：请输入监测区域"
              aria-label="深基坑监测区域"
              maxlength="60"
            />
            <el-select v-else v-model="pitBinding.regionId" clearable placeholder="可选：请选择监测区域" aria-label="深基坑监测区域" style="width:100%">
              <el-option v-for="region in pitRegions" :key="region.id" :label="region.name" :value="region.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="监测点位" required>
            <el-input v-model="pitBinding.pointName" placeholder="请输入点位编号" aria-label="监测点位" maxlength="60" />
          </el-form-item>
          <el-form-item label="监测项" required>
            <el-select v-model="pitBinding.code" placement="top-start" placeholder="请选择监测项" aria-label="深基坑监测项" style="width:100%">
              <el-option v-for="item in pitIndicators" :key="item.code" :label="item.label" :value="item.code" />
            </el-select>
          </el-form-item>
        </template>
        <el-form-item v-else-if="form.deviceType" label="所属区域">
          <el-input v-model="form.regionName" placeholder="可选：请输入设备所在区域" aria-label="可选：请输入设备所在区域"/>
        </el-form-item>
        <el-form-item label="联系人">
          <el-input v-model="form.contact" placeholder="可选：请输入设备联系人" aria-label="可选：请输入设备联系人"/>
        </el-form-item>
        <el-form-item label="联系电话">
          <el-input v-model="form.contactPhone" placeholder="可选：请输入联系人电话" aria-label="可选：请输入联系人电话"/>
        </el-form-item>
        <el-form-item label="备注"><el-input v-model="form.remark" type="textarea" :rows="2" placeholder="可选" aria-label="可选"/></el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="formVisible = false">取消</el-button>
        <el-button type="primary" class="ap-btn-primary" @click="saveForm">{{ isEdit ? '保存' : '确认绑定' }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.page { padding: 20px 24px 32px; }
.page-breadcrumb { font-size: 13px; color: var(--ap-text-muted); margin-bottom: 4px; }
.page-heading { display: flex; align-items: center; justify-content: space-between; gap: 16px; margin-bottom: 8px; }
.page-title { font-size: 20px; font-weight: 600; margin: 0; }
.page-scope, .page-tip { font-size: 13px; color: var(--ap-text-secondary); margin: 0 0 8px; }
.page-layout.with-tree { display: grid; grid-template-columns: 240px 1fr; gap: 16px; }
.project-tree-panel, .content-panel { border: 1px solid var(--ap-border); border-radius: 8px; background: #fff; padding: 16px; }
.panel-title { font-size: 14px; font-weight: 600; margin-bottom: 8px; }
.panel-head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px; margin-bottom: 12px; }
.panel-stats { display: flex; flex-wrap: wrap; gap: 12px; font-size: 13px; color: var(--ap-text-secondary); }
.panel-stats .stat-normal { color: var(--ap-success); }
.panel-stats .stat-alert { color: var(--ap-danger); }
.filter-bar { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 12px; align-items: center; }
.device-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-left: auto; }
.device-actions .el-button + .el-button { margin-left: 0; }
.import-file-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.import-selection { width: 100%; overflow-wrap: anywhere; }
.import-tip { color: var(--ap-text-secondary); margin: 0 0 12px; }
.project-tree { font-size: 13px; }
.project-tree :deep(.el-tree-node__content) { height: 36px; }
.project-tree :deep(.el-tree-node.is-current > .el-tree-node__content) { background: #fceef4; color: var(--ap-primary); font-weight: 600; }
</style>
