<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { Calendar, Clock, Search, Star, StarFilled, VideoCamera } from '@element-plus/icons-vue'
import { useCurrentProject } from '../../composables/useCurrentProject'
import {
  getProjectVideoDevices,
  getPreviewAreaGroups,
  VIDEO_DEVICE_CHANGE_EVENT,
  ensureVideoDeviceLedgerSeed,
} from '../../coc/utils/videoDeviceLedgerStorage.js'
import {
  buildChannelStatus,
  buildPlaybackSegments,
  formatPlaybackClock,
  getPlaybackFavorites,
  isSecondRecorded,
  nearestRecordedSecond,
  parsePlaybackClock,
  togglePlaybackFavorite,
  totalRecordedSeconds,
} from '../../mock/videoPlayback.js'

defineProps({
  title: { type: String, default: '视频回放' },
  description: { type: String, default: '' },
})

const SECONDS_PER_DAY = 24 * 60 * 60
const SCALE_LABELS = ['00:00:00', '04:00', '08:00', '12:00', '16:00', '20:00', '24:00:00']

function pad(n) {
  return String(n).padStart(2, '0')
}

function todayText() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function nowSecondOfDay() {
  const d = new Date()
  return d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()
}

const { selectedProjectId } = useCurrentProject()

const devices = ref([])
const pageKeyword = ref('')
const listKeyword = ref('')
const statusFilter = ref('全部')
const expandedAreas = ref([])
const favorites = ref([])
const favOnly = ref(false)
const selectedDeviceId = ref('')
const listCollapsed = ref(false)

const playbackDate = ref(todayText())
const dateInput = ref(todayText())
const timeInput = ref(formatPlaybackClock(nowSecondOfDay()))
const currentSecond = ref(nowSecondOfDay())

const trackRef = ref(null)
let dragging = false

const areaGroups = computed(() => {
  let list = devices.value
  if (favOnly.value) {
    const favSet = new Set(favorites.value)
    list = list.filter((d) => favSet.has(d.id))
  }
  if (statusFilter.value === '在线') list = list.filter((d) => d.deviceStatus === '在线')
  if (statusFilter.value === '离线') list = list.filter((d) => d.deviceStatus === '离线')
  const qPage = pageKeyword.value.trim()
  if (qPage) {
    list = list.filter((d) =>
      [d.deviceName, d.deviceId, d.area, d.deviceType].some((f) => String(f || '').includes(qPage)),
    )
  }
  const qList = listKeyword.value.trim()
  if (qList) {
    list = list.filter((d) =>
      [d.deviceName, d.deviceId].some((f) => String(f || '').includes(qList)),
    )
  }
  return getPreviewAreaGroups(list)
})

const selectedDevice = computed(
  () => devices.value.find((d) => d.id === selectedDeviceId.value) || null,
)

const segments = computed(() =>
  selectedDevice.value ? buildPlaybackSegments(selectedDevice.value.id, playbackDate.value) : [],
)

const channelStatus = computed(() =>
  selectedDevice.value
    ? buildChannelStatus(selectedDevice.value.id)
    : { upload: '--', download: '--' },
)

const coveragePercent = computed(() => {
  if (!segments.value.length) return 0
  return Math.round((totalRecordedSeconds(segments.value) / SECONDS_PER_DAY) * 100)
})

const currentClock = computed(() => formatPlaybackClock(currentSecond.value))

const currentRecorded = computed(() => isSecondRecorded(segments.value, currentSecond.value))

const markerPercent = computed(() => (currentSecond.value / SECONDS_PER_DAY) * 100)

/** 时间提示贴边时不越出时间轴容器 */
const markerTipStyle = computed(() => {
  const percent = markerPercent.value
  if (percent < 4) return { left: '0%', transform: 'none' }
  if (percent > 96) return { left: '100%', transform: 'translateX(-100%)' }
  return { left: `${percent}%` }
})

const timelineSegments = computed(() =>
  segments.value.map((seg) => ({
    left: (seg.start / SECONDS_PER_DAY) * 100,
    width: ((seg.end - seg.start) / SECONDS_PER_DAY) * 100,
    key: `${seg.start}-${seg.end}`,
  })),
)

