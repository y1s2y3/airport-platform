import { nextTick, ref, shallowRef } from 'vue'

const tooltipEntries = new WeakMap()
const tooltipId = 'hd-chart-tooltip'

export function vChartTip(element, { value }) {
  element.dataset.hdChartTip = ''
  tooltipEntries.set(element, value)
}

export function useChartTooltip() {
  const chartTooltip = shallowRef(null)
  const chartTooltipElement = ref(null)
  let anchor
  let focusTarget
  let previousDescription
  let point

  function describe(target) {
    if (focusTarget === target) return
    if (focusTarget && previousDescription) focusTarget.setAttribute('aria-describedby', previousDescription)
    else focusTarget?.removeAttribute('aria-describedby')

    focusTarget = target
    previousDescription = target?.getAttribute('aria-describedby')
    if (target) target.setAttribute('aria-describedby', [previousDescription, tooltipId].filter(Boolean).join(' '))
  }

  function hideChartTooltip() {
    describe(null)
    anchor = null
    chartTooltip.value = null
  }

  function positionChartTooltip() {
    const tip = chartTooltipElement.value
    if (!tip || !point) return
    const { offsetWidth: width, offsetHeight: height } = tip
    const gap = 12
    const edge = 8
    const x = point.x + width + gap <= window.innerWidth - edge ? point.x + gap : point.x - width - gap
    const y = point.y + height + gap <= window.innerHeight - edge ? point.y + gap : point.y - height - gap
    const left = Math.max(edge, Math.min(x, window.innerWidth - width - edge))
    const top = Math.max(edge, Math.min(y, window.innerHeight - height - edge))
    tip.style.transform = 'translate(' + left + 'px,' + top + 'px)'
  }

  function show(target, origin, fromKeyboard) {
    const nextAnchor = target.closest('[data-hd-chart-tip]')
    if (!nextAnchor) {
      if (!focusTarget) hideChartTooltip()
      return
    }

    point = origin
    if (anchor !== nextAnchor) {
      anchor = nextAnchor
      chartTooltip.value = tooltipEntries.get(nextAnchor)
      nextTick(positionChartTooltip)
    } else {
      positionChartTooltip()
    }
    describe(fromKeyboard ? target : null)
  }

  function moveChartTooltip(event) {
    if (event.pointerType !== 'touch') show(event.target, { x: event.clientX, y: event.clientY }, false)
  }

  function focusChartTooltip(event) {
    const rect = event.target.getBoundingClientRect()
    show(event.target, { x: rect.right, y: rect.top }, true)
  }

  function blurChartTooltip(event) {
    if (chartTooltip.value && !anchor?.contains(event.relatedTarget)) hideChartTooltip()
  }

  function scrollChartTooltip(event) {
    if (anchor && event.target.contains(anchor)) hideChartTooltip()
  }

  return {
    chartTooltip, chartTooltipElement, moveChartTooltip, focusChartTooltip,
    blurChartTooltip, scrollChartTooltip, hideChartTooltip,
  }
}
