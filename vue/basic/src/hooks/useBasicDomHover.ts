import { onBeforeUnmount, watch, type WatchSource } from 'vue'

export interface UseBasicDomHoverOptions {
  enabled: () => boolean
  getGridEl: () => HTMLElement | null | undefined
  resetDeps: WatchSource<unknown>[]
}

/**
 * 基础表格行悬停高亮（直接操作 DOM 类名，避免鼠标移动触发整表重渲染与 v-memo 失效）
 */
export function useBasicDomHover(options: UseBasicDomHoverOptions) {
  let hoveredRowIndex = -1
  let hoveredCellEls: HTMLElement[] = []

  const clearHoveredRow = () => {
    if (hoveredCellEls.length > 0) {
      for (let i = 0; i < hoveredCellEls.length; i += 1) {
        hoveredCellEls[i].classList.remove('gt-row-hovered')
      }
      hoveredCellEls = []
    }
    hoveredRowIndex = -1
  }

  const applyHoveredRow = (rowIndex: number) => {
    if (!options.enabled() || rowIndex < 0) {
      clearHoveredRow()
      return
    }
    const gridEl = options.getGridEl()
    if (!gridEl) {
      clearHoveredRow()
      return
    }
    if (hoveredRowIndex === rowIndex && hoveredCellEls.length > 0) {
      return
    }
    clearHoveredRow()
    const cells = gridEl.querySelectorAll<HTMLElement>(
      `[data-vgrid-cell][data-row-index="${rowIndex}"]`,
    )
    hoveredRowIndex = rowIndex
    hoveredCellEls = Array.from(cells)
    for (let i = 0; i < hoveredCellEls.length; i += 1) {
      hoveredCellEls[i].classList.add('gt-row-hovered')
    }
  }

  const onPointerMoveRow = (event: MouseEvent) => {
    if (!options.enabled()) return
    const cell = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-vgrid-cell]')
    if (!cell) {
      if (hoveredRowIndex !== -1) {
        clearHoveredRow()
      }
      return
    }
    const r = Number(cell.dataset.rowIndex)
    if (!Number.isNaN(r) && hoveredRowIndex !== r) {
      applyHoveredRow(r)
    }
  }

  watch(options.enabled, (isEnabled) => {
    if (!isEnabled) clearHoveredRow()
  })

  watch(options.resetDeps, () => {
    clearHoveredRow()
  })

  onBeforeUnmount(() => {
    clearHoveredRow()
  })

  return {
    clearHoveredRow,
    onPointerMoveRow,
  }
}