/** 录像段内每 30 分钟一个白点，便于看清片段密度 */
const timelineDots = computed(() => {
  const step = 30 * 60
  const dots = []
  segments.value.forEach((seg) => {
    let point = Math.ceil(seg.start / step) * step
    for (; point < seg.end; point += step) {
      dots.push((point / SECONDS_PER_DAY) * 100)
    }
  })
  return dots
})

function loadDevices() {
  ensureVideoDeviceLedgerSeed()
  devices.value = getProjectVideoDevices(selectedProjectId.value)
  favorites.value = getPlaybackFavorites(selectedProjectId.value)
  expandedAreas.value = getPreviewAreaGroups(devices.value).map((g) => g.name)
  if (!devices.value.length) {
    selectedDeviceId.value = ''
    return
  }
  if (!devices.value.some((d) => d.id === selectedDeviceId.value)) {
    const firstOnline = devices.value.find((d) => d.deviceStatus === '在线') || devices.value[0]
    selectDevice(firstOnline)
  }
}

function selectDevice(device) {
  if (!device) return
  selectedDeviceId.value = device.id
  const nextSegments = buildPlaybackSegments(device.id, playbackDate.value)
  const today = todayText()
  const anchor = playbackDate.value === today ? nowSecondOfDay() : nextSegments[0].start + 3600
  currentSecond.value = nearestRecordedSecond(nextSegments, anchor)
  dateInput.value = playbackDate.value
  timeInput.value = formatPlaybackClock(currentSecond.value)
}

function toggleFavorite(device) {
  if (!device) return
  favorites.value = togglePlaybackFavorite(selectedProjectId.value, device.id)
  if (!favorites.value.length) favOnly.value = false
}

function isFavorite(device) {
  return favorites.value.includes(device.id)
}

function applyPosition() {
  if (!selectedDevice.value) {
    ElMessage.warning('请先在左侧选择视频设备')
    return
  }
  if (!dateInput.value) {
    ElMessage.warning('请选择回放日期')
    return
  }
  const seconds = parsePlaybackClock(timeInput.value)
  if (seconds === null) {
    ElMessage.warning('回放时间格式应为 HH:mm:ss')
    return
  }
  playbackDate.value = dateInput.value
  currentSecond.value = seconds
  const nextSegments = buildPlaybackSegments(selectedDevice.value.id, playbackDate.value)
  if (!isSecondRecorded(nextSegments, seconds)) {
    ElMessage.warning('该时间点暂无回放录像，可拖动时间轴查看有录像的时段')
  }
}

function seekByClientX(clientX) {
  const track = trackRef.value
  if (!track) return
  const rect = track.getBoundingClientRect()
  if (!rect.width) return
  const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
  currentSecond.value = Math.round(ratio * (SECONDS_PER_DAY - 1))
  timeInput.value = formatPlaybackClock(currentSecond.value)
}

function onTrackPointerDown(event) {
  dragging = true
  seekByClientX(event.clientX)
  window.addEventListener('pointermove', onTrackPointerMove)
  window.addEventListener('pointerup', onTrackPointerUp)
}

function onTrackPointerMove(event) {
  if (!dragging) return
  seekByClientX(event.clientX)
}

function onTrackPointerUp() {
  dragging = false
  window.removeEventListener('pointermove', onTrackPointerMove)
  window.removeEventListener('pointerup', onTrackPointerUp)
}

watch(selectedProjectId, () => {
  pageKeyword.value = ''
  listKeyword.value = ''
  statusFilter.value = '全部'
  favOnly.value = false
  selectedDeviceId.value = ''
  loadDevices()
})

onMounted(() => {
  loadDevices()
  window.addEventListener(VIDEO_DEVICE_CHANGE_EVENT, loadDevices)
})

onUnmounted(() => {
  window.removeEventListener(VIDEO_DEVICE_CHANGE_EVENT, loadDevices)
  window.removeEventListener('pointermove', onTrackPointerMove)
  window.removeEventListener('pointerup', onTrackPointerUp)
})
</script>

