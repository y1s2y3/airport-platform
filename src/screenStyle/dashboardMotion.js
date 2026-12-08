import { onBeforeUnmount, onMounted, provide, ref } from 'vue'

export const dashboardCountProgress = Symbol('dashboard count progress')

export function canAnimateDashboard() {
  return !document.hidden && !window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function scrollDashboardList(list, itemSelector) {
  if (!list || list.matches(':hover, :focus-within')) return

  const [first, second] = list.querySelectorAll(itemSelector)
  if (!second) return
  const step = second.offsetTop - first.offsetTop
  const last = list.scrollHeight - list.clientHeight
  if (step <= 0 || last <= 0) return
  if (list.scrollTop >= last - 1) {
    list.scrollTop = 0
    return
  }
  const next = (Math.round(list.scrollTop / step) + 1) * step
  list.scrollTo({ top: Math.min(next, last), behavior: 'smooth' })
}

export function provideDashboardCountProgress(isActive) {
  const progress = ref(1)
  provide(dashboardCountProgress, progress)

  let frame
  onMounted(() => {
    if (!isActive() || !canAnimateDashboard()) return

    let startedAt
    function update(time) {
      startedAt ??= time
      progress.value = isActive() && canAnimateDashboard() ? Math.min((time - startedAt) / 1150, 1) : 1
      if (progress.value < 1) frame = requestAnimationFrame(update)
    }

    progress.value = 0
    frame = requestAnimationFrame(update)
  })
  onBeforeUnmount(() => cancelAnimationFrame(frame))
}

export function useDashboardPointRotation(map, isPaused, advance) {
  return useDashboardRotation(
    () => isPaused() || map.value?.querySelector('.hd-pin:hover, .hd-point-card:hover, :focus-visible'),
    advance,
  )
}

export function useDashboardRotation(isPaused, advance) {
  let timer
  let nextPointAt
  const holdPoint = () => { nextPointAt = performance.now() + 8000 }

  onMounted(() => {
    holdPoint()
    timer = setInterval(() => {
      if (performance.now() < nextPointAt || isPaused() || !canAnimateDashboard()) return
      advance()
      holdPoint()
    }, 500)
  })
  onBeforeUnmount(() => clearInterval(timer))

  return holdPoint
}
