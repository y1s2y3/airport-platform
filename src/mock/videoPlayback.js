/**
 * 视频回放 · 演示数据（纯前端 Mock，无后端）
 *
 * 原型说明：
 * - 录像时段按「设备 + 日期」确定性生成，同一设备同一天多次进入结果一致，刷新不会跳变；
 * - 通道网络速率同样按设备确定性生成，仅用于还原播放器右侧的速率/占用展示；
 * - 收藏为本地 UI 状态（localStorage），按项目隔离，不参与业务台账。
 */

const FAVORITE_STORAGE_KEY = 'video-playback-favorites'

const SECONDS_PER_DAY = 24 * 60 * 60

/** 32 位 FNV-1a 哈希：把任意字符串折算成稳定种子 */
function hashSeed(text) {
  let hash = 0x811c9dc5
  const source = String(text || '')
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return hash >>> 0
}

/** 可复现的伪随机数生成器（same seed -> same sequence） */
function createRandom(seed) {
  let state = seed >>> 0
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function clampSecond(value) {
  if (!Number.isFinite(value)) return 0
  return Math.min(SECONDS_PER_DAY - 1, Math.max(0, Math.round(value)))
}

/**
 * 生成某设备某天的录像时段（秒偏移区间，[start, end)）
 * 形态：白天 3 段左右连续录像，段间留出无录像空档，傍晚后为空白
 */
export function buildPlaybackSegments(deviceId, date) {
  const random = createRandom(hashSeed(`${deviceId}|${date}`))
  const segments = []
  let cursor = Math.round(random() * 12 * 60) // 0~12 分钟内起录
  const blockCount = 3
  for (let i = 0; i < blockCount; i += 1) {
    const length = Math.round((2.6 + random() * 3.4) * 3600) // 2.6~6 小时
    const end = Math.min(cursor + length, SECONDS_PER_DAY - 30)
    if (end - cursor < 30 * 60) break
    segments.push({ start: clampSecond(cursor), end: clampSecond(end) })
    const gap = Math.round((8 + random() * 42) * 60) // 8~50 分钟空档
    cursor = end + gap
    if (cursor > SECONDS_PER_DAY - 30 * 60) break
  }
  return segments
}

/** 某个秒点是否落在录像时段内 */
export function isSecondRecorded(segments, second) {
  const target = clampSecond(second)
  return (segments || []).some((seg) => target >= seg.start && target < seg.end)
}

/** 取离目标秒点最近的录像秒点（目标本身有录像时原样返回） */
export function nearestRecordedSecond(segments, second) {
  const target = clampSecond(second)
  if (!segments || !segments.length) return target
  if (isSecondRecorded(segments, target)) return target
  let best = segments[0].start
  let bestDistance = Infinity
  segments.forEach((seg) => {
    ;[seg.start, Math.max(seg.start, seg.end - 1)].forEach((candidate) => {
      const distance = Math.abs(candidate - target)
      if (distance < bestDistance) {
        bestDistance = distance
        best = candidate
      }
    })
  })
  return clampSecond(best)
}

/** 当日已录像总时长（秒） */
export function totalRecordedSeconds(segments) {
  return (segments || []).reduce((sum, seg) => sum + Math.max(0, seg.end - seg.start), 0)
}

/** 秒偏移 → HH:mm:ss */
export function formatPlaybackClock(second) {
  const value = clampSecond(second)
  const hours = Math.floor(value / 3600)
  const minutes = Math.floor((value % 3600) / 60)
  const seconds = value % 60
  const pad = (n) => String(n).padStart(2, '0')
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`
}

/** HH:mm:ss → 秒偏移（非法输入返回 null） */
export function parsePlaybackClock(text) {
  if (typeof text !== 'string') return null
  const match = text.trim().match(/^(\d{1,2}):(\d{2}):(\d{2})$/)
  if (!match) return null
  const hours = Number(match[1])
  const minutes = Number(match[2])
  const seconds = Number(match[3])
  if (hours > 23 || minutes > 59 || seconds > 59) return null
  return hours * 3600 + minutes * 60 + seconds
}

/** 播放器右上角通道速率（演示数据，按设备稳定） */
export function buildChannelStatus(deviceId) {
  const random = createRandom(hashSeed(`channel|${deviceId}`))
  const upload = (0.8 + random() * 0.9).toFixed(1)
  const download = Math.round(40 + random() * 90)
  return { upload: `${upload} M/s`, download: `${download} K/s` }
}

function readFavoriteMap() {
  try {
    const raw = localStorage.getItem(FAVORITE_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

function writeFavoriteMap(map) {
  try {
    localStorage.setItem(FAVORITE_STORAGE_KEY, JSON.stringify(map))
  } catch {
    /* 存储不可用时忽略：收藏仅为演示态 */
  }
}

/** 当前项目已收藏的设备 id 列表 */
export function getPlaybackFavorites(projectId) {
  if (!projectId) return []
  const map = readFavoriteMap()
  return Array.isArray(map[projectId]) ? [...map[projectId]] : []
}

/** 收藏 / 取消收藏，返回最新收藏列表 */
export function togglePlaybackFavorite(projectId, deviceId) {
  if (!projectId || !deviceId) return []
  const map = readFavoriteMap()
  const current = Array.isArray(map[projectId]) ? map[projectId] : []
  const next = current.includes(deviceId)
    ? current.filter((id) => id !== deviceId)
    : [...current, deviceId]
  map[projectId] = next
  writeFavoriteMap(map)
  return [...next]
}