<template>
  <div class="playback-page">
    <div class="playback-layout" :class="{ collapsed: listCollapsed }">
      <aside class="list-panel">
        <el-input
          v-model="pageKeyword"
          class="panel-search"
          placeholder="关键字搜索"
          clearable
          :prefix-icon="Search"
          aria-label="全局搜索视频设备"
        />

        <div class="list-head">
          <span class="list-title">视频列表</span>
          <button type="button" class="fav-link" @click="favOnly = !favOnly">
            {{ favOnly ? '返回全部' : '查看收藏' }}
          </button>
        </div>

        <div class="list-filters">
          <el-input
            v-model="listKeyword"
            placeholder="关键字搜索"
            clearable
            :prefix-icon="Search"
            class="filter-input"
            aria-label="按设备名称搜索"
          />
          <el-select v-model="statusFilter" class="status-select" aria-label="设备状态">
            <el-option label="全部" value="全部" />
            <el-option label="在线" value="在线" />
            <el-option label="离线" value="离线" />
          </el-select>
        </div>

        <div class="tree-scroll">
          <el-collapse v-model="expandedAreas" class="area-collapse">
            <el-collapse-item v-for="group in areaGroups" :key="group.name" :name="group.name">
              <template #title>
                <div class="area-head">
                  <span class="area-title">{{ group.name }}</span>
                  <span class="area-count">({{ group.online }}/{{ group.total }})</span>
                </div>
              </template>
              <div
                v-for="device in group.devices"
                :key="device.id"
                class="device-row"
                :class="{ active: selectedDeviceId === device.id }"
                @click="selectDevice(device)"
              >
                <span class="dot" :class="{ online: device.deviceStatus === '在线' }" />
                <el-icon class="camera-ico"><VideoCamera /></el-icon>
                <span class="name" :title="device.deviceName">{{ device.deviceName }}</span>
                <button
                  type="button"
                  class="star-btn"
                  :class="{ on: isFavorite(device) }"
                  :title="isFavorite(device) ? '取消收藏' : '收藏'"
                  @click.stop="toggleFavorite(device)"
                >
                  <el-icon>
                    <StarFilled v-if="isFavorite(device)" />
                    <Star v-else />
                  </el-icon>
                </button>
              </div>
            </el-collapse-item>
          </el-collapse>
          <div v-if="!areaGroups.length" class="list-empty">
            {{ favOnly ? '暂无收藏设备' : '暂无设备' }}
          </div>
        </div>
      </aside>

      <button
        type="button"
        class="collapse-handle"
        :title="listCollapsed ? '展开视频列表' : '收起视频列表'"
        @click="listCollapsed = !listCollapsed"
      >
        {{ listCollapsed ? '»' : '«' }}
      </button>

      <section class="playback-main">
        <div class="video-stage">
          <template v-if="selectedDevice">
            <div class="video-watermark left">
              {{ selectedDevice.deviceName }}
            </div>
            <div class="video-watermark right">{{ playbackDate }} {{ currentClock }}</div>
            <div v-if="!currentRecorded" class="video-empty">该时段无录像</div>
          </template>
          <div v-else class="video-empty">请在左侧选择视频设备</div>
        </div>

        <div class="control-bar">
          <span class="control-label">回放日期定位</span>
          <el-date-picker
            v-model="dateInput"
            class="date-input"
            type="date"
            value-format="YYYY-MM-DD"
            :clearable="false"
            :prefix-icon="Calendar"
            placeholder="选择日期"
            aria-label="回放日期定位"
          />
          <span class="control-label">回放时间定位</span>
          <el-time-picker
            v-model="timeInput"
            class="time-input"
            value-format="HH:mm:ss"
            :clearable="false"
            :prefix-icon="Clock"
            placeholder="选择时间"
            aria-label="回放时间定位"
          />
          <el-button type="primary" class="confirm-btn" @click="applyPosition">确定</el-button>

          <div class="channel-status">
            <div class="channel-rows">
              <span class="up">↑ {{ channelStatus.upload }}</span>
              <span class="down">↓ {{ channelStatus.download }}</span>
            </div>
            <div class="coverage-ring" :style="{ '--pct': `${coveragePercent}%` }">
              <span>{{ coveragePercent }}%</span>
            </div>
          </div>
        </div>

        <div class="timeline">
          <div class="timeline-tip" :style="markerTipStyle">{{ currentClock }}</div>
          <div
            ref="trackRef"
            class="timeline-track"
            role="slider"
            aria-label="回放时间轴"
            :aria-valuenow="currentSecond"
            aria-valuemin="0"
            :aria-valuemax="SECONDS_PER_DAY - 1"
            @pointerdown="onTrackPointerDown"
          >
            <span
              v-for="seg in timelineSegments"
              :key="seg.key"
              class="seg"
              :style="{ left: `${seg.left}%`, width: `${seg.width}%` }"
            />
            <i
              v-for="(dot, index) in timelineDots"
              :key="`dot-${index}`"
              class="tick"
              :style="{ left: `${dot}%` }"
            />
            <span class="marker" :style="{ left: `${markerPercent}%` }">
              <i class="marker-handle" />
            </span>
          </div>
          <div class="timeline-scale">
            <span
              v-for="(label, index) in SCALE_LABELS"
              :key="label"
              class="scale-label"
              :class="{ first: index === 0, last: index === SCALE_LABELS.length - 1 }"
              :style="{ left: `${(index / (SCALE_LABELS.length - 1)) * 100}%` }"
            >
              {{ label }}
            </span>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.playback-page {
  height: calc(100vh - 160px);
  min-height: 620px;
  background: #fff;
  border: 1px solid var(--ap-border, #e4e7ed);
  border-radius: 8px;
  overflow: hidden;
}

.playback-layout {
  --list-w: 300px;
  position: relative;
  display: grid;
  grid-template-columns: var(--list-w) minmax(0, 1fr);
  height: 100%;
  transition: grid-template-columns 0.2s ease;
}

.playback-layout.collapsed {
  --list-w: 0px;
}

/* ---------- 左侧视频列表 ---------- */
.list-panel {
  display: flex;
  flex-direction: column;
  min-height: 0;
  padding: 12px 12px 12px 14px;
  border-right: 1px solid #f0f2f5;
  overflow: hidden;
}

.panel-search {
  flex-shrink: 0;
  margin-bottom: 12px;
}

.list-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
  flex-shrink: 0;
}

