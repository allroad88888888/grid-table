import type { Store } from '@einfach/core'
import { useAtomValue, useSetAtom } from '@einfach/vue'
import { onBeforeUnmount, shallowRef, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { selectedAreaAtom } from '../../state/store'
import { normalizeAreaRange } from './areaUtils'
import type { AreaRange, CellCoord } from './types'

export interface UseAreaSelectedOptions {
  enabled: MaybeRefOrGetter<boolean>
  rowCount: MaybeRefOrGetter<number>
  columnCount: MaybeRefOrGetter<number>
  isColumnSelectable?: (columnIndex: number) => boolean
  getScrollContainer?: () => HTMLElement | null | undefined
  getHeaderHeight?: () => number
  onAreaChange?: (area: AreaRange | null) => void
}

const EDGE_THRESHOLD = 40
const MAX_AUTO_SCROLL_SPEED = 18

export function useAreaSelected(store: Store, options: UseAreaSelectedOptions) {
  const selectedArea = useAtomValue(selectedAreaAtom, { store })
  const setSelectedAreaAtom = useSetAtom(selectedAreaAtom, { store })

  const isDragging = shallowRef(false)
  let anchorCoord: CellCoord | null = null
  let autoScrollRafId: number | null = null
  let lastPointerX = 0
  let lastPointerY = 0

  const commitArea = (next: AreaRange | null) => {
    setSelectedAreaAtom(next)
    options.onAreaChange?.(next)
  }

  const stopAutoScroll = () => {
    if (autoScrollRafId !== null) {
      cancelAnimationFrame(autoScrollRafId)
      autoScrollRafId = null
    }
  }

  const runAutoScrollStep = () => {
    if (!isDragging.value) {
      autoScrollRafId = null
      return
    }
    const container = options.getScrollContainer?.()
    if (!container) {
      autoScrollRafId = null
      return
    }

    const rect = container.getBoundingClientRect()
    const headerHeight =
      options.getHeaderHeight?.() ??
      container.querySelector<HTMLElement>('[data-vgrid-thead]')?.getBoundingClientRect().height ??
      0
    const tbodyTop = rect.top + headerHeight
    let dx = 0
    let dy = 0

    if (lastPointerX < rect.left + EDGE_THRESHOLD) {
      const ratio = Math.min(1, (rect.left + EDGE_THRESHOLD - lastPointerX) / EDGE_THRESHOLD)
      dx = -Math.ceil(ratio * MAX_AUTO_SCROLL_SPEED)
    } else if (lastPointerX > rect.right - EDGE_THRESHOLD) {
      const ratio = Math.min(1, (lastPointerX - (rect.right - EDGE_THRESHOLD)) / EDGE_THRESHOLD)
      dx = Math.ceil(ratio * MAX_AUTO_SCROLL_SPEED)
    }

    if (lastPointerY < tbodyTop + EDGE_THRESHOLD) {
      const ratio = Math.min(1, (tbodyTop + EDGE_THRESHOLD - lastPointerY) / EDGE_THRESHOLD)
      dy = -Math.ceil(ratio * MAX_AUTO_SCROLL_SPEED)
    } else if (lastPointerY > rect.bottom - EDGE_THRESHOLD) {
      const ratio = Math.min(1, (lastPointerY - (rect.bottom - EDGE_THRESHOLD)) / EDGE_THRESHOLD)
      dy = Math.ceil(ratio * MAX_AUTO_SCROLL_SPEED)
    }

    if (dx !== 0) container.scrollLeft += dx
    if (dy !== 0) container.scrollTop += dy

    // 自动滚动推进视口后，按钳制到表体可视边界（表头下方）的指针坐标同步推进拖选终点
    if (dx !== 0 || dy !== 0) {
      const clampedX = Math.min(Math.max(lastPointerX, rect.left + 2), rect.right - 2)
      const minBodyY = Math.min(tbodyTop + 2, rect.bottom - 2)
      const clampedY = Math.min(Math.max(lastPointerY, minBodyY), rect.bottom - 2)
      const rootNode = container.getRootNode?.() as (Document | ShadowRoot) | undefined
      const hitEl = rootNode?.elementFromPoint?.(clampedX, clampedY) as HTMLElement | null
      const cellEl = hitEl?.closest?.('[data-vgrid-cell]') as HTMLElement | null
      if (cellEl && container.contains(cellEl)) {
        const r = Number(cellEl.dataset.rowIndex)
        const c = Number(cellEl.dataset.colIndex)
        if (!Number.isNaN(r) && !Number.isNaN(c)) {
          extendCellSelection(r, c)
        }
      }
    }

    autoScrollRafId = requestAnimationFrame(runAutoScrollStep)
  }

  const onWindowMouseMove = (event: MouseEvent) => {
    if (!isDragging.value) return
    lastPointerX = event.clientX
    lastPointerY = event.clientY
    if (autoScrollRafId === null) {
      autoScrollRafId = requestAnimationFrame(runAutoScrollStep)
    }
  }

  const onWindowMouseUp = () => {
    if (!isDragging.value) return
    isDragging.value = false
    stopAutoScroll()
    detachDragListeners()
  }

  function detachDragListeners() {
    if (typeof window === 'undefined') return
    window.removeEventListener('mousemove', onWindowMouseMove)
    window.removeEventListener('mouseup', onWindowMouseUp)
  }

  onBeforeUnmount(() => {
    stopAutoScroll()
    detachDragListeners()
  })

  // 停用区域选择/复制能力时立即清理旧选区与拖拽状态，防止后续粘贴仍锚定已隐藏的旧选区
  watch(
    () => toValue(options.enabled),
    (enabled) => {
      if (!enabled) {
        clearSelectionArea()
      }
    },
  )

  // 行列缩减时同步钳制或清除越界选区，防止选区指向不存在的单元格
  watch(
    [() => toValue(options.rowCount), () => toValue(options.columnCount)],
    ([rows, cols]) => {
      const curr = selectedArea.value
      if (!curr) return
      if (rows <= 0 || cols <= 0 || curr.rowStartIndex >= rows || curr.columnStartIndex >= cols) {
        clearSelectionArea()
        return
      }
      if (curr.rowEndIndex >= rows || curr.columnEndIndex >= cols) {
        if (anchorCoord) {
          anchorCoord = {
            rowIndex: Math.min(anchorCoord.rowIndex, rows - 1),
            columnIndex: Math.min(anchorCoord.columnIndex, cols - 1),
          }
        }
        commitArea({
          ...curr,
          rowEndIndex: Math.min(curr.rowEndIndex, rows - 1),
          columnEndIndex: Math.min(curr.columnEndIndex, cols - 1),
        })
      }
    },
  )

  const startCellSelection = (
    rowIndex: number,
    columnIndex: number,
    event: MouseEvent,
  ) => {
    if (!toValue(options.enabled)) return
    if (event.button !== 0) return
    if (options.isColumnSelectable && !options.isColumnSelectable(columnIndex)) {
      clearSelectionArea()
      return
    }

    if (event.shiftKey && anchorCoord) {
      commitArea(normalizeAreaRange(anchorCoord, { rowIndex, columnIndex }, false))
      return
    }

    anchorCoord = { rowIndex, columnIndex }
    isDragging.value = true
    lastPointerX = event.clientX
    lastPointerY = event.clientY
    commitArea(normalizeAreaRange(anchorCoord, anchorCoord, false))

    if (typeof window !== 'undefined') {
      window.addEventListener('mousemove', onWindowMouseMove)
      window.addEventListener('mouseup', onWindowMouseUp)
    }
  }

  const extendCellSelection = (rowIndex: number, columnIndex: number, event?: MouseEvent) => {
    if (!toValue(options.enabled) || !isDragging.value || !anchorCoord) return
    if (event && event.buttons !== 1) {
      onWindowMouseUp()
      return
    }
    if (options.isColumnSelectable && !options.isColumnSelectable(columnIndex)) return

    const next = normalizeAreaRange(anchorCoord, { rowIndex, columnIndex }, false)
    const curr = selectedArea.value
    if (
      curr &&
      curr.rowStartIndex === next.rowStartIndex &&
      curr.rowEndIndex === next.rowEndIndex &&
      curr.columnStartIndex === next.columnStartIndex &&
      curr.columnEndIndex === next.columnEndIndex &&
      Boolean(curr.includeHeader) === Boolean(next.includeHeader)
    ) {
      return
    }
    commitArea(next)
  }

  const selectWholeColumn = (columnIndex: number, shiftKey = false) => {
    if (!toValue(options.enabled)) return
    if (options.isColumnSelectable && !options.isColumnSelectable(columnIndex)) {
      clearSelectionArea()
      return
    }
    const rows = toValue(options.rowCount)
    if (rows <= 0) return

    if (shiftKey && anchorCoord) {
      commitArea(
        normalizeAreaRange(
          { rowIndex: 0, columnIndex: anchorCoord.columnIndex },
          { rowIndex: rows - 1, columnIndex },
          true,
        ),
      )
      return
    }

    anchorCoord = { rowIndex: 0, columnIndex }
    commitArea({
      rowStartIndex: 0,
      rowEndIndex: rows - 1,
      columnStartIndex: columnIndex,
      columnEndIndex: columnIndex,
      includeHeader: true,
    })
  }

  const setAreaFromKeyboard = (anchor: CellCoord, focus: CellCoord) => {
    if (!toValue(options.enabled)) return
    anchorCoord = anchor
    commitArea(normalizeAreaRange(anchor, focus, false))
  }

  const selectAllCells = () => {
    if (!toValue(options.enabled)) return
    const rows = toValue(options.rowCount)
    const cols = toValue(options.columnCount)
    if (rows <= 0 || cols <= 0) return
    anchorCoord = { rowIndex: 0, columnIndex: 0 }
    commitArea({
      rowStartIndex: 0,
      rowEndIndex: rows - 1,
      columnStartIndex: 0,
      columnEndIndex: cols - 1,
      includeHeader: false,
    })
  }

  const clearSelectionArea = () => {
    anchorCoord = null
    isDragging.value = false
    stopAutoScroll()
    detachDragListeners()
    commitArea(null)
  }

  return {
    selectedArea,
    isDragging,
    startCellSelection,
    extendCellSelection,
    selectWholeColumn,
    setAreaFromKeyboard,
    selectAllCells,
    clearSelectionArea,
  }
}
