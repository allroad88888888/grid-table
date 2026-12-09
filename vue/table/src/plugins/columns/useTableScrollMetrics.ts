import { shallowRef, watch, type ComputedRef, type Ref } from 'vue'

/**
 * 同步横向滚动阴影状态与合并单元格所需的滚动偏移 CSS 变量
 */
export function useTableScrollMetrics(options: {
  containerWidth: Ref<number>
  getGridEl: () => HTMLElement | null | undefined
  effectiveColumnWidths: ComputedRef<number[]>
}) {
  const { containerWidth } = options
  const hasLeftShadow = shallowRef(false)
  const hasRightShadow = shallowRef(false)

  const syncScrollMetrics = (
    el: HTMLElement | null | undefined,
    scrollLeft?: number,
    clientWidth?: number,
    scrollWidth?: number,
  ) => {
    const sl = scrollLeft ?? el?.scrollLeft ?? 0
    const cw = clientWidth ?? el?.clientWidth ?? 0
    const sw = scrollWidth ?? el?.scrollWidth ?? 0
    hasLeftShadow.value = sl > 1
    hasRightShadow.value = sl + cw < sw - 1
    const tbodyEl = el?.querySelector<HTMLElement>('[data-vgrid-tbody]')
    if (tbodyEl && el) {
      tbodyEl.style.setProperty('--gtv-scroll-left', `${el.scrollLeft}px`)
      tbodyEl.style.setProperty(
        '--gtv-scroll-right',
        `${Math.max(0, el.scrollWidth - el.clientWidth - el.scrollLeft)}px`,
      )
    }
  }

  const handleGridResize = ({ width }: { width: number; height: number }) => {
    containerWidth.value = width
    const el = options.getGridEl()
    if (el) syncScrollMetrics(el)
  }

  const handleGridScroll = (p: {
    scrollTop: number
    scrollLeft: number
    clientWidth: number
    scrollWidth: number
  }) => {
    syncScrollMetrics(options.getGridEl(), p.scrollLeft, p.clientWidth, p.scrollWidth)
  }

  watch(
    [options.effectiveColumnWidths, containerWidth],
    () => {
      const el = options.getGridEl()
      if (el) syncScrollMetrics(el)
    },
    { flush: 'post' },
  )

  return {
    containerWidth: containerWidth as Ref<number>,
    hasLeftShadow,
    hasRightShadow,
    handleGridResize,
    handleGridScroll,
  }
}