.list-title {
  font-size: 16px;
  font-weight: 600;
  color: #303133;
}

.fav-link {
  border: none;
  background: transparent;
  padding: 0;
  font-size: 12px;
  color: #909399;
  cursor: pointer;
}

.fav-link:hover {
  color: var(--ap-primary);
}

.list-filters {
  display: flex;
  gap: 8px;
  margin-bottom: 6px;
  flex-shrink: 0;
}

.filter-input {
  flex: 1;
  min-width: 0;
}

.status-select {
  width: 88px;
  flex-shrink: 0;
}

.tree-scroll {
  flex: 1;
  min-height: 0;
  overflow: auto;
}

.area-collapse {
  border: none;
  --el-collapse-header-height: 36px;
}

.area-collapse :deep(.el-collapse-item__header) {
  background: transparent;
  border: none;
  font-size: 13px;
  padding-right: 0;
}

.area-collapse :deep(.el-collapse-item__wrap) {
  border: none;
  background: transparent;
}

.area-collapse :deep(.el-collapse-item__content) {
  padding-bottom: 4px;
}

.area-head {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-right: 6px;
}

.area-title {
  color: #303133;
  font-weight: 600;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.area-count {
  color: #909399;
  font-size: 12px;
  flex-shrink: 0;
}

.device-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 7px 6px 7px 10px;
  border-radius: 4px;
  cursor: pointer;
}

.device-row:hover {
  background: #f6f7f9;
}

.device-row.active {
  background: var(--ap-primary-light, #fceef4);
}

.device-row.active .name {
  color: var(--ap-primary);
  font-weight: 600;
}

.dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #c0c4cc;
  flex-shrink: 0;
}

.dot.online {
  background: #67c23a;
}

.camera-ico {
  color: #a8abb2;
  font-size: 14px;
  flex-shrink: 0;
}

.device-row.active .camera-ico {
  color: var(--ap-primary);
}

.name {
  flex: 1;
  min-width: 0;
  font-size: 13px;
  color: #606266;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.star-btn {
  border: none;
  background: transparent;
  padding: 2px;
  display: inline-flex;
  color: #c8cdd6;
  cursor: pointer;
  flex-shrink: 0;
}

.star-btn:hover {
  color: #f5a623;
}

.star-btn.on {
  color: #f5a623;
}

.list-empty {
  padding: 28px 0;
  text-align: center;
  font-size: 13px;
  color: #909399;
}

.collapse-handle {
  position: absolute;
  top: 50%;
  left: calc(var(--list-w) - 11px);
  transform: translateY(-50%);
  z-index: 3;
  width: 22px;
  height: 34px;
  padding: 0;
  border: 1px solid #e4e7ed;
  border-radius: 4px;
  background: #fff;
  color: #909399;
  font-size: 12px;
  line-height: 1;
  cursor: pointer;
  transition: left 0.2s ease;
}

