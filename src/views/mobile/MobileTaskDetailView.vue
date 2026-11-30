<script setup>
import { getInspectionTaskPhotos } from '../../utils/inspectionTaskPhotos.js'
import InspectionPhotoList from '../../components/InspectionPhotoList.vue'
import { areTaskRectificationsVoided, getTaskHazardPhotos, getTaskHazardRectification } from '../../composables/useMobileRectification'
import InspectionVoidStamp from '../../components/InspectionVoidStamp.vue'
import { getInspectionCopyDetailFields } from '../../composables/useInspectionPersonConfig'
import { computed, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getMobileInspectionTask } from '../../mock/mobileInspectionTasks'
import { DEFAULT_INSPECTOR_LABEL } from '../../config/inspectionManagement'
import { formatInspectionCategories, normalizeInspectionCategories } from '../../config/inspectionManagement'
import { checkCategoryTree } from '../../composables/useInspectionPlan'
import { useMobileRouteBase } from '../../composables/useMobileRouteBase'
const route = useRoute()
const router = useRouter()
const { tasksBase, rectifyBase } = useMobileRouteBase()

/** 静态补充详情（列表 seed 字段不全时兜底，避免白屏） */
const taskMap = {
  'mt-001': {
    taskNo: 'AQXJ20260728001',
    taskName: '防台防汛安全检查',
    inspectionCategory: '安全',
    project: '飞行区跑道延长工程',
    executor: '监理',
    source: '任务下发',
    inspector: '监理',
    companions: [],
    deadline: '2026-07-28',
    inspDate: '',
    status: '未完成',
    submittedAt: '',
    result: '',
    normalPhotos: [],
    hazardItems: [],
  },
  'mt-002': {
    taskNo: 'AQXJ20260718001',
    taskName: '临时用电安全检查',
    inspectionCategory: '安全',
    project: 'T3航站楼扩建工程',
    executor: '监理',
    source: '任务下发',
    inspector: '监理',
    companions: [],
    deadline: '2026-07-20',
    inspDate: '2026-07-20',
    status: '已完成',
    submittedAt: '2026-07-19 15:30',
    result: 'hazard',
    normalPhotos: [],
    hazardItems: [
      {
        desc: '五芯电缆破损，线路未按规范敷设',
        photos: ['📷 隐患照片1'],
        hasRectify: true,
        rectifyNo: 'ZG202607001',
        rectifyPerson: '刘工（专职安全员）',
        reviewPerson: DEFAULT_INSPECTOR_LABEL,
        rectifyDeadline: '2026-07-30',
      },
      {
        desc: '电缆线路沿地明敷未做保护',
        photos: ['📷 隐患照片1'],
        hasRectify: true,
        rectifyNo: 'ZG202607002',
        rectifyPerson: '刘工（专职安全员）',
        reviewPerson: DEFAULT_INSPECTOR_LABEL,
        rectifyDeadline: '2026-07-30',
      },
    ],
  },
  'mt-003': {
    taskNo: 'AQXJ20260721003',
    taskName: '消防设施安全检查',
    inspectionCategory: '安全',
    project: 'T3航站楼扩建工程',
    executor: '监理',
    source: '任务下发',
    inspector: '监理',
    companions: [],
    deadline: '2026-07-21',
    inspDate: '2026-07-20',
    status: '已完成',
    submittedAt: '2026-07-20 11:20',
    result: 'normal',
    normalPhotos: ['📷 巡检照片1', '📷 巡检照片2'],
    hazardItems: [],
  },
  'mt-004': {
    taskNo: 'ZLXJ20260731004',
    taskName: '进场材料质量检查',
    source: '系统自建',
    inspectionCategory: '质量',
    project: '新货运站建设工程',
    executor: '当前用户',
    inspector: '当前用户',
    companions: [],
    deadline: '2026-07-31',
    inspDate: '2026-07-31',
    status: '已完成',
    submittedAt: '2026-07-31 10:00',
    result: 'normal',
    normalPhotos: ['📷 巡检照片1'],
    hazardItems: [],
  },
  'mt-005': {
    taskNo: 'ZLXJ20260728005',
    taskName: '关键工序质量检查',
    source: '系统自建',
    inspectionCategory: '质量',
    project: '飞行区跑道延长工程',
    executor: '当前用户',
    inspector: '当前用户',
    companions: ['吴工'],
    deadline: '2026-07-28',
    inspDate: '2026-07-28',
    status: '已完成',
    submittedAt: '2026-07-28 10:30',
    result: 'hazard',
    normalPhotos: [],
    hazardItems: [
      {
        desc: '电缆破损，存在安全隐患',
        photos: ['📷 隐患照片1'],
        hasRectify: true,
        rectifyNo: 'ZG202607003',
        rectifyPerson: '赵工（项目经理）',
        rectifyDeadline: '2026-08-05',
      },
    ],
  },
}

