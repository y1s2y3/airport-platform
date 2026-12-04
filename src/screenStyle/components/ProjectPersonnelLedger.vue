<script setup>
import { computed, ref, watch } from 'vue'
import { ArrowLeft, ArrowRight } from '@element-plus/icons-vue'
import { isSafetyEducationComplete, personnelCategoryOptions } from '../../mock/laborRealName.js'
import { REALNAME_ENTRY_STATUS_OPTIONS } from '../../constants/laborPersonStatus.js'

const props = defineProps({
  rows: { type: Array, required: true },
  hasPersonnel: { type: Boolean, required: true },
})
defineEmits(['person'])

const keyword = ref('')
const category = ref('')
const workType = ref('')
const status = ref('')
const unit = ref('')
const education = ref('')
const page = ref(1)
const pageSize = ref(10)
const workTypes = computed(() => [...new Set(props.rows.map(row => row.unit?.work_type).filter(Boolean))])
const units = computed(() => [...new Set(props.rows.map(row => row.unit?.unit_name).filter(Boolean))])
const educationStatus = row => isSafetyEducationComplete(row.safety_education) ? '已完成' : '未完成'
const filtered = computed(() => {
  const name = keyword.value.trim().toLowerCase()
  return props.rows.filter(row =>
    (!name || row.basic?.name?.toLowerCase().includes(name)) &&
    (!category.value || row.unit?.personnel_category === category.value) &&
    (!workType.value || row.unit?.work_type === workType.value) &&
    (!unit.value || row.unit?.unit_name === unit.value) &&
    (!status.value || row.entry_status === status.value) &&
    (!education.value || educationStatus(row) === education.value),
  )
})
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))
const pageRows = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))

watch([keyword, category, workType, status, unit, education, pageSize], () => { page.value = 1 })
watch(pages, count => { page.value = Math.min(page.value, count) })

function reset() {
  keyword.value = category.value = workType.value = status.value = unit.value = education.value = ''
  page.value = 1
}
</script>

<template>
  <div class="hd-project-personnel-ledger">
    <div class="hd-filters hd-personnel-filters" role="group" aria-label="人员台账筛选">
      <input v-model="keyword" class="hd-button" type="search" placeholder="搜索姓名" aria-label="姓名">
      <select v-model="category" class="hd-button" aria-label="工人类型">
        <option value="">全部工人类型</option>
        <option v-for="item in personnelCategoryOptions" :key="item">{{ item }}</option>
      </select>
      <select v-model="workType" class="hd-button" aria-label="工种/职务">
        <option value="">全部工种/职务</option>
        <option v-for="item in workTypes" :key="item">{{ item }}</option>
      </select>
      <select v-model="unit" class="hd-button" aria-label="单位">
        <option value="">全部单位</option>
        <option v-for="item in units" :key="item">{{ item }}</option>
      </select>
      <select v-model="status" class="hd-button" aria-label="在岗状态">
        <option value="">全部在岗状态</option>
        <option v-for="item in REALNAME_ENTRY_STATUS_OPTIONS" :key="item">{{ item }}</option>
      </select>
      <select v-model="education" class="hd-button" aria-label="三级教育">
        <option value="">全部三级教育状态</option>
        <option>已完成</option><option>未完成</option>
      </select>
      <button class="hd-button" type="button" @click="reset">重置</button>
    </div>
    <div class="hd-table-wrap" role="region" tabindex="0" aria-label="人员台账">
      <table>
        <thead><tr>
          <th scope="col">姓名</th><th scope="col">工人类型</th><th scope="col">工种/职务</th>
          <th scope="col">单位</th><th scope="col">特种资质有效期</th><th scope="col">在岗状态</th><th scope="col">三级教育</th>
        </tr></thead>
        <tbody>
          <tr v-for="row in pageRows" :key="row.id">
            <td><button class="hd-text-button" type="button" :data-person="row.id" @click="$emit('person', row)">
              {{ row.basic?.name || '—' }}
            </button></td>
            <td>{{ row.unit?.personnel_category || '—' }}</td>
            <td>{{ row.unit?.work_type || '—' }}</td>
            <td>{{ row.unit?.unit_name || '—' }}</td>
            <td>{{ row.unit?.cert_valid_to || '—' }}</td>
            <td>{{ row.entry_status || '—' }}</td>
            <td>{{ educationStatus(row) }}</td>
          </tr>
        </tbody>
      </table>
      <div v-if="!pageRows.length" class="hd-dialog-empty">
        {{ hasPersonnel ? '当前条件下暂无人员' : '暂无接入数据' }}
      </div>
    </div>
    <div class="hd-personnel-pager" role="group" aria-label="人员台账分页">
      <span>共 {{ filtered.length }} 人</span>
      <select v-model.number="pageSize" class="hd-button" aria-label="每页人数">
        <option v-for="size in [5, 10, 20]" :key="size" :value="size">{{ size }} 条/页</option>
      </select>
      <button type="button" class="hd-icon-button" aria-label="上一页人员" :disabled="page <= 1" @click="page--"><ArrowLeft /></button>
      <span>{{ page }} / {{ pages }}</span>
      <button type="button" class="hd-icon-button" aria-label="下一页人员" :disabled="page >= pages" @click="page++"><ArrowRight /></button>
    </div>
  </div>
</template>
