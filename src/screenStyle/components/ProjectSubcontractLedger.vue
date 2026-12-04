<script setup>
import { computed, ref, watch } from 'vue'
import SafetyPager from './SafetyPager.vue'
import {
  formatLaborContractAmount,
  getSubcontractorQualificationLabel,
  getSubcontractorSafetyLicenseValidityLabel,
  hasSubcontractorQualification,
  isSubcontractorSafetyLicenseValid,
} from '../../mock/subcontractorManagement.js'

const props = defineProps({
  rows: { type: Array, required: true },
  showProject: Boolean,
})
defineEmits(['unit'])

const keyword = ref('')
const page = ref(1)
const pageSize = ref(10)
const filtered = computed(() => {
  const name = keyword.value.trim().toLowerCase()
  return props.rows.filter(row => !name || String(row.name || '').toLowerCase().includes(name))
})
const pageRows = computed(() => filtered.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value))
const pages = computed(() => Math.max(1, Math.ceil(filtered.value.length / pageSize.value)))

watch(keyword, () => { page.value = 1 })
watch(pageSize, () => { page.value = 1 })
watch(pages, count => { page.value = Math.min(page.value, count) })
</script>

<template>
  <div class="hd-subcontract-ledger">
    <div class="hd-filters hd-subcontract-filters" role="group" aria-label="分包单位筛选">
      <input v-model="keyword" class="hd-button" type="search" placeholder="搜索分包单位" aria-label="分包单位名称">
    </div>
    <div class="hd-table-wrap" role="region" tabindex="0" aria-label="分包单位台账">
      <table class="hd-subcontract-ledger-table">
        <thead><tr>
          <th scope="col">序号</th>
          <th v-if="showProject" scope="col" class="hd-subcontract-project-col">项目名称</th>
          <th scope="col" class="hd-subcontract-unit-col">分包单位名称</th>
          <th scope="col">类型</th>
          <th scope="col">资质证书</th>
          <th scope="col">安全许可证</th>
          <th scope="col">劳务合同金额</th>
          <th scope="col">项目负责人</th>
          <th scope="col">安全管理人员</th>
        </tr></thead>
        <tbody>
          <tr v-for="(row, index) in pageRows" :key="row.id">
            <td>{{ (page - 1) * pageSize + index + 1 }}</td>
            <td v-if="showProject">{{ row.projectName || '—' }}</td>
            <td>
              <button class="hd-text-button" type="button" :data-unit="row.id" @click="$emit('unit', row)">
                {{ row.name || '—' }}
              </button>
            </td>
            <td>{{ row.unitType || '—' }}</td>
            <td>
              <span class="hd-work-state" :class="{ 'is-warning': !hasSubcontractorQualification(row) }">
                {{ getSubcontractorQualificationLabel(row) }}
              </span>
            </td>
            <td>
              <span class="hd-work-state" :class="{ 'is-warning': !isSubcontractorSafetyLicenseValid(row) }">
                {{ getSubcontractorSafetyLicenseValidityLabel(row) }}
              </span>
            </td>
            <td>{{ formatLaborContractAmount(row) }}</td>
            <td>{{ row.projectLeaderContact || '—' }}</td>
            <td>{{ row.safetyManagerContact || '—' }}</td>
          </tr>
        </tbody>
      </table>
      <div v-if="!pageRows.length" class="hd-dialog-empty">
        {{ rows.length ? '当前条件下暂无分包单位' : '暂无通过报审的分包单位' }}
      </div>
    </div>
    <SafetyPager v-if="filtered.length" label="分包单位台账分页"
      :total="filtered.length" :page="page" :page-size="pageSize"
      @update:page="page = $event" @update:page-size="pageSize = $event" />
  </div>
</template>