function normalizeTaskDetail(raw) {
  if (!raw) return null
  return {
    taskNo: raw.taskNo || '—',
    taskName: raw.taskName || '巡检任务',
    inspectionCategories: normalizeInspectionCategories(raw.inspectionCategories || raw.inspectionCategory),
    inspectionCategory: formatInspectionCategories(raw.inspectionCategories || raw.inspectionCategory),
    inspectionType: raw.inspectionType || '值班检查',
    project: raw.project || '—',
    executor: raw.executor || '—',
    source: raw.source || '任务下发',
    inspector: raw.inspector || raw.executor || '—',
    companions: Array.isArray(raw.companions) ? raw.companions : [],
    deadline: raw.deadline || '—',
    inspDate: raw.inspectionDate || raw.inspDate || '',
    status: raw.status || '未完成',
    submittedAt: raw.submittedAt || '',
    result: raw.result || '',
    normalPhotos: getInspectionTaskPhotos(raw),
    hazardItems: Array.isArray(raw.hazardItems) ? raw.hazardItems : [],
    checkConfig: Array.isArray(raw.checkConfig) ? raw.checkConfig : [],
    isMajorHazardPatrol: raw.isMajorHazardPatrol || '否',
    majorHazardName: raw.majorHazardName || '',
  }
}

const taskInfo = computed(() => {
  const id = String(route.params.id || '')
  const fromStore = getMobileInspectionTask(id)
  const fromMap = taskMap[id]
  // 优先 store（含刚提交的隐患结果），静态 map 补全缺失字段
  const merged = fromStore || fromMap ? { ...(fromMap || {}), ...(fromStore || {}) } : taskMap['mt-001']
  return normalizeTaskDetail(merged)
})

const isPush = computed(() => taskInfo.value.source === '任务下发')
const hazardCount = computed(() => taskInfo.value.hazardItems.length)
/** 整改单信息兜底：历史/演示单缺字段时从整改单记录补齐。 */
function rectifyInfo(hazard) {
  const live = getTaskHazardRectification(hazard)
  return {
    no: hazard.rectifyNo || live?.rectifyNo || '未设置',
    id: live?.id,
    status: live?.status,
    deleted: Boolean(live?.deletion),
    voidPending: live?.voidRequest?.status === 'pending',
    person: hazard.rectifyPerson || hazard.rectifier || live?.rectifier || '未设置',
    review: hazard.reviewPerson || live?.reviewer || '-',
    deadline: hazard.rectifyDeadline || live?.rectifyDeadline || live?.deadline || '未设置',
  }
}

