<script setup>
/**
 * 数字周报 · 切页（大屏形态）
 * 版式：页头白卡（标题 + 统计窗口 + 全屏）+ 顶部胶囊页签，内容区白卡片
 * 三页：① 系统使用统计 / ② COC调度统计 / ③ 安质隐患统计
 * 交互：顶部页签 + 左右方向键切页；右上「上周 / 上个月」切换窗口；左上返回列表
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import { ArrowLeft, FullScreen } from '@element-plus/icons-vue'
import { getWeeklyReport } from '../../utils/weeklyReportStorage'
import { SCREEN_PAGES, SCREEN_WINDOWS } from '../../mock/weeklyScreen'
import UsageStatsPage from './screen/UsageStatsPage.vue'
import CocStatsPage from './screen/CocStatsPage.vue'
import SafetyHazardPage from './screen/SafetyHazardPage.vue'

const route = useRoute()
const router = useRouter()

const PAGES = {
  usage: UsageStatsPage,
  coc: CocStatsPage,
  safety: SafetyHazardPage,
}

const report = ref(null)
const activePage = ref('usage')
const windowKey = ref('week')
const typeFilter = ref('all')
const deckEl = ref(null)
const isFullscreen = ref(false)

const currentPage = computed(() => PAGES[activePage.value] || UsageStatsPage)
const activeIndex = computed(() => Math.max(0, SCREEN_PAGES.findIndex((p) => p.key === activePage.value)))
const windowMeta = computed(() => SCREEN_WINDOWS.find((w) => w.key === windowKey.value) || SCREEN_WINDOWS[0])
const weekLabel = computed(() => report.value?.weekLabel || '2026 第 49 周')
const isDemo = computed(() => !report.value || report.value.isDemo)

watch(activePage, (page) => {
  if (page !== 'safety') typeFilter.value = 'all'
})

function load() {
  try {
    report.value = getWeeklyReport(route.params.id) || null
  } catch (error) {
    report.value = null
  }
}

function goBack() {
  router.push('/weekly-report')
}

function stepPage(delta) {
  const next = Math.min(SCREEN_PAGES.length - 1, Math.max(0, activeIndex.value + delta))
  activePage.value = SCREEN_PAGES[next].key
}

function onKeydown(event) {
  if (event.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)) return
  if (event.key === 'ArrowRight') {
    event.preventDefault()
    stepPage(1)
  } else if (event.key === 'ArrowLeft') {
    event.preventDefault()
    stepPage(-1)
  }
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      await deckEl.value?.requestFullscreen?.()
    } else {
      await document.exitFullscreen?.()
    }
  } catch (error) {
    ElMessage.warning('当前浏览器不允许进入全屏')
  }
}

function onFullscreenChange() {
  isFullscreen.value = document.fullscreenElement === deckEl.value
}

onMounted(() => {
  load()
  window.addEventListener('keydown', onKeydown)
  document.addEventListener('fullscreenchange', onFullscreenChange)
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  document.removeEventListener('fullscreenchange', onFullscreenChange)
})
</script>

<template>
  <div ref="deckEl" class="ws-deck" :class="{ 'is-fullscreen': isFullscreen }">
    <header class="ws-head">
      <div class="ws-head-top">
        <div class="ws-title-row">
          <button type="button" class="ws-back" @click="goBack">
            <el-icon><ArrowLeft /></el-icon>返回数字周报
          </button>
          <span class="ws-divider" aria-hidden="true"></span>
          <h1 class="ws-title">{{ weekLabel }} 周报</h1>
          <span class="ws-subtitle">数据看板 · 数字周报 · 切页</span>
          <span v-if="isDemo" class="ws-tag">演示数据</span>
        </div>
        <div class="ws-actions">
          <span class="ws-actions-label">统计窗口</span>
          <div class="ws-seg" role="tablist" aria-label="统计窗口">
            <button
              v-for="item in SCREEN_WINDOWS"
              :key="item.key"
              type="button"
              role="tab"
              :aria-selected="windowKey === item.key"
              :class="{ active: windowKey === item.key }"
              @click="windowKey = item.key"
            >
              {{ item.label }}
            </button>
          </div>
          <el-button size="small" :icon="FullScreen" @click="toggleFullscreen">全屏</el-button>
        </div>
      </div>

      <div class="ws-head-tabs">
        <div class="ws-tabs" role="tablist" aria-label="切页">
          <button
            v-for="page in SCREEN_PAGES"
            :key="page.key"
            type="button"
            role="tab"
            class="ws-tab"
            :aria-selected="activePage === page.key"
            :class="{ active: activePage === page.key }"
            @click="activePage = page.key"
          >
            <span>{{ page.label }}</span>
          </button>
        </div>
          <div v-if="activePage === 'safety'" class="ws-seg" role="tablist" aria-label="隐患类型">
            <button
              v-for="item in [{ key: 'all', label: '全部' }, { key: '安全', label: '安全' }, { key: '质量', label: '质量' }]"
              :key="item.key"
              type="button"
              role="tab"
              :aria-selected="typeFilter === item.key"
              :class="{ active: typeFilter === item.key }"
              @click="typeFilter = item.key"
            >
              {{ item.label }}
            </button>
          </div>
        <span class="ws-range">{{ windowMeta.range }}</span>
      </div>
    </header>

    <div class="ws-stage">
      <component :is="currentPage" :window-key="windowKey" :type-filter="typeFilter" :key="`${activePage}-${windowKey}-${typeFilter}`" />
    </div>
  </div>
</template>

<style scoped>
.ws-deck {
  height: calc(100vh - 156px);
  min-height: 600px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 0;
}
.ws-deck.is-fullscreen {
  height: 100vh;
  min-height: 0;
  padding: 14px 18px;
  background: #f7f8fa;
}
.ws-head {
  flex: 0 0 auto;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 18px 10px;
  background: #fff;
  border: 1px solid #eaecf0;
  border-radius: 12px;
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.04);
}
.ws-head-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}
.ws-title-row {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  min-width: 0;
}
.ws-back {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  border: 0;
  background: none;
  padding: 0;
  font: inherit;
  font-size: 13px;
  color: #667085;
  cursor: pointer;
  transition: color 0.15s;
}
.ws-back:hover {
  color: #8f0045;
}
.ws-divider {
  width: 1px;
  height: 14px;
  background: #eaecf0;
}
.ws-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  letter-spacing: 0.2px;
  color: #1a1f2b;
}
.ws-subtitle {
  font-size: 12px;
  color: #98a2b3;
}
.ws-tag {
  padding: 2px 8px;
  border-radius: 4px;
  background: #fbedf4;
  color: #8f0045;
  font-size: 11px;
  line-height: 18px;
}
.ws-actions {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.ws-actions-label {
  font-size: 12px;
  color: #667085;
}
.ws-seg {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  background: #f2f4f7;
  border-radius: 9px;
}
.ws-seg button {
  border: 0;
  background: transparent;
  padding: 5px 14px;
  border-radius: 7px;
  font: inherit;
  font-size: 12px;
  color: #667085;
  cursor: pointer;
  transition: all 0.16s;
}
.ws-seg button:hover {
  color: #344054;
}
.ws-seg button.active {
  background: #fff;
  color: #1a1f2b;
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(16, 24, 40, 0.08);
}
.ws-head-tabs {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}
.ws-tabs {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 5px;
  background: #f2f4f7;
  border-radius: 12px;
}
.ws-tab {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  border: 0;
  background: transparent;
  padding: 9px 22px;
  border-radius: 9px;
  font: inherit;
  font-size: 14px;
  font-weight: 500;
  color: #667085;
  cursor: pointer;
  transition: all 0.18s ease;
}
.ws-tab:hover {
  color: #8f0045;
}
.ws-tab.active {
  background: linear-gradient(135deg, #b01055, #8f0045);
  color: #fff;
  font-weight: 600;
  box-shadow: 0 4px 10px rgba(143, 0, 69, 0.26);
}
.ws-range {
  margin-left: auto;
  font-size: 12px;
  color: #98a2b3;
  white-space: nowrap;
  letter-spacing: 0.2px;
}
.ws-stage {
  flex: 1 1 auto;
  min-height: 0;
}
</style>
