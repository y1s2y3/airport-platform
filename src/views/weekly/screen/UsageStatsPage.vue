<script setup>
/**
 * 数字周报 · 切页 ① 系统使用统计
 * 指标卡（活跃账号 / 日均日活 / 峰值 / 登录或缺口）+ 双轴日活趋势 + 活跃天数分布 + 活跃度 Top10
 * 数据：src/mock/weeklyScreen.js（原型演示数据）
 */
import { computed } from 'vue'
import WsChart from './WsChart.vue'
import { USAGE_STATS } from '../../../mock/weeklyScreen'
import { CHART_TEXT_STYLE, DIST_COLORS, WS } from './palette'

const props = defineProps({
  windowKey: { type: String, default: 'week' },
})

const stats = computed(() => USAGE_STATS[props.windowKey] || USAGE_STATS.week)
const isWeek = computed(() => props.windowKey === 'week')

const kpis = computed(() => {
  const s = stats.value
  if (isWeek.value) {
    return [
      { key: 'active', label: '上周活跃账号（去重）', value: s.unique, unit: '个', sub: '7 天内产生登录记录的独立账号' },
      {
        key: 'avg',
        label: '日均日活',
        value: s.avg.toFixed(1),
        unit: '人',
        sub: `工作日 ${s.workdayAvg.toFixed(1)} 人 / 周末 ${s.weekendAvg.toFixed(1)} 人`,
      },
      { key: 'peak', label: '单日峰值', value: s.peak.dau, unit: '人', sub: `${s.peak.date.slice(5)}（${s.peak.weekday}）` },
      { key: 'logins', label: '日均登录次数', value: s.avgLogins.toFixed(1), unit: '次', sub: '同账号多次登录重复计' },
    ]
  }
  return [
    { key: 'active', label: '上个月活跃账号（去重）', value: s.unique, unit: '个', sub: '11 月有登录记录的独立账号' },
    { key: 'avg', label: '有效日均日活', value: s.avg.toFixed(1), unit: '人', sub: `剔除 ${s.gapDays} 天日志缺失后，${s.validDays} 个有效日` },
    { key: 'peak', label: '单日峰值', value: s.peak.dau, unit: '人', sub: `${s.peak.date}（${s.peak.weekday}）` },
    { key: 'gap', label: '登录日志缺口', value: s.gapDays, unit: '天', sub: `${s.gapRange[0].slice(5)} 至 ${s.gapRange[1].slice(5)} 无记录` },
  ]
})

const trendOption = computed(() => {
  const s = stats.value
  const labels = s.daily.map((d) => d.label)
  const dau = s.daily.map((d) => (d.hasData ? d.dau : null))
  const logins = s.daily.map((d) => (d.hasData ? d.logins : null))
  const gap = s.gapRange
  return {
    textStyle: CHART_TEXT_STYLE,
    grid: { left: 12, right: 18, top: 40, bottom: 4, containLabel: true },
    legend: { top: 2, left: 'center', icon: 'roundRect', itemWidth: 12, itemHeight: 8, textStyle: { fontSize: 12, color: WS.text } },
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: labels,
      axisTick: { show: false },
      axisLine: { lineStyle: { color: WS.border } },
      axisLabel: { fontSize: 10, color: WS.muted, interval: isWeek.value ? 0 : 2, rotate: isWeek.value ? 0 : 40 },
    },
    yAxis: [
      {
        type: 'value',
        splitNumber: 4,
        splitLine: { lineStyle: { color: WS.grid } },
        axisLabel: { fontSize: 10, color: WS.muted },
      },
      {
        type: 'value',
        splitNumber: 4,
        splitLine: { show: false },
        axisLabel: { fontSize: 10, color: WS.muted },
      },
    ],
    series: [
      {
        name: '每日登录次数',
        type: 'bar',
        yAxisIndex: 1,
        data: logins,
        barMaxWidth: 18,
        itemStyle: { color: WS.light, borderRadius: [2, 2, 0, 0] },
        emphasis: { itemStyle: { color: WS.secondary } },
      },
      {
        name: '日活用户数（按账号去重）',
        type: 'line',
        data: dau,
        connectNulls: false,
        symbol: 'circle',
        symbolSize: 7,
        itemStyle: { color: WS.primary },
        lineStyle: { width: 2.5, color: WS.primary },
        areaStyle: { color: 'rgba(143, 0, 69, 0.10)' },
        markArea: gap
          ? {
              silent: true,
              itemStyle: { color: WS.band },
              label: {
                show: true,
                position: 'insideTop',
                distance: 10,
                formatter: `日志缺失 ${stats.value.gapDays} 天`,
                color: WS.muted,
                fontSize: 11,
              },
              data: [[{ xAxis: gap[0].slice(5) }, { xAxis: gap[1].slice(5) }]],
            }
          : undefined,
      },
    ],
  }
})