const hazardCopyFields = hazard => getInspectionCopyDetailFields(getTaskHazardRectification(hazard), hazard)
const allRectificationsVoided = computed(() => areTaskRectificationsVoided(taskInfo.value.hazardItems))
function openRectification(id) {
  router.push({ path: rectifyBase.value + '/' + encodeURIComponent(id), query: { inspectionTaskId: route.params.id } })
}
const rectifyCount = computed(() => taskInfo.value.hazardItems.filter((h) => h.hasRectify).length)
const majorHazardPatrolText = computed(() => {
  if (taskInfo.value.status !== '已完成' && !taskInfo.value.majorHazardLedgerId) return '移动端执行时选择'
  return taskInfo.value.isMajorHazardPatrol === '是' ? '是' : '否'
})

const configuredCheckTree = computed(() => taskInfo.value.checkConfig.map((config) => {
  const category = checkCategoryTree.find((item) => item.id === config.categoryId)
  return category
    ? {
        id: category.id,
        label: category.label,
        inspectionCategory: category.inspectionCategory,
        items: category.items.filter((item) => config.itemIds.includes(item.id)),
      }
    : null
}).filter(Boolean))
const inspectionCheckTabs = computed(() => taskInfo.value.inspectionCategories.map((category) => {
  const categories = configuredCheckTree.value.filter((item) => item.inspectionCategory === category)
  return { category, categories, itemCount: categories.reduce((total, item) => total + item.items.length, 0) }
}))
const activeInspectionCategory = ref('')
const activeCheckCategoryId = ref('')
const activeCheckCategories = computed(() =>
  inspectionCheckTabs.value.find((tab) => tab.category === activeInspectionCategory.value)?.categories || [],
)
const activeCheckCategory = computed(() =>
  activeCheckCategories.value.find((category) => category.id === activeCheckCategoryId.value),
)
watch(inspectionCheckTabs, (tabs) => {
  if (!tabs.some((tab) => tab.category === activeInspectionCategory.value)) {
    activeInspectionCategory.value = tabs[0]?.category || ''
  }
}, { immediate: true })
watch(activeCheckCategories, (categories) => {
  if (!categories.some((category) => category.id === activeCheckCategoryId.value)) {
    activeCheckCategoryId.value = categories[0]?.id || ''
  }
}, { immediate: true })

function goBack() {
  // 从危大工程过程管控跳转而来：返回上一页（过程管控）
  if (route.query.from === 'hazard-process') {
    router.back()
    return
  }
  router.push(tasksBase.value)
}
</script>

