<script setup>
import { getInspectionTaskPhotos } from '../../utils/inspectionTaskPhotos.js'
import InspectionPhotoList from '../../components/InspectionPhotoList.vue'
import { areTaskRectificationsVoided, getMobileRectification, getTaskHazardPhotos, getTaskHazardRectification } from '../../composables/useMobileRectification'
import { getInspectionHazard } from '../../mock/inspectionHazardQuery'
import { ElMessage } from 'element-plus'
import InspectionVoidStamp from '../../components/InspectionVoidStamp.vue'
import { getInspectionCopyDetailFields } from '../../composables/useInspectionPersonConfig'
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getMobileInspectionTask } from '../../mock/mobileInspectionTasks'
import { getInspectionTaskCheckGroups, getMajorHazardPatrolDetail } from '../../utils/inspectionTaskDetailData'
import { formatInspectionCategories, normalizeInspectionCategories } from '../../config/inspectionManagement'

const route = useRoute()
const router = useRouter()
const props = defineProps({ task: { type: Object, default: null }, embedded: Boolean })
const taskId = computed(() => props.task?.id || route.params.id)

// ===== 5条任务基本信息 =====
const taskMap = {
  'mt-000': { taskNo:'AQXJ20260730001', taskName:'高处作业安全检查', inspectionCategory:'安全', source:'任务下发', project:'飞行区跑道延长工程', project_id:'p-000', executor:'监理', inspector:'监理', companions:[], deadline:'2026-07-10', inspectionDate:'', status:'未完成', itemCount:10, hazardCount:0, result:'', normalPhotos:[], hazardItems:[] },
  'mt-001': { taskNo:'AQXJ20260728001', taskName:'防台防汛安全检查', inspectionCategory:'安全', source:'任务下发', project:'飞行区跑道延长工程', project_id:'p-000', executor:'监理', inspector:'监理', companions:[], deadline:'2026-07-28', inspectionDate:'', status:'未完成', itemCount:12, hazardCount:0, result:'', normalPhotos:[], hazardItems:[] },
  'mt-002': { taskNo:'AQXJ20260718001', taskName:'临时用电安全检查', inspectionCategory:'安全', source:'任务下发', project:'T3航站楼扩建工程', project_id:'p-001', executor:'监理', inspector:'监理', companions:[], deadline:'2026-07-20', inspectionDate:'2026-07-20', status:'已完成', itemCount:8, hazardCount:2, result:'hazard', normalPhotos:[],
    hazardItems:[
      { desc:'五芯电缆破损，线路未按规范敷设', photos:['📷 隐患照片1'], hasRectify:true, rectifyNo:'ZG202607001', rectifyId:'rec-001', rectifier:'刘工（专职安全员）', rectifyDeadline:'2026-07-30' },
      { desc:'电缆线路沿地明敷未做保护', photos:['📷 隐患照片1'], hasRectify:true, rectifyNo:'ZG202607002', rectifyId:'rec-002', rectifier:'刘工（专职安全员）', rectifyDeadline:'2026-07-30' },
    ] },
  'mt-003': { taskNo:'AQXJ20260721003', taskName:'消防设施安全检查', inspectionCategory:'安全', source:'任务下发', project:'T3航站楼扩建工程', project_id:'p-001', executor:'监理', inspector:'监理', companions:[], deadline:'2026-07-21', inspectionDate:'2026-07-21', status:'已完成', itemCount:12, hazardCount:0, result:'normal', normalPhotos:['📷 巡检照片1','📷 巡检照片2'], hazardItems:[] },
  'mt-004': { taskNo:'ZLXJ20260731004', taskName:'进场材料质量检查', inspectionCategory:'质量', source:'任务下发', project:'新货运站建设工程', executor:'王工', inspector:'王工', companions:[], deadline:'2026-07-31', inspectionDate:'2026-07-31', status:'已完成', itemCount:0, hazardCount:0, result:'normal', normalPhotos:['📷 巡检照片1','📷 巡检照片2'], hazardItems:[] },
  'mt-005': { taskNo:'ZLXJ20260728005', taskName:'关键工序质量检查', inspectionCategory:'质量', source:'系统自建', project:'飞行区跑道延长工程', executor:'王工', inspector:'王工', companions:['吴工'], deadline:'2026-07-28', inspectionDate:'2026-07-28', status:'已完成', itemCount:0, hazardCount:1, result:'hazard', normalPhotos:[],
    hazardItems:[
      { desc:'电缆破损，存在安全隐患', photos:['📷 隐患照片1','📷 隐患照片2'], hasRectify:true, rectifyNo:'ZG202607007', rectifyId:'rec-007', rectifier:'赵工', rectifyDeadline:'2026-08-05' },
    ] },
}
const taskInfo = computed(() => {
  const stored = getMobileInspectionTask(taskId.value)
  const merged = { ...(taskMap[taskId.value] || {}), ...(props.task || {}), ...(stored || {}) }
  return {
    ...merged,
    inspectionCategories: normalizeInspectionCategories(merged.inspectionCategories || merged.inspectionCategory),
    inspectionCategory: formatInspectionCategories(merged.inspectionCategories || merged.inspectionCategory),
    inspectionType: merged.inspectionType || '值班检查',
    companions: Array.isArray(merged.companions) ? merged.companions : [],
    normalPhotos: getInspectionTaskPhotos(merged),
    hazardItems: merged.hazardItems || [],
    deadline: merged.deadline || '',
    inspectionDate: merged.inspectionDate || merged.inspDate || '',
  }
})

