<script setup>
/**
 * 数字周报 · 切页 ③ 安质隐患统计
 * 指标卡（巡检完成率 / 新增隐患 / 整改率 / 逾期未闭环 / 涉及项目）+ 按项目整改率排行
 * + 隐患等级分布 + 隐患类型 Top5；指标卡与清单均支持弹窗查看明细
 * 口径：仅统计在建项目（8 个），安全巡检 + 质量巡检隐患；数据：src/mock/weeklyScreen.js
 */
import { computed, ref } from 'vue'
import WsChart from './WsChart.vue'
import { SAFETY_STATS } from '../../../mock/weeklyScreen'
import { CHART_TEXT_STYLE, TYPE_COLORS, WS } from './palette'

const props = defineProps({
  windowKey: { type: String, default: 'week' },
})

const stats = computed(() => SAFETY_STATS[props.windowKey] || SAFETY_STATS.week)
const isWeek = computed(() => props.windowKey === 'week')

const kpis = computed(() => {
  const s = stats.value
  const pending = s.status.find((x) => x.name === '待整改')?.value || 0
  return [
    {
      key: 'tasks',
      label: '巡检任务完成率',
      value: s.taskRate,
      unit: '%',
      sub: `已完成 ${s.taskDone}/${s.taskShould} 个任务`,
    },
    {
      key: 'hazards',
      label: '新增隐患',
      value: s.hazards,
      unit: '条',
      sub: `安全 ${s.safeCount} 条 / 质量 ${s.qualityCount} 条`,
    },
    {
      key: 'rate',
      label: '隐患整改率',
      value: s.rate,
      unit: '%',
      sub: `已关闭 ${s.closed} 条，待整改 ${pending} 条`,
    },
    {
      key: 'overdue',
      label: '逾期未闭环',
      value: s.overdue.total,
      unit: '条',
      sub: `最长逾期 ${s.overdue.maxDays} 天`,
    },
    {
      key: 'projects',
      label: '涉及项目',
      value: s.inBuild,
      unit: '个',
      sub: `在建 ${s.inBuild} 个，覆盖率 100%`,
    },
  ]
})

/* ---------------- 按项目整改率排行 ---------------- */
const rankOption = computed(() => {
  const rows = stats.value.projects.slice().sort((a, b) => b.rate - a.rate)
  const names = rows.map((r) => r.project).reverse()
  const rates = rows.map((r) => r.rate).reverse()
  const labels = rows.map((r) => `${r.closed}/${r.hazards} · ${r.rate}%`).reverse()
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
        label: { show: true, position: 'right', fontSize: 11, color: WS.muted, formatter: (p) => labels[p.dataIndex] },
        markLine: {
          silent: true,
          symbol: 'none',
          lineStyle: { color: WS.secondary, type: 'dashed', width: 1.2 },
          label: { formatter: `整体 ${stats.value.rate}%`, fontSize: 10, color: WS.secondary, position: 'insideEndTop', rotate: 0 },
          data: [{ xAxis: stats.value.rate }],
        },
      },
    ],
  }
})

/* ---------------- 隐患等级分布 ---------------- */
const levelOption = computed(() => {
  const list = stats.value.levels
  const total = list.reduce((sum, x) => sum + x.value, 0)
  return {
    textStyle: { fontFamily: 'Microsoft YaHei, SimSun, sans-serif', color: WS.text },
    tooltip: { trigger: 'item', formatter: '{b}：{c} 条（{d}%）' },
    legend: {
      orient: 'vertical',
      right: 4,
      top: 'center',
      icon: 'circle',
      itemWidth: 9,
      itemHeight: 9,
      itemGap: 16,
      textStyle: { fontSize: 12, color: WS.text },
      formatter: (name) => {
        const item = list.find((x) => x.name === name)
        return `${name}  ${item ? item.value : 0} 条`
      },
    },
    series: [
      {
        type: 'pie',
        radius: ['50%', '72%'],
        center: ['34%', '50%'],
        avoidLabelOverlap: true,
        itemStyle: { borderColor: '#fff', borderWidth: 2 },
        label: { show: true, formatter: (p) => `${Math.round(p.percent)}%`, fontSize: 11, color: WS.muted },
        labelLine: { length: 6, length2: 6 },
        data: list.map((item) => ({ name: item.name, value: item.value, itemStyle: { color: item.color } })),
      },
    ],
  }
})