<template>
  <div class="mp">
    <header class="mh">
      <button class="mb" @click="goBack">‹</button>
      <h1 class="mt">巡检任务详情</h1>
      <span v-if="taskInfo.status === '已完成'" style="color: #34a853; font-size: 13px; font-weight: 600">✓ 已完成</span>
      <span v-else style="color: #f5a623; font-size: 13px; font-weight: 600">未完成</span>
    </header>

    <div v-if="taskInfo.status !== '已完成'" class="task-bar">
      <div class="task-bar-name">{{ taskInfo.taskNo }}</div>
      <div style="font-size: 13px; font-weight: 500; color: #1f2329; margin-bottom: 2px">{{ taskInfo.taskName }}</div>
      <div class="task-bar-info">
        <span>{{ taskInfo.project }}</span>
        <span class="src-tag" :style="{ background: isPush ? '#e8f0fe' : '#fceef4', color: isPush ? '#4285f4' : '#8f0045' }">{{ taskInfo.source }}</span>
      </div>
    </div>

    <div class="sc-card">
      <div class="sc-title">巡检信息</div>
      <div class="sc-row"><span class="sc-lbl">巡检任务单编号</span><span>{{ taskInfo.taskNo }}</span></div>
      <div class="sc-row"><span class="sc-lbl">任务名称</span><span>{{ taskInfo.taskName }}</span></div>
      <div class="sc-row"><span class="sc-lbl">任务来源</span><span>{{ taskInfo.source }}</span></div>
      <div class="sc-row"><span class="sc-lbl">项目名称</span><span>{{ taskInfo.project }}</span></div>
      <div class="sc-row"><span class="sc-lbl">登记人</span><span>{{ taskInfo.executor || '-' }}</span></div>
      <div class="sc-row"><span class="sc-lbl">巡检分类</span><span>{{ taskInfo.inspectionCategory }}</span></div>
      <div class="sc-row"><span class="sc-lbl">检查类型</span><span>{{ taskInfo.inspectionType }}</span></div>
      <div class="sc-row"><span class="sc-lbl">危大工程现场巡视</span><span>{{ majorHazardPatrolText }}</span></div>
      <div v-if="taskInfo.isMajorHazardPatrol === '是'" class="sc-row"><span class="sc-lbl">危大工程名称</span><span>{{ taskInfo.majorHazardName || '—' }}</span></div>
            <div class="sc-row"><span class="sc-lbl">同行人</span><span>{{ taskInfo.companions.length ? taskInfo.companions.join('、') : '' }}</span></div>
      <div class="sc-row"><span class="sc-lbl">截止日期</span><span>{{ taskInfo.deadline }}</span></div>
      <div class="sc-row"><span class="sc-lbl">巡检日期</span><span>{{ taskInfo.inspDate }}</span></div>
      <div class="sc-row"><span class="sc-lbl">状态</span><span :style="{ color: taskInfo.status === '已完成' ? '#34a853' : '#f5a623', fontWeight: 600 }">{{ taskInfo.status }}</span></div>
    </div>

    <div v-if="configuredCheckTree.length" class="sc-card">
      <div class="sc-title">检查项</div>
      <div class="mobile-detail-type-tabs" role="tablist" aria-label="巡检分类">
        <button
          v-for="tab in inspectionCheckTabs"
          :key="tab.category"
          type="button"
          class="mobile-detail-type-tab"
          :class="{ active: activeInspectionCategory === tab.category }"
          @click="activeInspectionCategory = tab.category"
        >
          {{ tab.category }}（{{ tab.itemCount }}项）
        </button>
      </div>
      <div v-if="activeCheckCategories.length" class="mobile-detail-check-layout">
        <div class="mobile-detail-check-side">
          <button
            v-for="category in activeCheckCategories"
            :key="category.id"
            type="button"
            class="mobile-detail-check-category"
            :class="{ active: activeCheckCategoryId === category.id }"
            @click="activeCheckCategoryId = category.id"
          >
            <span>{{ category.label }}</span><b>{{ category.items.length }}</b>
          </button>
        </div>
        <div class="mobile-detail-check-content">
          <div class="mobile-detail-check-heading">{{ activeCheckCategory?.label || '检查项' }}（{{ activeCheckCategory?.items?.length || 0 }}项）</div>
          <div v-for="(item, index) in activeCheckCategory?.items || []" :key="item.id" class="mobile-detail-check-item">
            {{ index + 1 }}. {{ item.label }}
          </div>
        </div>
      </div>
      <div v-else class="mobile-detail-check-empty">该巡检分类尚未配置检查项</div>
    </div>

    <div v-if="taskInfo.status === '已完成'" class="sc-card">
      <div class="sc-title">巡检结果</div>
      <div class="sc-row">
        <span class="sc-lbl">结果</span>
        <span :style="{ color: taskInfo.result === 'hazard' ? '#e53935' : '#34a853', fontWeight: 600 }">
          {{ taskInfo.result === 'hazard' ? `⚠ 有隐患（${hazardCount}项）` : taskInfo.result === 'normal' ? '✓ 全部正常' : '—' }}
        </span>
      </div>
      <div class="sc-row">
        <span class="sc-lbl">巡检照片</span>
        <InspectionPhotoList v-if="taskInfo.normalPhotos.length" :photos="taskInfo.normalPhotos" />
        <span v-else>未上传</span>
      </div>
    </div>

    <div v-if="taskInfo.result === 'hazard'" class="hazard-area">
      <div class="sc-card" style="margin: 0 0 10px">
        <div class="sc-title">隐患清单</div>
      </div>
      <div v-for="(hi, i) in taskInfo.hazardItems" :key="i" class="hazard-card">
        <div class="hazard-header">⚠ 隐患 {{ i + 1 }}</div>
        <div class="sc-row"><span class="sc-lbl">隐患类别</span><span>{{ hi.hazardCategory || '安全管理' }}</span></div>
        <div class="sc-row"><span class="sc-lbl">隐患等级</span><span>{{ hi.hazardLevel || '未设置' }}</span></div>
        <div class="sc-row"><span class="sc-lbl">整改要求</span><span style="white-space:pre-wrap">{{ hi.rectifyRequirement || '未填写' }}</span></div>
        <div class="sc-row"><span class="sc-lbl">隐患说明</span><span>{{ hi.desc }}</span></div>
        <div class="sc-row">
          <span class="sc-lbl">隐患照片</span>
          <InspectionPhotoList :photos="getTaskHazardPhotos(hi)" name-prefix="隐患照片" empty-text="未上传" />
        </div>
        <div v-if="!rectifyInfo(hi).deleted && (hi.hasRectify || hi.rectifyNo || hi.rectifyId)" class="rectify-card">
          <div class="rectify-title">📋 整改单</div>
          <div class="sc-row">
            <span class="sc-lbl">整改单编号</span>
            <button v-if="rectifyInfo(hi).id" type="button" class="rectify-no rectify-no-link" @click="openRectification(rectifyInfo(hi).id)">{{ rectifyInfo(hi).no }}</button>
            <span v-else class="rectify-no">{{ rectifyInfo(hi).no }}</span>
          </div>
          <div v-if="rectifyInfo(hi).status" class="sc-row"><span class="sc-lbl">整改单状态</span><span>{{ rectifyInfo(hi).status }} <InspectionVoidStamp v-if="rectifyInfo(hi).voidPending" /></span></div>
          <div class="sc-row"><span class="sc-lbl">施工单位整改人</span><span>{{ rectifyInfo(hi).person }}</span></div>
          <div class="sc-row"><span class="sc-lbl">监理单位复核人</span><span>{{ rectifyInfo(hi).review }}</span></div>
          <div v-for="field in hazardCopyFields(hi)" :key="field.key" class="sc-row">
            <span class="sc-lbl">{{ field.label }}</span><span>{{ field.value }}</span>
          </div>
          <div class="sc-row"><span class="sc-lbl">整改截止日期</span><span>{{ rectifyInfo(hi).deadline }}</span></div>
        </div>
      </div>
    </div>

    <div class="bottom-bar">
      <div v-if="taskInfo.status === '已完成' && taskInfo.result === 'hazard'" class="bottom-info warn">
        ⚠ 已发现 {{ hazardCount }} 项隐患<template v-if="!allRectificationsVoided">，已下发 {{ rectifyCount }} 份整改单</template>
      </div>
      <div v-else-if="taskInfo.status === '已完成'" class="bottom-info ok">✓ 全部正常，无需整改</div>
      <div v-else class="bottom-info" style="color: #f5a623; font-weight: 500; text-align: center">未完成，请先完成巡检</div>
    </div>
  </div>