// ===== 场景判断 =====
const isPush = computed(() => taskInfo.value.source === '任务下发')
const isSelf = computed(() => taskInfo.value.source === '系统自建')
const isPending = computed(() => taskInfo.value.status === '未完成')
const majorHazardPatrolText = computed(() => getMajorHazardPatrolDetail(taskInfo.value))
const hazardsWithRectifications = computed(() => taskInfo.value.hazardItems.map(hazard => {
  const order = getTaskHazardRectification(hazard) || (hazard.rectifyId ? getInspectionHazard(hazard.rectifyId) : null)
  const recordId = order?.id || hazard.rectifyId || ''
  const deleted = Boolean(order?.deletion)
  const hasRectification = Boolean(hazard.hasRectify || recordId || hazard.rectifyNo)
  const linkable = Boolean(order && recordId && !deleted)
  return { hazard, photos: getTaskHazardPhotos(hazard, order), order, recordId, deleted, hasRectification, linkable }
}))
const categoryTree = computed(() => getInspectionTaskCheckGroups({ ...taskInfo.value, id: taskId.value }))
const inspectionTabs = computed(() => taskInfo.value.inspectionCategories.map((category) => {
  const categories = categoryTree.value.filter((item) => item.inspectionCategory === category)
  return { category, categories, itemCount: categories.reduce((total, item) => total + item.items.length, 0) }
}))
const activeInspectionCategory = ref('')
const activeCategoryTree = computed(() =>
  inspectionTabs.value.find((tab) => tab.category === activeInspectionCategory.value)?.categories || [],
)
const activeId = ref('')
const activeCat = computed(() => activeCategoryTree.value.find(c => c.id === activeId.value))
watch(inspectionTabs, (tabs) => {
  if (!tabs.some((tab) => tab.category === activeInspectionCategory.value)) {
    activeInspectionCategory.value = tabs[0]?.category || ''
  }
}, { immediate: true })
watch(activeInspectionCategory, (category) => {
  const rows = inspectionTabs.value.find((tab) => tab.category === category)?.categories || []
  if (!rows.some((row) => row.id === activeId.value)) activeId.value = rows[0]?.id || ''
}, { immediate: true })
const activeItems = computed(() => activeCat.value?.items || [])

function goBack() {
  if (route.query.from === 'hazard-process' && route.query.sourceId) {
    router.push({ name: 'MajorHazardListDetail', params: { sourceId: route.query.sourceId },
      query: { mode: route.query.mode || 'control', processTab: 'patrol' } })
    return
  }
  if (route.query.from === 'dashboard') {
    router.push('/safety-inspection/dashboard')
    return
  }
  router.push(route.query.from === 'task-dispatch' ? '/safety-inspection/plan' : '/safety-inspection/task')
}
function goRectify(id) {
  if (!id) return
  // 已删除的整改单只保留巡检单结果，不再跳转整改单详情。
  if (!hazardLinkable(id)) {
    ElMessage.warning('该整改单已删除，仅保留巡检单的隐患结果与照片')
    return
  }
  router.push({
    path: `/safety-inspection/hazard/${id}`,
    query: { inspectionTaskId: taskId.value, from: route.query.from },
  })
}
function hazardLinkable(id) {
  const live = getMobileRectification(id)
  if (live) return !live.deletion
  return Boolean(getInspectionHazard(id))
}
</script>