/* ---------------- 隐患类型 Top5 ---------------- */
const typeOption = computed(() => {
  const sorted = stats.value.types.slice(0, 4).sort((a, b) => b.value - a.value)
  const rows = sorted.slice().reverse()
  const max = Math.max(...rows.map((r) => r.value), 1)
  const palette = TYPE_COLORS
  const colorByRank = new Map(sorted.map((r, i) => [r.name, i === 0 ? palette[0] : palette[Math.min(5, i)]]))
  return {
    textStyle: { fontFamily: 'Microsoft YaHei, SimSun, sans-serif', color: WS.text },
    grid: { left: 8, right: 56, top: 6, bottom: 0, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: {
      type: 'value',
      splitNumber: 3,
      splitLine: { lineStyle: { color: WS.grid } },
      axisLabel: { fontSize: 10, color: WS.muted },
    },
    yAxis: {
      type: 'category',
      data: rows.map((r) => r.name),
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { fontSize: 11, color: WS.text },
    },
    series: [
      {
        type: 'bar',
        data: rows.map((r) => ({
          value: r.value,
          itemStyle: {
            color: r.value === max ? palette[0] : colorByRank.get(r.name) || palette[3],
            borderRadius: [0, 3, 3, 0],
          },
        })),
        barMaxWidth: 18,
        label: { show: true, position: 'right', fontSize: 10, color: WS.muted, formatter: '{c} 条' },
      },
    ],
  }
})

/* ---------------- 明细弹窗 ---------------- */
const dialogVisible = ref(false)
const dialogKind = ref('hazards')
const hazardProject = ref('')

const detailConfig = computed(() => {
  const s = stats.value
  const d = s.detail
  const projectRows = hazardProject.value ? d.hazards.filter((h) => h.project === hazardProject.value) : d.hazards
  return {
    tasks: {
      title: '巡检任务完成情况',
      columns: [
        { prop: 'project', label: '项目', minWidth: 150 },
        { prop: 'should', label: '应完成', width: 90, align: 'center' },
        { prop: 'done', label: '已完成', width: 90, align: 'center' },
        { prop: 'rate', label: '完成率', width: 90, align: 'center' },
      ],
      rows: d.tasks,
    },
    hazards: {
      title: hazardProject.value ? `${hazardProject.value} · 新增隐患清单` : '新增隐患清单',
      columns: [
        { prop: 'no', label: '隐患编号', width: 130 },
        { prop: 'project', label: '项目', minWidth: 140 },
        { prop: 'category', label: '类别', width: 80, align: 'center' },
        { prop: 'type', label: '类型', width: 130, align: 'center' },
        { prop: 'title', label: '隐患描述', minWidth: 190 },
        { prop: 'level', label: '等级', width: 80, align: 'center' },
        { prop: 'status', label: '状态', width: 100, align: 'center' },
      ],
      rows: projectRows,
    },
    rate: {
      title: '隐患整改情况',
      columns: [
        { prop: 'no', label: '隐患编号', width: 130 },
        { prop: 'project', label: '项目', minWidth: 140 },
        { prop: 'title', label: '隐患描述', minWidth: 200 },
        { prop: 'level', label: '等级', width: 80, align: 'center' },
        { prop: 'status', label: '整改状态', width: 100, align: 'center' },
        { prop: 'foundAt', label: '发现日期', width: 100, align: 'center' },
      ],
      rows: d.hazards,
    },
    overdue: {
      title: '逾期未闭环清单',
      columns: [
        { prop: 'project', label: '项目', minWidth: 150 },
        { prop: 'title', label: '隐患描述', minWidth: 210 },
        { prop: 'level', label: '等级', width: 80, align: 'center' },
        { prop: 'days', label: '逾期天数', width: 100, align: 'center' },
        { prop: 'status', label: '整改状态', width: 100, align: 'center' },
      ],
      rows: d.overdue,
    },
    projects: {
      title: '涉及项目',
      columns: [
        { prop: 'project', label: '项目', minWidth: 150 },
        { prop: 'taskRate', label: '巡检完成率', width: 110, align: 'center' },
        { prop: 'hazards', label: '隐患数', width: 90, align: 'center' },
        { prop: 'closed', label: '已关闭', width: 90, align: 'center' },
        { prop: 'rate', label: '整改率', width: 90, align: 'center' },
      ],
      rows: d.projects,
    },
  }
})

const dialogConfig = computed(() => detailConfig.value[dialogKind.value] || detailConfig.value.hazards)

function openDetail(kind, project = '') {
  dialogKind.value = kind
  hazardProject.value = kind === 'hazards' ? project : ''
  dialogVisible.value = true
}

const statusTagType = { 待整改: 'danger', 待验收: 'warning', 待复查: 'info', 已关闭: 'success' }
const levelTagType = {
  重大隐患: 'danger',
  重点关注的一般隐患: 'warning',
  一般隐患: 'info',
  A: 'danger',
  B: 'warning',
  C: 'info',
}
</script>

<template>
  <div class="ws-page">
    <div class="ws-kpis">
      <button
        v-for="item in kpis"
        :key="item.key"
        type="button"
        class="ws-kpi"
        :class="`is-${item.key}`"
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
      <section class="ws-panel">
        <header class="ws-panel-head">
          <div>
            <h3>隐患整改率（按在建项目）</h3>
            <p>已关闭 / 新增隐患　｜　合计 {{ stats.closed }}/{{ stats.hazards }} 条，整改率 {{ stats.rate }}%　｜　点击项目可查看隐患明细</p>
          </div>
        </header>
        <div class="ws-chart-wrap">
          <WsChart :option="rankOption" @chart-click="(p) => p?.name && openDetail('hazards', p.name)" />
        </div>
      </section>

      <div class="ws-right">
        <section class="ws-panel ws-panel-level">
          <header class="ws-panel-head">
            <div>
              <h3>隐患等级分布</h3>
              <p>{{ isWeek ? '上周' : '上个月' }}新增隐患按等级统计，共 {{ stats.hazards }} 条</p>
            </div>
          </header>
          <div class="ws-chart-wrap">
            <WsChart :option="levelOption" />
          </div>
        </section>

        <section class="ws-panel ws-panel-type">
          <header class="ws-panel-head">
            <div>
              <h3>隐患类型 Top5</h3>
              <p>按隐患类型统计，其余并入「其他」</p>
            </div>
          </header>
          <div class="ws-chart-wrap">
            <WsChart :option="typeOption" />
          </div>
        </section>
      </div>
    </div>

    <section class="ws-panel ws-panel-overdue">
      <header class="ws-panel-head">
        <div>
          <h3>逾期未整改清单</h3>
          <p>共 {{ stats.overdue.total }} 条 · 最长逾期 {{ stats.overdue.maxDays }} 天 · 待整改 {{ stats.overdue.pending }} 条</p>
        </div>
        <button type="button" class="ws-link" @click="openDetail('overdue')">查看全部 ›</button>
      </header>
      <div class="ws-od">
        <div class="ws-od-head">
          <span>隐患编号</span><span>项目</span><span>隐患描述</span><span>等级</span><span>整改人</span><span>限期</span><span>逾期</span><span>状态</span>
        </div>
        <div v-for="row in stats.overdue.rows.slice(0, 3)" :key="row.project + row.title" class="ws-od-row">
          <span class="ws-od-no">{{ row.no || '--' }}</span>
          <span class="ws-od-project">{{ row.project }}</span>
          <span class="ws-od-title">{{ row.title }}</span>
          <span class="ws-od-level"><em :class="`lv-${row.level}`">{{ row.level }}</em></span>
          <span class="ws-od-person">{{ row.rectifier || '--' }}</span>
          <span class="ws-od-date">{{ row.deadline || '--' }}</span>
          <span class="ws-od-days"><em class="ws-badge" :class="{ 'is-long': row.days >= 5 }">逾期 {{ row.days }} 天</em></span>
          <span class="ws-od-status">{{ row.status }}</span>
        </div>
      </div>
    </section>

<el-dialog v-model="dialogVisible" :title="dialogConfig.title" width="900px" append-to-body>
      <el-table :data="dialogConfig.rows" border size="small" max-height="470">
        <el-table-column v-for="col in dialogConfig.columns" :key="col.prop" v-bind="col" show-overflow-tooltip>
          <template #default="{ row }">
            <el-tag v-if="col.prop === 'status'" :type="statusTagType[row.status]" size="small" effect="plain">{{ row.status }}</el-tag>
            <el-tag v-else-if="col.prop === 'level'" :type="levelTagType[row.level]" size="small" effect="plain">{{ row.level }}</el-tag>
            <span v-else>{{ row[col.prop] }}</span>
          </template>
        </el-table-column>
      </el-table>
      <template #footer>
        <el-button @click="dialogVisible = false">关闭</el-button>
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
  grid-template-rows: minmax(0, 1fr) minmax(0, 1fr);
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
.ws-panel-overdue .ws-panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.ws-panel-level .ws-panel-head h3,
.ws-panel-type .ws-panel-head h3,
.ws-panel-overdue .ws-panel-head h3 { font-size: 13px; }
.ws-panel-level .ws-panel-head p,
.ws-panel-type .ws-panel-head p,
.ws-panel-overdue .ws-panel-head p { display: none; }
.ws-panel-level .ws-panel-head,
.ws-panel-type .ws-panel-head,
.ws-panel-overdue .ws-panel-head { margin-bottom: 2px; }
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
.ws-panel-overdue {
  flex: 0 0 168px;
  overflow: hidden;
}
.ws-panel-overdue .ws-panel-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}
.ws-od {
  flex: 1 1 auto;
  min-height: 0;
  display: flex;
  flex-direction: column;
  margin-top: 6px;
}
.ws-od-head,
.ws-od-row {
  display: grid;
  grid-template-columns: 1.15fr 1.35fr 2.1fr 1.15fr 0.62fr 0.9fr 0.78fr 0.62fr;
  gap: 10px;
  align-items: center;
}
.ws-od-head {
  padding: 3px 6px;
  font-size: 11px;
  color: #98a2b3;
  border-bottom: 1px solid #eaecf0;
}
.ws-od-row {
  padding: 6px;
  border-bottom: 1px solid #f2f4f7;
  font-size: 11.5px;
  color: #475467;
  border-radius: 6px;
}
.ws-od-row:hover {
  background: #f7f9fe;
}
.ws-od-row > span {
  min-width: 0;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.ws-od-no {
  color: #667085;
  font-variant-numeric: tabular-nums;
}
.ws-od-project {
  color: #1a1f2b;
  font-weight: 500;
}
.ws-od-date {
  color: #667085;
}
.ws-od-level em,
.ws-badge {
  font-style: normal;
  padding: 0 6px;
  border-radius: 4px;
  font-size: 10.5px;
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
.ws-od-photo :deep(.el-image) {
  width: 42px;
  height: 30px;
  border-radius: 4px;
  overflow: hidden;
  background: #f2f4f7;
  cursor: zoom-in;
  display: block;
}
.ws-dlg-photo {
  width: 46px;
  height: 34px;
  margin-right: 4px;
  border-radius: 4px;
  overflow: hidden;
  vertical-align: middle;
}
</style>