const distOption = computed(() => {
  const s = stats.value
  const total = s.dist.reduce((sum, item) => sum + item.value, 0)
  const palette = DIST_COLORS
  return {
    textStyle: CHART_TEXT_STYLE,
    grid: { left: 8, right: 12, top: 34, bottom: 4, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: {
      type: 'category',
      data: s.dist.map((d) => d.label),
      axisTick: { show: false },
      axisLine: { lineStyle: { color: WS.border } },
      axisLabel: { fontSize: 9, color: WS.muted, interval: 0, hideOverlap: false },
    },
    yAxis: {
      type: 'value',
      splitNumber: 3,
      splitLine: { lineStyle: { color: WS.grid } },
      axisLabel: { fontSize: 9, color: WS.muted, interval: 0, hideOverlap: false },
    },
    series: [
      {
        type: 'bar',
        data: s.dist.map((d, i) => ({ value: d.value, itemStyle: { color: palette[i % palette.length], borderRadius: [3, 3, 0, 0] } })),
        barMaxWidth: 42,
        label: {
          show: true,
          position: 'top',
          fontSize: 11,
          color: WS.text,
          formatter: (p) => `${p.value}（${Math.round((p.value / total) * 100)}%）`,
        },
      },
    ],
  }
})

const topOption = computed(() => {
  const s = stats.value
  const rows = s.top.slice(0, 8).slice().reverse()
  const max = Math.max(...rows.map((r) => r.cnt))
  return {
    textStyle: CHART_TEXT_STYLE,
    grid: { left: 8, right: 96, top: 6, bottom: 0, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: {
      type: 'value',
      splitNumber: 3,
      splitLine: { lineStyle: { color: WS.grid } },
      axisLabel: { show: false },
    },
    yAxis: {
      type: 'category',
      data: rows.map((r) => `${r.name}（${r.account}）`),
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { fontSize: 10, color: WS.text },
    },
    series: [
      {
        type: 'bar',
        data: rows.map((r) => ({
          value: r.cnt,
          itemStyle: {
            color: r.cnt === max ? WS.primaryDark : r.cnt >= 100 ? WS.primary : WS.light,
            borderRadius: [0, 3, 3, 0],
          },
        })),
        barMaxWidth: 16,
        label: {
          show: true,
          position: 'right',
          fontSize: 10,
          color: WS.muted,
          formatter: (p) => `${p.value} 次 · 活跃 ${rows[p.dataIndex].days} 天`,
        },
      },
    ],
  }
})

const projectOption = computed(() => {
  const rows = (stats.value.projectRank || []).slice().sort((a, b) => b.logins - a.logins).slice(0, 6)
  const names = rows.map((r) => r.name)
  return {
    textStyle: { fontFamily: 'Microsoft YaHei, SimSun, sans-serif', color: WS.text },
    grid: { left: 0, right: 48, top: 6, bottom: 2, containLabel: true },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' }, formatter: (ps) => `${ps[0].name}<br/>登录 ${ps[0].value} 次` },
    xAxis: { type: 'value', splitLine: { lineStyle: { color: WS.grid } }, axisLabel: { show: false } },
    yAxis: {
      type: 'category',
      inverse: true,
      data: names,
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { fontSize: 10, color: WS.text, width: 60, overflow: 'truncate' },
    },
    series: [
      {
        type: 'bar',
        barMaxWidth: 12,
        data: rows.map((r, i) => ({
          value: r.logins,
          itemStyle: { color: ['#73003A', '#8F0045', '#B84A7C', '#C9739A', '#DDA3BF', '#F0D6E2'][i] || '#F0D6E2', borderRadius: [0, 3, 3, 0] },
        })),
        label: { show: true, position: 'right', fontSize: 10, color: WS.muted, formatter: '{c} 次' },
      },
    ],
  }
})

const moduleOption = computed(() => {
  const rows = (stats.value.moduleRank || []).slice(0, 6)
  return {
    textStyle: { fontFamily: 'Microsoft YaHei, SimSun, sans-serif', color: WS.text },
    grid: { left: 0, right: 54, top: 6, bottom: 2, containLabel: true },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (ps) => {
        const row = rows[ps[0].dataIndex]
        return `${row.name}（${ps[0].value} 次）<br/>含：${row.subs.join('、')}`
      },
    },
    xAxis: { type: 'value', splitLine: { lineStyle: { color: WS.grid } }, axisLabel: { show: false } },
    yAxis: {
      type: 'category',
      inverse: true,
      data: rows.map((r) => r.name),
      axisTick: { show: false },
      axisLine: { show: false },
      axisLabel: { fontSize: 10, color: WS.text, width: 60, overflow: 'truncate' },
    },
    series: [
      {
        type: 'bar',
        barMaxWidth: 12,
        data: rows.map((r, i) => ({
          value: r.count,
          itemStyle: { color: ['#1F5F8B', '#2F7F8F', '#4E8E7A', '#7A9E5B', '#C08A5A', '#98A2B3'][i] || '#98A2B3', borderRadius: [0, 3, 3, 0] },
        })),
        label: { show: true, position: 'right', fontSize: 10, color: WS.muted, formatter: '{c}' },
      },
    ],
  }
})
</script>

<template>
  <div class="ws-page">
    <div class="ws-kpis">
      <div v-for="item in kpis" :key="item.key" class="ws-kpi">
        <div class="ws-kpi-label">{{ item.label }}</div>
        <div class="ws-kpi-value">
          {{ item.value }}<span class="ws-kpi-unit">{{ item.unit }}</span>
        </div>
        <div class="ws-kpi-sub">{{ item.sub }}</div>
      </div>
    </div>

    <section class="ws-panel ws-panel-trend">
      <header class="ws-panel-head">
        <div>
          <h3>{{ isWeek ? '上周' : '11 月' }}日活用户趋势（按登录账号去重）</h3>
          <p>{{ isWeek ? '统计区间 2026-11-30 ~ 12-06，共 7 天' : '统计区间 2026-11-01 ~ 11-30，共 30 天' }}　｜　日活 = 当日有登录记录的独立登录账号数（左轴：人；右轴：次）</p>
        </div>
      </header>
      <div class="ws-chart-wrap">
        <WsChart :option="trendOption" />
      </div>
    </section>

    <div class="ws-bottom">
      
      <section class="ws-panel">
        <header class="ws-panel-head">
          <div>
            <h3>账号活跃度 Top6</h3>
            <p>按窗口内登录次数排序（去重后活跃 {{ stats.unique }} 个账号）</p>
          </div>
        </header>
        <div class="ws-chart-wrap">
          <WsChart :option="topOption" />
        </div>
      </section>
<section class="ws-panel">
        <header class="ws-panel-head">
          <div>
            <h3>账号活跃天数分布</h3>
            <p>活跃账号 {{ stats.unique }} 个（单位：个）　｜　活跃越深，日常操作依赖度越高</p>
          </div>
        </header>
        <div class="ws-chart-wrap">
          <WsChart :option="distOption" />
        </div>
      </section>
      <section class="ws-panel">
        <header class="ws-panel-head">
          <div>
            <h3>项目登录活跃度 Top6</h3>
            <p>按登录次数排序，剔除指挥部本级</p>
          </div>
        </header>
        <div class="ws-chart-wrap">
          <WsChart :option="projectOption" />
        </div>
      </section>
      <section class="ws-panel">
        <header class="ws-panel-head">
          <div>
            <h3>模块使用排行 Top6</h3>
            <p>页面按模块归并（演示口径）</p>
          </div>
        </header>
        <div class="ws-chart-wrap">
          <WsChart :option="moduleOption" />
        </div>
      </section>
    </div>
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
  grid-template-columns: repeat(4, minmax(0, 1fr));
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
.ws-panel-trend {
  flex: 1 1 auto;
}
.ws-bottom {
  flex: 0 0 46%;
  min-height: 0;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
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
/* ① 第四张卡用紫色 */
.ws-kpi:nth-child(4)::before { background: #7c5cd6; }
.ws-kpi:nth-child(4) .ws-kpi-value { color: #7c5cd6; }
</style>