<template>
  <div class="detail-page">
    <div v-if="!embedded" class="detail-head">
      <button class="back-btn" @click="goBack">‹ 返回</button>
      <h3 class="page-title">巡检任务详情</h3>
    </div>

    <!-- ===== 基本信息 ===== -->
    <div class="info-card">
      <div class="info-row"><span class="il">巡检任务单编号</span><span class="iv">{{ taskInfo.taskNo }}</span></div>
      <div class="info-row"><span class="il">任务名称</span><span class="iv">{{ taskInfo.taskName || taskInfo.planName || '-' }}</span></div>
      <div class="info-row"><span class="il">任务来源</span><span class="iv">{{ taskInfo.source }}</span></div>
      <div class="info-row"><span class="il">项目名称</span><span class="iv">{{ taskInfo.project }}</span></div>
      <div class="info-row"><span class="il">登记人</span><span class="iv">{{ taskInfo.executor || '-' }}</span></div>
      <div class="info-row"><span class="il">巡检分类</span><span class="iv">{{ taskInfo.inspectionCategory }}</span></div>
      <div class="info-row"><span class="il">检查类型</span><span class="iv">{{ taskInfo.inspectionType }}</span></div>
      <div class="info-row"><span class="il">危大工程现场巡视</span><span class="iv">{{ majorHazardPatrolText }}</span></div>
      <div v-if="taskInfo.isMajorHazardPatrol === '是'" class="info-row"><span class="il">危大工程名称</span><span class="iv">{{ taskInfo.majorHazardName || '—' }}</span></div>
      <div class="info-row"><span class="il">同行人</span><span class="iv">{{ taskInfo.companions.length ? taskInfo.companions.join('、') : '' }}</span></div>
      <div class="info-row"><span class="il">截止日期</span><span class="iv">{{ taskInfo.deadline }}</span></div>
      <div class="info-row"><span class="il">巡检日期</span><span class="iv">{{ taskInfo.inspectionDate }}</span></div>
      <div class="info-row"><span class="il">状态</span>
        <span class="iv" :style="{color:taskInfo.status==='已完成'?'#34a853':'#f5a623',fontWeight:600}">{{ taskInfo.status }}</span>
      </div>
    </div>

    <!-- ===== 下发任务：检查项按安全 / 质量页签分别查看 ===== -->
    <template v-if="isPush">
      <div class="inspection-tree-wrapper">
        <div class="inspection-type-tabs" role="tablist" aria-label="巡检分类">
          <button
            v-for="tab in inspectionTabs"
            :key="tab.category"
            type="button"
            class="inspection-type-tab"
            :class="{ active: activeInspectionCategory === tab.category }"
            @click="activeInspectionCategory = tab.category"
          >
            {{ tab.category }}（{{ tab.itemCount }}项）
          </button>
        </div>
        <div v-if="activeCategoryTree.length" class="tree-layout">
          <div class="tree-side">
            <button v-for="cat in activeCategoryTree" :key="cat.id" class="tree-node" :class="{ active: activeId === cat.id }" @click="activeId = cat.id">
              <span class="tree-label">{{ cat.label }}</span>
              <span class="tree-badge">{{ cat.items.length }}</span>
            </button>
          </div>
          <div class="content-side">
            <div class="cs-header">{{ activeCat?.label }}（{{ activeItems.length }}项）</div>
            <div v-for="item in activeItems" :key="item.id" class="cs-item">
              <div class="ci-top">
                <span class="ci-label">{{ item.label }}</span>
              </div>
            </div>
            <div v-if="!activeItems.length" class="cs-empty">暂无检查项</div>
          </div>
        </div>
        <div v-else class="cs-empty empty-inspection-tab">该巡检分类尚未配置检查项</div>
      </div>
    </template>

    <!-- ===== 巡检结果 ===== -->
    <div v-if="taskInfo.status === '已完成'" class="result-section">
      <div class="section-title">巡检结果</div>

      <!-- 全部正常 -->
      <div v-if="taskInfo.result === 'normal'" class="result-normal">
        <div class="result-status ok">✓ 全部正常</div>
      </div>
      <div v-if="taskInfo.result === 'hazard'" class="result-status hazard">⚠ 有隐患（{{ taskInfo.hazardItems.length }}项）</div>
      <div class="result-photos">
        <span>巡检照片</span>
        <InspectionPhotoList v-if="taskInfo.normalPhotos.length" :photos="taskInfo.normalPhotos" />
        <span v-else>未上传</span>
      </div>

      <!-- 有隐患 -->
      <div v-if="taskInfo.result === 'hazard'">
        <div v-for="({ hazard: hi, photos, order, recordId, deleted, hasRectification, linkable }, idx) in hazardsWithRectifications" :key="idx" class="hazard-item">
          <div class="hazard-title">隐患 {{ idx + 1 }}</div>
          <div class="hazard-desc">隐患类别：{{ hi.hazardCategory || '安全管理' }}</div>
          <div class="hazard-desc">隐患等级：{{ hi.hazardLevel || '未设置' }}</div>
          <div class="hazard-desc" style="white-space:pre-wrap">整改要求：{{ hi.rectifyRequirement || '未填写' }}</div>
          <div class="hazard-desc" style="white-space:pre-wrap">隐患说明：{{ hi.desc || '未填写' }}</div>
          <div class="result-photos">
            <span>隐患照片</span>
            <InspectionPhotoList :photos="photos" name-prefix="隐患照片" empty-text="未上传" />
          </div>
          <div v-if="hasRectification" class="rectify-mini">
            <span class="rectify-label">整改单</span>
            <a v-if="linkable" class="rectify-link" @click="goRectify(recordId)">{{ hi.rectifyNo || order?.rectifyNo }}</a>
            <span v-else>
              {{ hi.rectifyNo || order?.rectifyNo || '—' }}
              <em v-if="deleted" class="rectify-deleted">已删除</em>
            </span>
            <span v-if="order?.status" class="rectify-meta">{{ order.status }} <InspectionVoidStamp v-if="order.voidRequest?.status === 'pending'" /></span>
            <span v-if="!deleted && (hi.rectifyDeadline || order?.deadline)" class="rectify-meta">· 截止{{ hi.rectifyDeadline || order?.deadline }}</span>
          </div>
          <template v-if="hasRectification && !deleted">
            <div class="hazard-desc">施工单位整改人：{{ order?.rectifier || hi.rectifyPerson || hi.rectifier || '未设置' }}</div>
            <div class="hazard-desc">监理单位复核人：{{ order?.reviewer || hi.reviewPerson || hi.reviewer || '未设置' }}</div>
          </template>
          <template v-if="hi.hasRectify && !deleted">
            <div v-for="field in getInspectionCopyDetailFields(order, hi)" :key="field.key" class="hazard-desc">{{ field.label }}：{{ field.value }}</div>
          </template>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.detail-page { padding:0; }
