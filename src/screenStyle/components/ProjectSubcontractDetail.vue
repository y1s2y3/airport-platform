<script setup>
import { computed } from 'vue'
import ProjectAttachmentLinks from './ProjectAttachmentLinks.vue'
import { formatLaborContractAmount, formatSafetyLicenseExpiry } from '../../mock/subcontractorManagement.js'
import { asAttachList } from '../../constants/attachmentUpload.js'

const props = defineProps({
  unit: { type: Object, required: true },
})

function attachOf(fileName, fileUrl) {
  return asAttachList({ name: fileName || '', url: fileUrl || '' })
}

const orgStructureFiles = computed(() => {
  const chart = props.unit.orgStructureChart
  if (chart && Array.isArray(chart.files) && chart.files.length) return asAttachList(chart.files)
  return asAttachList(chart)
})
const safetyLicenseFiles = computed(() => attachOf(props.unit.safetyLicense?.fileName, props.unit.safetyLicense?.fileUrl))
const laborContractFiles = computed(() => attachOf(props.unit.laborContract?.fileName, props.unit.laborContract?.fileUrl))
const qualifications = computed(() => (props.unit.qualifications || []).map((row, index) => ({
  id: `${row.certNo || 'cert'}-${index}`,
  certNo: row.certNo,
  files: attachOf(row.fileName, row.fileUrl),
})))
</script>

<template>
  <div class="hd-sub-detail">
    <section class="hd-sub-section">
      <h3 class="hd-section-title">报审信息</h3>
      <dl class="hd-sub-fields">
        <div><dt>报审编号</dt><dd>{{ unit.id || '—' }}</dd><dt>状态</dt>
          <dd><span v-if="unit.status" class="hd-work-state">{{ unit.status }}</span><span v-else>—</span></dd></div>
        <div><dt>分包单位名称</dt><dd>{{ unit.name || '—' }}</dd><dt>类型</dt><dd>{{ unit.unitType || '—' }}</dd></div>
        <div><dt>所属项目</dt><dd class="is-wide">{{ unit.projectName || '—' }}</dd></div>
        <div><dt>提交人</dt><dd>{{ unit.submitter || '—' }}</dd><dt>提交时间</dt><dd>{{ unit.submitTime || '—' }}</dd></div>
        <div><dt>项目负责人姓名及电话</dt><dd>{{ unit.projectLeaderContact || '—' }}</dd>
          <dt>安全管理人员姓名及电话</dt><dd>{{ unit.safetyManagerContact || '—' }}</dd></div>
        <div><dt>分包组织架构说明</dt><dd class="is-wide is-multiline">{{ unit.orgStructureDesc || '—' }}</dd></div>
        <div><dt>组织架构图</dt><dd class="is-wide"><ProjectAttachmentLinks :files="orgStructureFiles" /></dd></div>
        <div><dt>备注</dt><dd class="is-wide is-multiline">{{ unit.remark || '—' }}</dd></div>
      </dl>
    </section>

    <section class="hd-sub-section">
      <h3 class="hd-section-title">资质证书</h3>
      <div class="hd-table-wrap hd-sub-table-wrap" role="region" tabindex="0" aria-label="资质证书">
        <table v-if="qualifications.length">
          <thead><tr><th scope="col">序号</th><th scope="col">证书编号</th><th scope="col">附件</th></tr></thead>
          <tbody>
            <tr v-for="(row, index) in qualifications" :key="row.id">
              <td>{{ index + 1 }}</td>
              <td>{{ row.certNo || '—' }}</td>
              <td><ProjectAttachmentLinks :files="row.files" /></td>
            </tr>
          </tbody>
        </table>
        <div v-else class="hd-sub-empty-text">暂无资质证书</div>
      </div>
    </section>

    <section class="hd-sub-section">
      <h3 class="hd-section-title">安全许可证</h3>
      <dl class="hd-sub-fields">
        <div><dt>许可证编号</dt><dd>{{ unit.safetyLicense?.licenseNo || '—' }}</dd>
          <dt>有效期</dt><dd>{{ formatSafetyLicenseExpiry(unit.safetyLicense) || '—' }}</dd></div>
        <div><dt>许可证附件</dt><dd class="is-wide"><ProjectAttachmentLinks :files="safetyLicenseFiles" /></dd></div>
      </dl>
    </section>

    <section class="hd-sub-section">
      <h3 class="hd-section-title">劳务合同</h3>
      <dl class="hd-sub-fields">
        <div><dt>合同编号</dt><dd>{{ unit.laborContract?.contractNo || '—' }}</dd>
          <dt>金额</dt><dd>{{ formatLaborContractAmount(unit) }}</dd></div>
        <div><dt>合同附件</dt><dd class="is-wide"><ProjectAttachmentLinks :files="laborContractFiles" /></dd></div>
      </dl>
    </section>
  </div>
</template>
