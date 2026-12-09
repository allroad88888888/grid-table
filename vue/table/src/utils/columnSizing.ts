import type { CSSProperties } from 'vue'
import type { ResolvedViewLeafColumn, ViewHeaderGridCell } from '../types'

/**
 * 迭代式弹性列宽分配：部分列触及 maxWidth 封顶后，剩余空间自动再分配给其他未封顶的弹性列。
 */
export function computeEffectiveColumnWidths<T>(
  leafColumns: readonly ResolvedViewLeafColumn<T>[],
  resizedWidths: ReadonlyMap<string, number>,
  containerWidth: number,
): number[] {
  const count = leafColumns.length
  if (count === 0) return []

  const widths = new Array<number>(count)
  let totalBase = 0
  let activeFlexIndices: number[] = []

  for (let i = 0; i < count; i += 1) {
    const col = leafColumns[i]
    const manualWidth = resizedWidths.get(col.key)
    const w =
      manualWidth !== undefined
        ? Math.min(col.effectiveMaxWidth, Math.max(col.effectiveMinWidth, manualWidth))
        : col.baseWidth
    widths[i] = w
    totalBase += w
    if (manualWidth === undefined && col.effectiveFlexGrow > 0 && w < col.effectiveMaxWidth) {
      activeFlexIndices.push(i)
    }
  }

  let remaining = containerWidth - totalBase
  while (remaining > 1e-6 && activeFlexIndices.length > 0) {
    let totalFlexGrow = 0
    for (let k = 0; k < activeFlexIndices.length; k += 1) {
      totalFlexGrow += leafColumns[activeFlexIndices[k]].effectiveFlexGrow
    }
    if (totalFlexGrow <= 0) break

    let distributedThisRound = 0
    const nextActive: number[] = []

    for (let k = 0; k < activeFlexIndices.length; k += 1) {
      const idx = activeFlexIndices[k]
      const col = leafColumns[idx]
      const share = Math.floor((remaining * col.effectiveFlexGrow) / totalFlexGrow)
      const room = col.effectiveMaxWidth - widths[idx]
      const grant = Math.min(room, share)
      widths[idx] += grant
      distributedThisRound += grant
      if (widths[idx] + 1e-9 < col.effectiveMaxWidth) {
        nextActive.push(idx)
      }
    }

    remaining -= distributedThisRound

    if (distributedThisRound === 0) {
      let grantedAny = false
      const stillActive: number[] = []
      for (let k = 0; k < nextActive.length; k += 1) {
        const idx = nextActive[k]
        const col = leafColumns[idx]
        if (remaining > 1e-6) {
          const room = col.effectiveMaxWidth - widths[idx]
          const grant = Math.min(remaining, 1, room)
          if (grant > 0) {
            widths[idx] += grant
            remaining -= grant
            grantedAny = true
          }
        }
        if (widths[idx] + 1e-9 < col.effectiveMaxWidth) {
          stillActive.push(idx)
        }
      }
      if (!grantedAny) break
      activeFlexIndices = stillActive
      continue
    }

    activeFlexIndices = nextActive
  }

  return widths
}

export interface StickyColumnsMeta {
  stayIndices: number[]
  leftOffsets: Map<number, number>
  rightOffsets: Map<number, number>
  lastLeftFixedIndex: number
  firstRightFixedIndex: number
  leftFixedWidth: number
  rightFixedWidth: number
}

export function computeStickyColumnsMeta<T>(
  leafColumns: readonly ResolvedViewLeafColumn<T>[],
  colWidths: readonly number[],
): StickyColumnsMeta {
  const stayIndices: number[] = []
  const leftOffsets = new Map<number, number>()
  const rightOffsets = new Map<number, number>()
  let lastLeftFixedIndex = -1
  let firstRightFixedIndex = -1

  let accLeft = 0
  for (let i = 0; i < leafColumns.length; i += 1) {
    if (leafColumns[i].fixed === 'left') {
      leftOffsets.set(i, accLeft)
      accLeft += colWidths[i] ?? 0
      stayIndices.push(i)
      lastLeftFixedIndex = i
    }
  }

  let accRight = 0
  for (let i = leafColumns.length - 1; i >= 0; i -= 1) {
    if (leafColumns[i].fixed === 'right') {
      rightOffsets.set(i, accRight)
      accRight += colWidths[i] ?? 0
      stayIndices.push(i)
      firstRightFixedIndex = i
    }
  }

  stayIndices.sort((a, b) => a - b)

  return {
    stayIndices,
    leftOffsets,
    rightOffsets,
    lastLeftFixedIndex,
    firstRightFixedIndex,
    leftFixedWidth: accLeft,
    rightFixedWidth: accRight,
  }
}