.detail-head { display:flex; align-items:center; gap:12px; margin-bottom:16px; }
.back-btn { background:none; border:1px solid #ddd; border-radius:6px; padding:4px 12px; font-size:13px; color:#666; cursor:pointer; }
.back-btn:hover { color:#8f0045; border-color:#8f0045; }
.page-title { font-size:18px; font-weight:600; color:#1f2329; margin:0; flex:1; }

/* 基本信息 */
.info-card { background:#fff; border:1px solid #dee2e6; border-radius:8px; overflow:hidden; margin-bottom:20px; display:grid; grid-template-columns:1fr 1fr; }
.info-row { display:flex; min-height:38px; border-bottom:1px solid #f0f0f0; border-right:1px solid #f0f0f0; font-size:13px; line-height:1.6; }
.info-row:nth-child(2n) { border-right:none; }
.il { width:110px; flex-shrink:0; padding:9px 12px; background:#f8f9fa; border-right:1px solid #f0f0f0; color:#868e96; }
.iv { padding:9px 12px; color:#212529; }
.major-hazard-sync { color:#e6a23c; }
.major-hazard-sync.completed { color:#67c23a; }

/* 检查项：安全 / 质量页签 + 左树右项 */
.inspection-tree-wrapper { margin-bottom: 16px; background: #fff; border-radius: 10px; overflow: hidden; box-shadow: 0 1px 4px rgba(0,0,0,0.04); }
.inspection-type-tabs { display: flex; gap: 4px; padding: 10px 14px 0; background: #fafafa; border-bottom: 1px solid #eee; }
.inspection-type-tab { border: none; border-bottom: 2px solid transparent; background: transparent; padding: 0 14px 9px; color: #666; font-size: 13px; cursor: pointer; }
.inspection-type-tab.active { color: #8f0045; border-bottom-color: #8f0045; font-weight: 600; }
.tree-layout { display:flex; gap:0; background:#fff; border-radius:10px; overflow:hidden; box-shadow:0 1px 4px rgba(0,0,0,0.04); min-height:300px; margin-bottom:16px; }
.inspection-tree-wrapper .tree-layout { margin-bottom: 0; box-shadow: none; border-radius: 0; }
.tree-side { width:160px; flex-shrink:0; background:#fafafa; border-right:1px solid #eee; padding:8px 0; }
.tree-node { display:flex; align-items:center; gap:6px; width:100%; padding:10px 16px; border:none; background:none; font-size:13px; color:#666; cursor:pointer; text-align:left; }
.tree-node.active { background:#fceef4; color:#8f0045; font-weight:600; }
.tree-label { flex:1; }
.tree-badge { font-size:11px; min-width:20px; height:20px; border-radius:10px; display:flex; align-items:center; justify-content:center; background:#eee; color:#999; }
.tree-node.active .tree-badge { background:rgba(143,0,69,0.12); color:#8f0045; }
.content-side { flex:1; padding:16px 20px; }
.cs-header { font-size:14px; font-weight:600; color:#1f2329; margin-bottom:12px; padding-bottom:8px; border-bottom:1px solid #eee; }
.cs-item { padding:12px; border-radius:6px; margin-bottom:8px; background:#fafafa; }
.ci-top { display:flex; align-items:center; gap:8px; }
.ci-label { font-size:13px; font-weight:500; color:#1f2329; flex:1; }
.cs-empty { text-align:center; padding:40px 0; color:#999; font-size:13px; }
.empty-inspection-tab { min-height: 120px; display: flex; align-items: center; justify-content: center; }

/* 巡检结果 */
.result-section { background:#fff; border-radius:8px; padding:16px 20px; margin-bottom:16px; }
.section-title { font-size:14px; font-weight:600; color:#1f2329; margin-bottom:12px; padding-left:10px; border-left:3px solid #8f0045; }
.result-status { font-size:13px; font-weight:600; margin-bottom:10px; }
.result-status.ok { color:#34a853; }
.result-status.hazard { color:#e53935; }
.result-field { display:flex; gap:12px; margin:10px 0; font-size:13px; color:#212529; }
.result-field > span:first-child { color:#616975; }
.result-photos { display:flex; align-items:flex-start; gap:12px; margin:10px 0; font-size:13px; color:#616975; }
.result-normal {  }

.hazard-item { padding:10px 0; border-bottom:1px solid #f0f0f0; }
.hazard-item:last-child { border-bottom:none; }
.hazard-title { font-size:13px; font-weight:600; color:#e53935; margin-bottom:4px; }
.hazard-desc { font-size:13px; color:#1f2329; margin-bottom:4px; line-height:1.5; }

.rectify-mini { display:flex; gap:6px; align-items:center; font-size:12px; color:#666; margin-top:4px; padding:6px 8px; background:#fafafa; border-radius:4px; }
.rectify-label { color:#999; flex-shrink:0; }
.rectify-link { color:#e53935; font-weight:600; cursor:pointer; text-decoration:underline; }
.rectify-link:hover { opacity:0.8; }
.rectify-meta { color:#999; }
.rectify-deleted { margin-left:4px; padding:0 5px; border-radius:3px; background:#f0f0f0; color:#999; font-style:normal; font-size:11px; }
</style>