.playback-layout.collapsed .collapse-handle {
  left: 0;
}

.collapse-handle:hover {
  color: var(--ap-primary);
  border-color: var(--el-color-primary-light-7);
}

/* ---------- 右侧播放区 ---------- */
.playback-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
  min-height: 0;
  padding: 10px 14px 12px;
}

.video-stage {
  position: relative;
  flex: 1;
  min-height: 260px;
  background: #000;
  border-radius: 4px;
  overflow: hidden;
}

.video-watermark {
  position: absolute;
  top: 10px;
  font-size: 12px;
  color: rgba(255, 255, 255, 0.62);
  letter-spacing: 0.4px;
  pointer-events: none;
}

.video-watermark.left {
  left: 12px;
}

.video-watermark.right {
  right: 12px;
}

.video-empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 13px;
  color: rgba(255, 255, 255, 0.45);
  pointer-events: none;
}

/* ---------- 定位条 ---------- */
.control-bar {
  flex-shrink: 0;
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 12px;
  padding: 9px 16px;
  border: 1px solid #e6ebf5;
  border-radius: 6px;
  background: linear-gradient(180deg, #f5f8fd 0%, #eef3fb 100%);
}

.control-label {
  font-size: 13px;
  color: #4a5568;
  white-space: nowrap;
}

.date-input {
  width: 182px;
}

.time-input {
  width: 150px;
}

.confirm-btn {
  min-width: 76px;
}

.channel-status {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.channel-rows {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 11px;
  line-height: 1.2;
  white-space: nowrap;
}

.channel-rows .up {
  color: #2f9e44;
}

.channel-rows .down {
  color: #868e96;
}

.coverage-ring {
  --pct: 0%;
  position: relative;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: conic-gradient(#3f7cf5 var(--pct), #e2e8f0 0);
  display: grid;
  place-items: center;
  flex-shrink: 0;
}

.coverage-ring::before {
  content: '';
  position: absolute;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  background: #f4f7fd;
}

.coverage-ring span {
  position: relative;
  z-index: 1;
  font-size: 12px;
  font-weight: 600;
  color: #2f4b8f;
}

/* ---------- 时间轴 ---------- */
.timeline {
  position: relative;
  flex-shrink: 0;
  margin-top: 26px;
  padding-bottom: 2px;
}

.timeline-tip {
  position: absolute;
  top: -26px;
  transform: translateX(-50%);
  padding: 2px 8px;
  border-radius: 3px;
  background: #3f7cf5;
  color: #fff;
  font-size: 12px;
  line-height: 18px;
  white-space: nowrap;
  pointer-events: none;
  z-index: 2;
}

.timeline-track {
  position: relative;
  height: 11px;
  border-radius: 6px;
  background: #dfe3ea;
  cursor: pointer;
  touch-action: none;
}

.timeline-track .seg {
  position: absolute;
  top: 0;
  bottom: 0;
  background: #3f7cf5;
}

.timeline-track .seg:first-of-type {
  border-top-left-radius: 6px;
  border-bottom-left-radius: 6px;
}

.timeline-track .tick {
  position: absolute;
  top: 50%;
  width: 4px;
  height: 4px;
  margin-left: -2px;
  border-radius: 50%;
  background: #fff;
  transform: translateY(-50%);
  pointer-events: none;
}

.marker {
  position: absolute;
  top: -6px;
  bottom: -12px;
  width: 2px;
  margin-left: -1px;
  background: #f5a623;
  pointer-events: none;
  z-index: 1;
}

.marker-handle {
  position: absolute;
  left: 50%;
  bottom: -9px;
  width: 0;
  height: 0;
  transform: translateX(-50%);
  border-left: 6px solid transparent;
  border-right: 6px solid transparent;
  border-bottom: 10px solid #f5a623;
}

.timeline-scale {
  position: relative;
  height: 18px;
  margin-top: 8px;
}

.scale-label {
  position: absolute;
  top: 0;
  transform: translateX(-50%);
  font-size: 12px;
  color: #5b6b8c;
  white-space: nowrap;
}

.scale-label.first {
  transform: none;
}

.scale-label.last {
  transform: translateX(-100%);
}
</style>