/**
 * 在 core 完成基础滚动后，针对被左/右固定列遮挡的非固定列微调横向 scrollLeft，确保目标格落入可视安全区
 */
export function adjustScrollLeftForFixedColumns<T>(params: {
  gridEl: HTMLElement | null | undefined
  columnIndex: number
  leafColumns: readonly ResolvedViewLeafColumn<T>[]
  colWidths: readonly number[]
  stickyMeta: StickyColumnsMeta
}): void {
  const { gridEl, columnIndex, leafColumns, colWidths, stickyMeta } = params
  if (!gridEl) return
  const col = leafColumns[columnIndex]
  if (!col || col.fixed) return
  if (stickyMeta.leftFixedWidth <= 0 && stickyMeta.rightFixedWidth <= 0) return

  let colLeft = 0
  for (let i = 0; i < columnIndex; i += 1) {
    colLeft += colWidths[i] ?? 0
  }
  const colRight = colLeft + (colWidths[columnIndex] ?? 0)

  const viewportWidth = gridEl.clientWidth
  const usableWidth = viewportWidth - stickyMeta.leftFixedWidth - stickyMeta.rightFixedWidth
  if (usableWidth <= 0) return

  const visibleLeft = gridEl.scrollLeft + stickyMeta.leftFixedWidth
  const visibleRight = gridEl.scrollLeft + viewportWidth - stickyMeta.rightFixedWidth
  const maxScroll = Math.max(0, gridEl.scrollWidth - viewportWidth)

  if (colLeft < visibleLeft) {
    gridEl.scrollLeft = Math.max(0, Math.min(maxScroll, colLeft - stickyMeta.leftFixedWidth))
  } else if (colRight > visibleRight) {
    const targetLeft = colRight - (viewportWidth - stickyMeta.rightFixedWidth)
    gridEl.scrollLeft = Math.max(0, Math.min(maxScroll, targetLeft))
  }
}

export function buildCumulativeOffsets(sizes: readonly number[]): number[] {
  const offsets = new Array<number>(sizes.length + 1)
  offsets[0] = 0
  let sum = 0
  for (let i = 0; i < sizes.length; i += 1) {
    sum += sizes[i]
    offsets[i + 1] = sum
  }
  return offsets
}

/**
 * 表头定位计算：
 * - 固定列（fixed: 'left' | 'right'）使用 CSS Grid 稀疏轨道 + 原生 position: sticky；
 * - 非固定列直接使用 core 的像素偏移绝对定位，使多级分组表头完全不向 tbody 注入常驻列。
 */
export function computeHeaderCellPositionedStyle<T>(params: {
  cell: ViewHeaderGridCell<T>
  stickyMeta: StickyColumnsMeta
  columnSizeList: readonly number[]
  theadSizeList: readonly number[]
  getSpanHeadStyle: (
    rowStart: number,
    rowSpan: number,
    colStart: number,
    colSpan: number,
  ) => CSSProperties
}): CSSProperties {
  const { cell, stickyMeta, columnSizeList, theadSizeList, getSpanHeadStyle } = params
  if (cell.fixed === 'left') {
    const leftOff = stickyMeta.leftOffsets.get(cell.colStart)
    return {
      ...getSpanHeadStyle(cell.rowIndex, cell.rowSpan, cell.colStart, cell.colSpan),
      ...(leftOff !== undefined ? { left: `${leftOff}px` } : undefined),
    }
  }
  if (cell.fixed === 'right') {
    const rightEndIdx = cell.colStart + cell.colSpan - 1
    const rightOff = stickyMeta.rightOffsets.get(rightEndIdx)
    return {
      ...getSpanHeadStyle(cell.rowIndex, cell.rowSpan, cell.colStart, cell.colSpan),
      ...(rightOff !== undefined ? { right: `${rightOff}px` } : undefined),
    }
  }

  const left = columnSizeList[cell.colStart] ?? 0
  const right = columnSizeList[cell.colStart + cell.colSpan] ?? left
  const top = theadSizeList[cell.rowIndex] ?? 0
  const bottom = theadSizeList[cell.rowIndex + cell.rowSpan] ?? top
  return {
    position: 'absolute',
    top: `${top}px`,
    left: `${left}px`,
    width: `${Math.max(0, right - left)}px`,
    height: `${Math.max(0, bottom - top)}px`,
    zIndex: 1,
  }
}
