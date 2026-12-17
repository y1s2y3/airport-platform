<script setup>
/**
 * 数字周报 · 切页 ② COC调度统计
 * 指标卡（调度会议 / 覆盖项目 / 任务单·提示函 / 处罚单 / 调度隐患）+ 每日施工作业上报率排行
 * + 调度隐患整改状态环 + 逾期未整改清单；指标卡与清单均支持弹窗查看明细
 * 口径：仅统计在建项目（8 个）；数据：src/mock/weeklyScreen.js
 */
import { computed, ref } from 'vue'
import WsChart from './WsChart.vue'
import { COC_BRIEF, COC_STATS, COC_STATUS_COLORS, SCREEN_PROJECTS } from '../../../mock/weeklyScreen'
import { CHART_TEXT_STYLE, WS } from './palette'

const props = defineProps({
  windowKey: { type: String, default: 'week' },
  typeFilter: { type: String, default: 'all' },
})

const rawStats = computed(() => COC_STATS[props.windowKey] || COC_STATS.week)
const view = ref('brief')
const brief = computed(() => COC_BRIEF[props.windowKey] || COC_BRIEF.week)

/** 导出 Word（Word 兼容 HTML，.doc 可直接用 Word 打开编辑） */
function exportBriefWord() {
  const b = brief.value
  const esc = (v) => String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  const tables = b.hazards
    .map((sec) => {
      const head = sec.columns.map((c) => `<th>${esc(c.label)}</th>`).join('')
      const body = sec.rows
        .map((row) => `<tr>${sec.columns.map((c) => `<td>${esc(row[c.prop])}</td>`).join('')}</tr>`)
        .join('')
      return `<h3>${esc(sec.title)}</h3><p>${esc(sec.summary)}</p><table border="1" cellspacing="0" cellpadding="6"><tr>${head}</tr>${body}</table>`
    })
    .join('')
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(b.title)}</title>
${'<' + 'style>'}body{font-family:'宋体';font-size:11pt;line-height:1.7}h1{font-family:'黑体';font-size:18pt;text-align:center}h2{font-family:'黑体';font-size:14pt;margin:14pt 0 6pt}h3{font-family:'黑体';font-size:12pt;margin:10pt 0 4pt}table{border-collapse:collapse;width:100%;font-size:10pt}th{background:#f2f2f2}td,th{border:1px solid #999;padding:4pt 6pt}${'</' + 'style>'}</head><body>
<h1>${esc(b.title)}</h1><p style="text-align:center">（${esc(b.dateText)}）</p><p>${esc(b.intro)}</p>
<h2>一、值班到岗</h2>${b.duty.map((t) => `<p>${esc(t)}</p>`).join('')}
<h2>二、危险作业</h2>${b.danger.map((t) => `<p>${esc(t)}</p>`).join('')}
<h2>三、隐患闭环</h2>${tables}
<h2>四、要求与提示</h2>${b.notes.map((t, i) => `<p>${i + 1}. ${esc(t)}</p>`).join('')}
</body></html>`
  const blob = new Blob(['\ufeff', html], { type: 'application/msword;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `COC调度会简报_${b.dateText.replace(/[^0-9]/g, '')}.doc`
  a.click()
  URL.revokeObjectURL(url)
}

/** ② 页不做安全/质量拆分（筛选只在③ 安质隐患统计页） */
const stats = computed(() => rawStats.value)

const isWeek = computed(() => props.windowKey === 'week')

const totalReport = computed(() => {
  const list = stats.value.report
  return {
    reported: list.reduce((sum, r) => sum + r.reported, 0),
    total: list.reduce((sum, r) => sum + r.total, 0),
  }
})
const overallRate = computed(() => (totalReport.value.reported / totalReport.value.total) * 100)

const penaltySub = computed(() => {
  const rows = stats.value.detail.penalties || []
  const count = (name) => rows.filter((r) => r.status === name).length
  return `已关闭 ${count('已关闭')}、处理中 ${count('处理中')}、待验收 ${count('待验收')}`
})

const kpis = computed(() => {
  const s = stats.value
  const pending = s.status.find((x) => x.name === '待整改')?.value || 0
  const acceptance = s.status.find((x) => x.name === '待验收')?.value || 0
  const closed = s.status.find((x) => x.name === '已关闭')?.value || 0
  return [
    {
      key: 'meetings',
      label: '调度会议次数',
      value: s.meetings,
      unit: '场',
      sub: isWeek.value ? `会议记录 ${s.meetings} 场（演示补值）` : `11 月 ${s.meetings} 场（演示补值）`,
    },
    { key: 'coverage', label: '调度覆盖项目', value: s.coverage, unit: '个', sub: `窗口内被调度项目 ${s.coverage} 个` },
    {
      key: 'docs',
      label: '任务单 / 提示函',
      value: `${s.taskOrders} / ${s.notices}`,
      unit: '份',
      sub: `任务单 ${s.taskOrders}、提示函 ${s.notices}`,
    },
    {
      key: 'penalties',
      label: '下发处罚单',
      value: s.penalties,
      unit: '份',
      sub: penaltySub.value || '按后台状态汇总',
    },
    {
      key: 'hazards',
      label: '调度发现隐患',
      value: s.hazards,
      unit: '条',
      sub: `待整改 ${pending}、待验收 ${acceptance}、已关闭 ${closed}`,
    },
  ]
})


const statusTotal = computed(() => stats.value.status.reduce((sum, item) => sum + item.value, 0))
const closedRate = computed(() => {
  const s = stats.value
  const closed = s.status.find((item) => item.name === '已关闭')?.value || 0
  return s.hazards ? ((closed / s.hazards) * 100).toFixed(1) : '0.0'
})
function pctOf(value) {
  const total = statusTotal.value
  return total ? Math.round((value / total) * 100) : 0
}
function statusColor(name) {
  return COC_STATUS_COLORS[name] || '#98A2B3'
}

/* ---------------- 排行榜 ---------------- */
const rankOption = computed(() => {
  const rows = stats.value.report.slice().sort((a, b) => b.reported / b.total - a.reported / a.total)
  const names = rows.map((r) => r.project).reverse()
  const rates = rows.map((r) => Number(((r.reported / r.total) * 100).toFixed(1))).reverse()
  const labels = rows.map((r) => `${r.reported}/${r.total} · ${((r.reported / r.total) * 100).toFixed(0)}%`).reverse()
  return {
    textStyle: { fontFamily: 'Microsoft YaHei, SimSun, sans-serif', color: WS.text },
    grid: { left: 8, right: 92, top: 18, bottom: 4, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: {
      type: 'value',
      max: 100,
      splitLine: { lineStyle: { color: WS.grid } },
      axisLabel: { fontSize: 10, color: WS.muted, formatter: '{value}%' },
    },
    yAxis: {
      type: 'category',
      data: names,
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { fontSize: 12, color: WS.text },
    },
    series: [
      {
        type: 'bar',
        data: rates.map((v, i) => {
          const rank = rates.length - 1 - i
          return {
            value: v,
            itemStyle: {
              color: rank === 0 ? WS.primaryDark : rank <= 2 ? WS.primary : rank <= 5 ? WS.secondary : WS.light,
              borderRadius: [0, 3, 3, 0],
            },
          }
        }),
        barMaxWidth: 22,
        label: {
          show: true,
          position: 'right',
          fontSize: 11,
          color: WS.muted,
          formatter: (p) => labels[p.dataIndex],
        },
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { color: WS.secondary, type: 'dashed', width: 1.2 },
          label: {
            formatter: `整体 ${overallRate.value.toFixed(1)}%`,
            fontSize: 10,
            color: WS.secondary,
            position: 'insideEndTop',
            rotate: 0,
          },
          data: [{ xAxis: Number(overallRate.value.toFixed(1)) }],
        },
      },
    ],
  }
})

/* ---------------- 隐患状态环 ---------------- */
const donutOption = computed(() => {
  const list = stats.value.status
  const total = list.reduce((sum, item) => sum + item.value, 0)
  return {
    textStyle: { fontFamily: 'Microsoft YaHei, SimSun, sans-serif', color: WS.text },
    tooltip: { trigger: 'item', formatter: '{b}：{c} 条（{d}%）' },
    series: [
      {
        type: 'pie',
        radius: ['56%', '78%'],
        center: ['50%', '50%'],
        avoidLabelOverlap: true,
        itemStyle: { borderColor: '#fff', borderWidth: 3, borderRadius: 4 },
        label: { show: false },
        labelLine: { show: false },
        emphasis: { scale: true, scaleSize: 4 },
        data: list.map((item) => ({ name: item.name, value: item.value, itemStyle: { color: COC_STATUS_COLORS[item.name] } })),
      },
    ],
    graphic: [
      {
        type: 'text',
        left: 'center',
        top: '34%',
        style: { text: String(total), fontSize: 17, fontWeight: 600, fill: '#1a1f2b', textAlign: 'center' },
      },
      {
        type: 'text',
        left: 'center',
        top: '52%',
        style: { text: '条隐患', fontSize: 11, fill: '#98a2b3', textAlign: 'center' },
      },
    ],
  }
})

/* ---------------- 明细弹窗 ---------------- */
const dialogVisible = ref(false)
const dialogKind = ref('hazards')

const detailConfig = computed(() => {
  const s = stats.value
  const d = s.detail
  const projects = SCREEN_PROJECTS.map((project, i) => ({
    project,
    times: [3, 3, 2, 2, 1, 1, 1, 1][i] || 1,
    lastDate: s.meetingDates[i % s.meetingDates.length],
    covered: '已覆盖',
  }))
  return {
    meetings: {
      title: '调度会议记录',
      width: '820px',
      columns: [
        { prop: 'no', label: '会议编号', width: 110 },
        { prop: 'date', label: '日期', width: 90 },
        { prop: 'weekday', label: '星期', width: 70 },
        { prop: 'time', label: '时段', width: 120 },
        { prop: 'host', label: '主持单位', minWidth: 150 },
        { prop: 'projectCount', label: '覆盖项目', width: 90, align: 'center' },
        { prop: 'topic', label: '议题', minWidth: 160 },
        { prop: 'minutes', label: '纪要', width: 80, align: 'center' },
      ],
      rows: d.meetings,
    },
    coverage: {
      title: '调度覆盖项目',
      width: '720px',
      columns: [
        { prop: 'project', label: '项目', minWidth: 150 },
        { prop: 'times', label: '被调度次数', width: 110, align: 'center' },
        { prop: 'lastDate', label: '最近调度', width: 110, align: 'center' },
        { prop: 'covered', label: '覆盖状态', width: 100, align: 'center' },
      ],
      rows: projects,
    },
    docs: {
      title: '任务单 / 提示函',
      width: '1240px',
      tabs: [
        {
          label: `任务单（${s.taskOrders}）`,
          columns: [
            { prop: 'no', label: '任务单号', width: 145 },
            { prop: 'project', label: '项目', minWidth: 190, showOverflowTooltip: true },
            { prop: 'workType', label: '工作类型', width: 110, align: 'center' },
            { prop: 'content', label: '任务内容', minWidth: 260, showOverflowTooltip: true },
            { prop: 'owner', label: '执行人', width: 100 },
            { prop: 'deadline', label: '完成时限', width: 110, align: 'center' },
            { prop: 'status', label: '状态', width: 96, align: 'center' },
            { prop: 'issuedAt', label: '下发时间', width: 160 },
          ],
          rows: d.taskOrders,
        },
        {
          label: `提示函（${s.notices}）`,
          columns: [
            { prop: 'no', label: '提示函号', width: 145 },
            { prop: 'project', label: '项目', minWidth: 190, showOverflowTooltip: true },
            { prop: 'content', label: '提示内容', minWidth: 260, showOverflowTooltip: true },
            { prop: 'assignee', label: '指派人', width: 100 },
            { prop: 'deadline', label: '完成时限', width: 110, align: 'center' },
            { prop: 'status', label: '状态', width: 96, align: 'center' },
            { prop: 'issuedAt', label: '下发时间', width: 160 },
          ],
          rows: d.notices,
        },
      ],
    },
    penalties: {
      title: '下发处罚单',
      width: '1320px',
      columns: [
        { prop: 'no', label: '处罚单号', width: 145 },
        { prop: 'project', label: '项目', minWidth: 190, showOverflowTooltip: true },
        { prop: 'unit', label: '责任单位', minWidth: 200, showOverflowTooltip: true },
        { prop: 'content', label: '处罚事由', minWidth: 280, showOverflowTooltip: true },
        { prop: 'recipient', label: '受罚人', width: 100 },
        { prop: 'status', label: '状态', width: 96, align: 'center' },
        { prop: 'issuedAt', label: '下发时间', width: 160 },
      ],
      rows: d.penalties,
    },
    hazards: {
      title: '调度发现隐患',
      width: '1280px',
      columns: [
        { prop: 'no', label: '隐患编号', width: 150 },
        { prop: 'project', label: '项目', minWidth: 190, showOverflowTooltip: true },
        { prop: 'title', label: '隐患描述', minWidth: 260, showOverflowTooltip: true },
        { prop: 'level', label: '等级', width: 80, align: 'center' },
        { prop: 'rectifier', label: '整改人', width: 100 },
        { prop: 'status', label: '整改状态', width: 100, align: 'center' },
        { prop: 'deadline', label: '整改期限', width: 110, align: 'center' },
        { prop: 'foundAt', label: '登记时间', width: 160 },
      ],
      rows: d.hazards,
    },
  }
})

const dialogConfig = computed(() => detailConfig.value[dialogKind.value] || detailConfig.value.hazards)
const dialogTab = ref(0)

function openDetail(kind) {
  dialogKind.value = kind
  dialogTab.value = 0
  dialogVisible.value = true
}

const reportDialogVisible = ref(false)
const overdueDialogVisible = ref(false)

function reportDetailRows(project) {
  return (stats.value.detail.reportDetail[project] || []).map((item) => ({ ...item }))
}

const reportDialog = ref({ visible: false, project: '', rows: [] })
function openProjectReport(project) {
  reportDialog.value = { visible: true, project, rows: reportDetailRows(project) }
}

const statusTagType = {
  待整改: 'danger',
  待验收: 'warning',
  待复查: 'info',
  已关闭: 'success',
}
</script>

<template>
  <div class="ws-page">
    <div class="brief-bar">
      <div class="ws-seg" role="tablist" aria-label="视图">
        <button type="button" role="tab" :aria-selected="view === 'brief'" :class="{ active: view === 'brief' }" @click="view = 'brief'">简报视图</button>
        <button type="button" role="tab" :aria-selected="view === 'board'" :class="{ active: view === 'board' }" @click="view = 'board'">看板视图</button>
      </div>
      <div class="brief-actions">
        <el-button size="small" type="primary" @click="exportBriefWord">导出 Word</el-button>
        <el-button size="small" @click="printBrief">打印 / 另存 PDF</el-button>
      </div>
    </div>

    <div v-if="view === 'brief'" class="brief-doc">
      <h1 class="brief-title">{{ brief.title }}</h1>
      <p class="brief-date">（{{ brief.dateText }}）</p>
      <p class="brief-p">{{ brief.intro }}</p>
      <h2 class="brief-h2">一、值班到岗</h2>
      <p v-for="(t, i) in brief.duty" :key="i" class="brief-p">{{ t }}</p>
      <h2 class="brief-h2">二、危险作业</h2>
      <p v-for="(t, i) in brief.danger" :key="i" class="brief-p">{{ t }}</p>
      <h2 class="brief-h2">三、隐患闭环</h2>
      <template v-for="sec in brief.hazards" :key="sec.key">
        <h3 class="brief-h3">{{ sec.title }}</h3>
        <p class="brief-p">{{ sec.summary }}</p>
        <el-table :data="sec.rows" border size="small" class="brief-table">
          <el-table-column v-for="col in sec.columns" :key="col.prop" :prop="col.prop" :label="col.label" :align="col.align || 'left'" show-overflow-tooltip />
        </el-table>
      </template>
      <h2 class="brief-h2">四、要求与提示</h2>
      <p v-for="(t, i) in brief.notes" :key="i" class="brief-p">{{ i + 1 }}. {{ t }}</p>
    </div>

    <template v-else>
    <div class="ws-kpis">
      <button
        v-for="item in kpis"
        :key="item.key"
        type="button"
        class="ws-kpi"
        @click="openDetail(item.key)"
      >
        <div class="ws-kpi-label">{{ item.label }}</div>
        <div class="ws-kpi-value">
          {{ item.value }}<span class="ws-kpi-unit">{{ item.unit }}</span>
        </div>
        <div class="ws-kpi-foot">
          <span class="ws-kpi-sub">{{ item.sub }}</span>
          <span class="ws-kpi-more">明细 ›</span>
        </div>
      </button>
    </div>

    <div class="ws-body">
      <section class="ws-panel ws-panel-rank">
        <header class="ws-panel-head">
          <div>
            <h3>每日施工作业上报率（按在建项目）</h3>
            <p>
              已上报天数 / 应报天数（{{ stats.report[0]?.total || 7 }} 天）　｜　合计 {{ totalReport.reported }}/{{ totalReport.total }} 天，上报率
              {{ overallRate.toFixed(1) }}%　｜　点击项目可查看逐日明细
            </p>
          </div>
        </header>
        <div class="ws-chart-wrap">
          <WsChart :option="rankOption" @chart-click="onRankClick" />
        </div>
      </section>

      <div class="ws-right">
        <section class="ws-panel ws-panel-status">
          <header class="ws-panel-head">
            <div>
              <h3>调度隐患整改状态</h3>
              <p>共 {{ stats.hazards }} 条 · 整改率 {{ closedRate }}% · 逾期 {{ stats.overdue.total }} 条</p>
            </div>
          </header>
          <div class="ws-status">
            <div class="ws-donut">
              <WsChart :option="donutOption" />
            </div>
            <ul class="ws-legend">
              <li v-for="item in stats.status" :key="item.name">
                <i class="ws-dot" :style="{ background: statusColor(item.name) }"></i>
                <span class="ws-legend-name">{{ item.name }}</span>
                <b class="ws-legend-num">{{ item.value }}</b>
                <span class="ws-legend-pct">{{ pctOf(item.value) }}%</span>
              </li>
            </ul>
          </div>
        </section>

        <section class="ws-panel ws-panel-overdue">
          <header class="ws-panel-head">
            <div>
              <h3>逾期未整改清单</h3>
              <p>共 {{ stats.overdue.total }} 条（含演示 5 条） · 最长逾期 {{ stats.overdue.maxDays }} 天 · 待整改 {{ stats.overdue.pending }} 条</p>
            </div>
            <button type="button" class="ws-link" @click="overdueDialogVisible = true">查看全部 ›</button>
          </header>
          <div class="ws-od">
            <div class="ws-od-head">
              <span>编号 / 项目</span><span>等级</span><span>整改人</span><span>逾期</span><span>状态</span>
            </div>
            <div v-for="row in stats.overdue.rows.slice(0, 3)" :key="row.project + row.title" class="ws-od-row">
              <div class="ws-od-main">
                <span class="ws-od-no">{{ row.no || '--' }}</span>
                <span class="ws-od-project">{{ row.project }}</span>
                <span class="ws-od-level"><em :class="`lv-${row.level}`">{{ row.level }}</em></span>
                <span class="ws-od-person">{{ row.rectifier || '--' }}</span>
                <span class="ws-od-days"><em class="ws-badge" :class="{ 'is-long': row.days >= 5 }">逾期 {{ row.days }} 天</em></span>
                <span class="ws-od-status">{{ row.status }}</span>
              </div>
              <div class="ws-od-sub">
                <span class="ws-od-title">{{ row.title }}</span>
                <span class="ws-od-meta">限期 {{ row.deadline || '--' }} · {{ row.category || '安全' }}隐患</span>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>

    <!-- 指标卡明细弹窗 -->
    </template>

    <el-dialog v-model="dialogVisible" :title="dialogConfig.title" :width="dialogConfig.width || '880px'" append-to-body>
      <el-tabs v-if="dialogConfig.tabs" v-model="dialogTab">
        <el-tab-pane v-for="(tab, i) in dialogConfig.tabs" :key="tab.label" :label="tab.label" :name="i">
          <el-table :data="tab.rows" border size="small" max-height="460">
            <el-table-column v-for="col in tab.columns" :key="col.prop" v-bind="col" show-overflow-tooltip />
          </el-table>
        </el-tab-pane>
      </el-tabs>
      <el-table v-else :data="dialogConfig.rows" border size="small" max-height="480">
        <el-table-column v-for="col in dialogConfig.columns" :key="col.prop" v-bind="col" show-overflow-tooltip>
          <template #default="{ row }">
            <el-tag v-if="col.prop === 'status'" :type="statusTagType[row.status]" size="small" effect="plain">{{ row.status }}</el-tag>
            <span v-else>{{ row[col.prop] }}</span>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="dialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 项目逐日上报明细 -->
    <el-dialog v-model="reportDialog.visible" :title="`${reportDialog.project} · 每日施工作业上报明细`" width="720px" append-to-body>
      <el-table :data="reportDialog.rows" border size="small" max-height="420">
        <el-table-column prop="date" label="日期" width="110" />
        <el-table-column prop="weekday" label="星期" width="80" align="center" />
        <el-table-column prop="status" label="上报状态" align="center">
          <template #default="{ row }">
            <el-tag :type="row.status === '已上报' ? 'success' : 'danger'" size="small" effect="plain">{{ row.status }}</el-tag>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="reportDialog.visible = false">关闭</el-button>
      </template>
    </el-dialog>

    <!-- 逾期清单全量 -->
    <el-dialog v-model="overdueDialogVisible" title="逾期未整改清单（全量 · 线上后台 2026-12-03）" width="1080px" append-to-body>
      <el-table :data="stats.overdue.rows" border size="small" max-height="460">
        <el-table-column type="index" label="序号" width="70" align="center" />
        <el-table-column prop="project" label="项目" min-width="140" />
        <el-table-column prop="title" label="隐患描述" min-width="200" show-overflow-tooltip />
        <el-table-column prop="level" label="等级" width="80" align="center" />
        <el-table-column prop="days" label="逾期天数" width="100" align="center" />
        <el-table-column prop="status" label="整改状态" width="100" align="center">
          <template #default="{ row }">
            <el-tag :type="statusTagType[row.status]" size="small" effect="plain">{{ row.status }}</el-tag>
          </template>
        </el-table-column>
      </el-table>
      <p class="ws-dialog-note">口径：仅统计窗口内新增、当前仍未闭环且已超过整改期限的调度隐患。</p>
      <template #footer>
        <el-button @click="overdueDialogVisible = false">关闭</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.ws-page {
  height: 100%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.ws-kpis {
  flex: 0 0 auto;
  display: grid;
  gap: 12px;
  grid-template-columns: repeat(5, minmax(0, 1fr));
}
.ws-kpi {
  position: relative;
  display: block;
  width: 100%;
  text-align: center;
  font: inherit;
  padding: 12px 14px 10px;
  background: #fff;
  border: 1px solid #eaecf0;
  border-radius: 10px;
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04);
  cursor: pointer;
  transition: box-shadow 0.2s ease, border-color 0.2s ease, transform 0.2s ease;
}
.ws-kpi:hover {
  border-color: #d0d5dd;
  box-shadow: 0 6px 16px rgba(16, 24, 40, 0.07);
}
.ws-kpi-label {
  font-size: 12px;
  letter-spacing: 0.2px;
  color: #98a2b3;
}
.ws-kpi-value {
  margin-top: 4px;
  font-size: 24px;
  font-weight: 600;
  letter-spacing: 0.3px;
  line-height: 1.2;
  color: #1a1f2b;
  font-variant-numeric: tabular-nums;
}
.ws-kpi-unit {
  margin-left: 3px;
  font-size: 12px;
  font-weight: 500;
  color: #98a2b3;
}
.ws-kpi-foot {
  display: flex;
  justify-content: center;
  margin-top: 6px;
}
.ws-kpi-sub {
  font-size: 11px;
  color: #98a2b3;
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ws-kpi-more {
  position: absolute;
  right: 12px;
  top: 10px;
  font-size: 11px;
  color: #d0d5dd;
  opacity: 0;
  transition: opacity 0.15s;
}
.ws-kpi:hover .ws-kpi-more {
  opacity: 1;
  color: #7a2e4a;
}
.ws-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 12px 16px 10px;
  background: #fff;
  border: 1px solid #eaecf0;
  border-radius: 10px;
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04);
}
.ws-panel-head {
  flex: 0 0 auto;
}
.ws-panel-head h3 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  letter-spacing: 0.2px;
  color: #1a1f2b;
  padding-left: 10px;
  border-left: 3px solid #8f0045;
  line-height: 1.25;
}
.ws-panel-head p {
  margin: 4px 0 0 13px;
  font-size: 12px;
  color: #98a2b3;
}
.ws-chart-wrap {
  flex: 1 1 auto;
  min-height: 120px;
}
.ws-body {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: 1.05fr 0.95fr;
  gap: 12px;
}
.ws-right {
  min-height: 0;
  display: grid;
  grid-template-rows: minmax(0, 1fr) minmax(0, 1.2fr);
  gap: 12px;
  overflow: hidden;
}
.ws-panel {
  min-height: 0;
  overflow: hidden;
}
.ws-chart-wrap {
  flex: 1 1 auto;
  min-height: 0;
  height: 100%;
}
.ws-panel-status {
  min-height: 0;
}
.ws-panel-overdue {
  flex: 1 1 auto;
}
.ws-status {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: 124px minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  margin-top: 8px;
}
.ws-donut {
  height: 100%;
  min-height: 96px;
}
.ws-legend {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.ws-legend li {
  display: grid;
  grid-template-columns: 8px 1fr auto 36px;
  align-items: center;
  gap: 8px;
  padding: 5px 8px;
  border-radius: 8px;
  background: #fafbfc;
}
.ws-legend li:hover {
  background: #f3f6fc;
}
.ws-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  display: inline-block;
}
.ws-legend-name {
  font-size: 12px;
  color: #475467;
}
.ws-legend-num {
  font-size: 13px;
  font-weight: 600;
  color: #1a1f2b;
}
.ws-legend-pct {
  font-size: 11px;
  color: #98a2b3;
  text-align: right;
}
.ws-status-foot {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 8px;
  padding-top: 8px;
  border-top: 1px dashed #eaecf0;
  font-size: 12px;
  color: #98a2b3;
}
.ws-status-foot b {
  margin-left: 4px;
  font-size: 15px;
  color: #1a1f2b;
  font-weight: 600;
}
.ws-status-foot b.is-warn {
  color: #c8556d;
}
.ws-foot-divider {
  width: 1px;
  height: 12px;
  background: #eaecf0;
}
.ws-panel-overdue .ws-panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.ws-dialog-note {
  margin: 10px 0 0;
  font-size: 12px;
  color: #98a2b3;
}
.ws-kpi::before {
  content: '';
  position: absolute;
  left: -1px;
  right: -1px;
  top: -1px;
  height: 3px;
  border-radius: 10px 10px 0 0;
  background: transparent;
}
.ws-kpi:nth-child(1)::before { background: #8f0045; }
.ws-kpi:nth-child(2)::before { background: #2f9e8f; }
.ws-kpi:nth-child(3)::before { background: #e8a33d; }
.ws-kpi:nth-child(4)::before { background: #c8556d; }
.ws-kpi:nth-child(5)::before { background: #7c5cd6; }
.ws-kpi:nth-child(1) .ws-kpi-value { color: #8f0045; }
.ws-kpi:nth-child(2) .ws-kpi-value { color: #2f9e8f; }
.ws-kpi:nth-child(3) .ws-kpi-value { color: #e8a33d; }
.ws-kpi:nth-child(4) .ws-kpi-value { color: #c8556d; }
.ws-kpi:nth-child(5) .ws-kpi-value { color: #7c5cd6; }
/* ② 处罚单＝玫瑰、发现隐患＝紫 */
.ws-kpi:nth-child(4)::before { background: #c8556d; }
.ws-kpi:nth-child(4) .ws-kpi-value { color: #c8556d; }
.ws-kpi:nth-child(5)::before { background: #7c5cd6; }
.ws-kpi:nth-child(5) .ws-kpi-value { color: #7c5cd6; }
.ws-od {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  margin-top: 4px;
}
.ws-od-head {
  display: grid;
  grid-template-columns: 1fr 0.5fr 0.6fr 0.75fr 0.6fr;
  gap: 8px;
  align-items: center;
  padding: 2px 6px;
  font-size: 10.5px;
  color: #98a2b3;
  border-bottom: 1px solid #eaecf0;
}
.ws-od-row {
  padding: 3px 6px;
  border-bottom: 1px solid #f2f4f7;
  border-radius: 6px;
}
.ws-od-row:hover {
  background: #f7f9fe;
}
.ws-od-main {
  display: grid;
  grid-template-columns: 1.15fr 1fr 0.42fr 0.55fr 0.72fr 0.6fr;
  gap: 8px;
  align-items: center;
  font-size: 10.5px;
  color: #475467;
}
.ws-od-sub {
  display: flex;
  gap: 10px;
  margin-top: 1px;
  padding-left: 2px;
  font-size: 10px;
  color: #98a2b3;
}
.ws-od-no {
  color: #667085;
  font-variant-numeric: tabular-nums;
}
.ws-od-main > span,
.ws-od-sub > span {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ws-od-project {
  color: #1a1f2b;
  font-weight: 500;
}
.ws-od-title {
  color: #475467;
  flex: 1 1 auto;
}
.ws-od-meta {
  flex: 0 0 auto;
}
.ws-od-level em,
.ws-badge {
  font-style: normal;
  padding: 0 5px;
  border-radius: 4px;
  font-size: 10px;
  background: #f2f4f7;
}
.ws-od-level .lv-重大 {
  background: #fbedf1;
  color: #c0392b;
}
.ws-od-level .lv-较大 {
  background: #fdf4e7;
  color: #b87a2b;
}
.ws-badge.is-long {
  background: #fbedf1;
  color: #c0392b;
}
.ws-link {
  border: none;
  background: none;
  padding: 0;
  font: inherit;
  font-size: 12px;
  color: #8f0045;
  cursor: pointer;
}
.brief-bar {
  flex: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 14px;
  background: #fff;
  border: 1px solid #eaecf0;
  border-radius: 10px;
}
.brief-actions {
  display: flex;
  gap: 8px;
  align-items: center;
}
.brief-bar .ws-seg {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  background: #f2f4f7;
  border-radius: 9px;
}
.brief-bar .ws-seg button {
  border: 0;
  background: transparent;
  padding: 5px 14px;
  border-radius: 7px;
  font: inherit;
  font-size: 12px;
  color: #667085;
  cursor: pointer;
}
.brief-bar .ws-seg button.active {
  background: #fff;
  color: #1a1f2b;
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.08);
}
.brief-doc {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 22px 30px 30px;
  background: #fff;
  border: 1px solid #eaecf0;
  border-radius: 10px;
}
.brief-title {
  margin: 0;
  font-size: 22px;
  font-weight: 600;
  text-align: center;
  color: #1a1f2b;
}
.brief-date {
  margin: 6px 0 16px;
  font-size: 12px;
  text-align: center;
  color: #98a2b3;
}
.brief-p {
  margin: 8px 0;
  font-size: 13px;
  line-height: 1.9;
  color: #475467;
  text-indent: 2em;
}
.brief-h2 {
  margin: 18px 0 6px;
  font-size: 16px;
  font-weight: 600;
  color: #1a1f2b;
}
.brief-h3 {
  margin: 14px 0 4px;
  font-size: 14px;
  font-weight: 600;
  color: #344054;
}
.brief-table {
  margin: 6px 0 12px;
}

</style>