</template>

<style scoped>
.mp { width:100%; max-width:402px; margin:0 auto; min-height:100vh; background:#f5f5f5; font-family:'PingFang SC',-apple-system,sans-serif; padding-bottom:env(safe-area-inset-bottom,0); }
.mh { display:flex; align-items:center; padding:12px 16px; background:#8f0045; color:#fff; position:sticky; top:0; z-index:10; }
.mb { background:none; border:none; color:#fff; font-size:28px; padding:0 4px 0 0; line-height:1; cursor:pointer; }
.mt { flex:1; font-size:18px; font-weight:600; margin:0; }

.task-bar { background:#fff; padding:12px 16px; border-bottom:1px solid #eee; }
.task-bar-name { font-size:15px; font-weight:600; color:#1f2329; margin-bottom:2px; }
.task-bar-info { display:flex; gap:8px; font-size:12px; color:#999; flex-wrap:wrap; align-items:center; margin-top:4px; }
.src-tag { font-size:11px; padding:1px 5px; border-radius:3px; }

.sc-card { background:#fff; border-radius:10px; padding:14px; box-shadow:0 1px 3px rgba(0,0,0,0.04); margin:12px 16px; }
.sc-title { font-size:13px; font-weight:600; color:#1f2329; margin-bottom:8px; padding-left:8px; border-left:3px solid #8f0045; }
.sc-row { display:flex; gap:6px; font-size:13px; line-height:1.6; margin-bottom:3px; }
.sc-row:last-child { margin-bottom:0; }
.sc-lbl { color:#999; flex-shrink:0; width:72px; }
.rectify-card .sc-lbl { width:96px; }
.sync-completed { color:#34a853; font-weight:500; }

/* 检查项：安全 / 质量页签内展示具体检查分类。 */
.mobile-detail-type-tabs { display:flex; gap:4px; margin:0 -14px 10px; padding:0 14px 8px; border-bottom:1px solid #eee; }
.mobile-detail-type-tab { border:none; border-bottom:2px solid transparent; background:transparent; padding:0 8px 6px; color:#666; font-size:12px; cursor:pointer; }
.mobile-detail-type-tab.active { color:#8f0045; border-bottom-color:#8f0045; font-weight:600; }
.mobile-detail-check-layout { display:flex; min-height:120px; border:1px solid #eee; border-radius:8px; overflow:hidden; }
.mobile-detail-check-side { width:92px; flex-shrink:0; background:#fafafa; border-right:1px solid #eee; padding:4px 0; }
.mobile-detail-check-category { display:flex; align-items:center; gap:4px; width:100%; border:none; border-left:3px solid transparent; background:transparent; padding:9px 6px; color:#666; font-size:11px; line-height:1.35; text-align:left; cursor:pointer; }
.mobile-detail-check-category span { flex:1; min-width:0; word-break:break-all; }
.mobile-detail-check-category b { font-size:10px; color:#999; }
.mobile-detail-check-category.active { border-left-color:#8f0045; color:#8f0045; background:#fceef4; font-weight:600; }
.mobile-detail-check-content { flex:1; min-width:0; padding:10px; }
.mobile-detail-check-heading { font-size:12px; font-weight:600; color:#333; margin-bottom:7px; padding-bottom:7px; border-bottom:1px solid #eee; }
.mobile-detail-check-item { font-size:12px; line-height:1.55; color:#555; padding:5px 0; }
.mobile-detail-check-empty { min-height:96px; display:flex; align-items:center; justify-content:center; color:#999; font-size:12px; }

.hazard-area { margin:0 16px 12px; }
.hazard-card { background:#fff; border-radius:10px; padding:14px; margin-bottom:10px; box-shadow:0 1px 3px rgba(0,0,0,0.04); }
.hazard-header { font-size:13px; font-weight:600; color:#e53935; margin-bottom:8px; }
.rectify-card { margin-top:10px; padding:10px; background:#fafafa; border-radius:8px; border:1px solid #eee; }
.rectify-title { font-size:12px; font-weight:600; color:#8f0045; margin-bottom:6px; }
.rectify-no { color:#8f0045; font-weight:600; }
.rectify-no-link { padding:0; border:0; background:none; font:inherit; text-decoration:underline; cursor:pointer; }

.bottom-bar { padding:12px 16px 24px; }
.bottom-info { font-size:13px; text-align:center; padding:10px; border-radius:8px; }
.bottom-info.warn { background:#fff3e0; color:#e67e22; }
.bottom-info.ok { background:#e8f5e9; color:#34a853; }
</style>
