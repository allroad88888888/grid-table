import { onBeforeUnmount, shallowRef, type ComputedRef, type Ref } from 'vue'
import type { ResolvedLeafColumn } from '../types'

export interface UseBasicColumnResizeOptions<RecordType extends Record<string, any>> {
  wrapperEl: Ref<HTMLDivElement | null>
  leafColumns: ComputedRef<ResolvedLeafColumn<RecordType>[]>
  getColumnWidth: (colIndex: number) => number
  onColumnResize: (columnKey: string, width: number) => void
}

/**
 * 基础表格列宽拖拽（参考线模式：拖动过程零重排，松手一次应用）
 */
export function useBasicColumnResize<RecordType extends Record<string, any>>(
  options: UseBasicColumnResizeOptions<RecordType>,
) {
  const resizedWidthMap = shallowRef<Map<string, number>>(new Map())
  const draggingColKey = shallowRef<string | null>(null)
  const dragGuideLeft = shallowRef(0)

  let dragStartX = 0
  let dragStartLeft = 0
  let dragStartWidth = 0
  let dragMinWidth = 50
  let dragMaxWidth = Infinity

  const onResizeMouseMove = (event: MouseEvent) => {
    if (!draggingColKey.value) return
    const delta = event.clientX - dragStartX
    const clampedWidth = Math.min(dragMaxWidth, Math.max(dragMinWidth, dragStartWidth + delta))
    dragGuideLeft.value = dragStartLeft + (clampedWidth - dragStartWidth)
  }

  const detachDragListeners = () => {
    if (typeof window === 'undefined') return
    window.removeEventListener('mousemove', onResizeMouseMove)
    window.removeEventListener('mouseup', onResizeMouseUp)
  }

  const onResizeMouseUp = (event: MouseEvent) => {
    const colKey = draggingColKey.value
    if (!colKey) return
    const delta = event.clientX - dragStartX
    const nextWidth = Math.round(
      Math.min(dragMaxWidth, Math.max(dragMinWidth, dragStartWidth + delta)),
    )

    const nextMap = new Map(resizedWidthMap.value)
    nextMap.set(colKey, nextWidth)
    resizedWidthMap.value = nextMap
    options.onColumnResize(colKey, nextWidth)

    draggingColKey.value = null
    detachDragListeners()
  }

  onBeforeUnmount(() => {
    detachDragListeners()
  })

  const startColumnResize = (event: MouseEvent, colIndex: number) => {
    event.stopPropagation()
    event.preventDefault()
    const leaf = options.leafColumns.value[colIndex]
    if (!leaf || !options.wrapperEl.value) return

    const handleEl = event.currentTarget as HTMLElement
    const cellRect = handleEl.parentElement?.getBoundingClientRect()
    const wrapRect = options.wrapperEl.value.getBoundingClientRect()
    if (!cellRect) return

    draggingColKey.value = leaf.key
    dragStartX = event.clientX
    dragStartWidth = options.getColumnWidth(colIndex) ?? leaf.baseWidth
    dragMinWidth = leaf.effectiveMinWidth
    dragMaxWidth = leaf.effectiveMaxWidth
    dragStartLeft = cellRect.right - wrapRect.left
    dragGuideLeft.value = dragStartLeft

    window.addEventListener('mousemove', onResizeMouseMove)
    window.addEventListener('mouseup', onResizeMouseUp)
  }

  const resetSingleColumnWidth = (colKey: string) => {
    if (!resizedWidthMap.value.has(colKey)) return
    const next = new Map(resizedWidthMap.value)
    next.delete(colKey)
    resizedWidthMap.value = next
  }

  const resetAllColumnWidths = () => {
    resizedWidthMap.value = new Map()
  }

  return {
    resizedWidthMap,
    draggingColKey,
    dragGuideLeft,
    startColumnResize,
    resetSingleColumnWidth,
    resetAllColumnWidths,
  }
}
