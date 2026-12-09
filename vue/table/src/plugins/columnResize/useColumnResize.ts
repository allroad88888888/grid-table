import { onBeforeUnmount, shallowRef, toValue, type MaybeRefOrGetter } from 'vue'
import type { ResolvedViewLeafColumn } from '../../types'
import { formatCellText, readCellValue } from '../../utils/columns'

export interface UseColumnResizeOptions<RecordType> {
  leafColumns: MaybeRefOrGetter<readonly ResolvedViewLeafColumn<RecordType>[]>
  effectiveWidths: MaybeRefOrGetter<readonly number[]>
  rows: MaybeRefOrGetter<readonly RecordType[]>
  getWrapperEl: () => HTMLElement | null
  onResizeEnd?: (columnKey: string, width: number) => void
}

/**
 * 估算单行文本像素宽度（中文/全角字符按 1.85 倍宽度估算，避免依赖 DOM 同步重排）
 */
function estimateTextPixelWidth(text: string): number {
  let units = 0
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i)
    units += code > 255 ? 1.85 : 1
  }
  return Math.ceil(units * 7.6)
}

export function useColumnResize<RecordType>(options: UseColumnResizeOptions<RecordType>) {
  const resizedWidthMap = shallowRef<Map<string, number>>(new Map())
  const draggingColKey = shallowRef<string | null>(null)
  const dragGuideLeft = shallowRef(0)

  let dragStartX = 0
  let dragStartLeft = 0
  let dragStartWidth = 0
  let dragMinWidth = 52
  let dragMaxWidth = Infinity

  const onMouseMove = (event: MouseEvent) => {
    if (!draggingColKey.value) return
    const delta = event.clientX - dragStartX
    const clamped = Math.min(dragMaxWidth, Math.max(dragMinWidth, dragStartWidth + delta))
    dragGuideLeft.value = dragStartLeft + (clamped - dragStartWidth)
  }

  const onMouseUp = (event: MouseEvent) => {
    const colKey = draggingColKey.value
    if (!colKey) return
    const delta = event.clientX - dragStartX
    const nextWidth = Math.round(
      Math.min(dragMaxWidth, Math.max(dragMinWidth, dragStartWidth + delta)),
    )

    const nextMap = new Map(resizedWidthMap.value)
    nextMap.set(colKey, nextWidth)
    resizedWidthMap.value = nextMap
    options.onResizeEnd?.(colKey, nextWidth)

    draggingColKey.value = null
    detachListeners()
  }

  function detachListeners() {
    if (typeof window === 'undefined') return
    window.removeEventListener('mousemove', onMouseMove)
    window.removeEventListener('mouseup', onMouseUp)
  }

  onBeforeUnmount(() => {
    detachListeners()
  })

  const startColumnResize = (event: MouseEvent, colIndex: number) => {
    event.stopPropagation()
    event.preventDefault()
    const wrapperEl = options.getWrapperEl()
    const leaf = toValue(options.leafColumns)[colIndex]
    if (!leaf || !wrapperEl) return

    const handleEl = event.currentTarget as HTMLElement
    const cellRect = handleEl.parentElement?.getBoundingClientRect()
    const wrapRect = wrapperEl.getBoundingClientRect()
    if (!cellRect) return

    draggingColKey.value = leaf.key
    dragStartX = event.clientX
    dragStartWidth = toValue(options.effectiveWidths)[colIndex] ?? leaf.baseWidth
    dragMinWidth = leaf.effectiveMinWidth
    dragMaxWidth = leaf.effectiveMaxWidth
    dragStartLeft = cellRect.right - wrapRect.left
    dragGuideLeft.value = dragStartLeft

    window.addEventListener('mousemove', onMouseMove)
    window.addEventListener('mouseup', onMouseUp)
  }

  const resetSingleColumnWidth = (colKey: string) => {
    if (!resizedWidthMap.value.has(colKey)) return
    const next = new Map(resizedWidthMap.value)
    next.delete(colKey)
    resizedWidthMap.value = next
  }

  const resetColumnWidths = () => {
    resizedWidthMap.value = new Map()
  }

  /**
   * 按采样行与表头标题自动计算最佳列宽（对标 React 侧 autoColumnsSize）
   */
  const autoColumnsSize = (
    fitOptions: { minWidth?: number; maxWidth?: number; padding?: number; sampleSize?: number } = {},
  ) => {
    const { minWidth = 72, maxWidth = 420, padding = 36, sampleSize = 200 } = fitOptions
    const cols = toValue(options.leafColumns)
    const rows = toValue(options.rows)
    const count = Math.min(rows.length, sampleSize)

    const nextMap = new Map(resizedWidthMap.value)
    for (let c = 0; c < cols.length; c += 1) {
      const col = cols[c]
      if (col.internalType) continue
      let maxPx = estimateTextPixelWidth(col.title) + padding + (col.sorter ? 20 : 0) + (col.filterType || col.filterFn ? 20 : 0)
      const dataIndex = col.dataIndex ?? col.key
      for (let r = 0; r < count; r += 1) {
        const text = formatCellText(readCellValue(rows[r], dataIndex))
        const px = estimateTextPixelWidth(text) + padding
        if (px > maxPx) maxPx = px
      }
      const lo = Math.max(minWidth, col.effectiveMinWidth)
      const hi = Math.min(maxWidth, col.effectiveMaxWidth)
      nextMap.set(col.key, Math.round(Math.min(hi, Math.max(lo, maxPx))))
    }
    resizedWidthMap.value = nextMap
  }

  return {
    resizedWidthMap,
    draggingColKey,
    dragGuideLeft,
    startColumnResize,
    resetSingleColumnWidth,
    resetColumnWidths,
    autoColumnsSize,
  }
}
