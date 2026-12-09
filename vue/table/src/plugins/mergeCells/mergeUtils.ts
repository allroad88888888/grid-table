import type { MergeCellsItem, MergeOverlayDescriptor, NormalizedMergeCell } from './types'

export function cellCoordKey(rowIndex: number, columnIndex: number): string {
  return `${rowIndex}:${columnIndex}`
}

export interface MergeIndex {
  normalized: NormalizedMergeCell[]
  /**
   * 按 rowStart 升序排列的合并矩形，配合 prefixMaxRowEnd 支持 O(log M + k) 范围查询，
   * 避免为超大合并区逐格物化百万级字符串 Set/Map。
   */
  sortedByRowStart: NormalizedMergeCell[]
  prefixMaxRowEnd: number[]
}

export function buildMergeIndex(
  items: readonly MergeCellsItem[] | undefined,
  rowCount: number,
  columnCount: number,
): MergeIndex {
  const normalized: NormalizedMergeCell[] = []

  if (!items || items.length === 0 || rowCount <= 0 || columnCount <= 0) {
    return { normalized, sortedByRowStart: [], prefixMaxRowEnd: [] }
  }

  for (let i = 0; i < items.length; i += 1) {
    const raw = items[i]
    const rowStart = raw.rowIndex
    const colStart = raw.columnIndex
    if (rowStart < 0 || rowStart >= rowCount || colStart < 0 || colStart >= columnCount) {
      continue
    }

    const rawRowSpan = Math.max(1, raw.rowSpan ?? 1)
    const rawColSpan = Math.max(1, raw.colSpan ?? raw.cloSpan ?? 1)
    if (rawRowSpan === 1 && rawColSpan === 1) {
      continue
    }

    const rowEnd = Math.min(rowCount - 1, rowStart + rawRowSpan - 1)
    const colEnd = Math.min(columnCount - 1, colStart + rawColSpan - 1)
    const rowSpan = rowEnd - rowStart + 1
    const colSpan = colEnd - colStart + 1
    if (rowSpan === 1 && colSpan === 1) {
      continue
    }

    normalized.push({
      id: `merge-${rowStart}-${colStart}-${rowSpan}x${colSpan}`,
      rowStart,
      rowEnd,
      colStart,
      colEnd,
      rowSpan,
      colSpan,
    })
  }

  const sortedByRowStart = [...normalized].sort(
    (a, b) => a.rowStart - b.rowStart || a.colStart - b.colStart,
  )
  const prefixMaxRowEnd = new Array<number>(sortedByRowStart.length)
  let maxEnd = -1
  for (let i = 0; i < sortedByRowStart.length; i += 1) {
    if (sortedByRowStart[i].rowEnd > maxEnd) {
      maxEnd = sortedByRowStart[i].rowEnd
    }
    prefixMaxRowEnd[i] = maxEnd
  }

  return { normalized, sortedByRowStart, prefixMaxRowEnd }
}

/**
 * 在 O(log M + 命中行区间数) 内查找覆盖指定物理坐标的首个合并矩形
 */
export function findMergeForCell(
  index: MergeIndex,
  rowIndex: number,
  columnIndex: number,
): NormalizedMergeCell | null {
  const { sortedByRowStart, prefixMaxRowEnd } = index
  const len = sortedByRowStart.length
  if (len === 0) return null

  // 二分定位最后一个 rowStart <= rowIndex 的下标
  let lo = 0
  let hi = len - 1
  let upper = -1
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1
    if (sortedByRowStart[mid].rowStart <= rowIndex) {
      upper = mid
      lo = mid + 1
    } else {
      hi = mid - 1
    }
  }
  if (upper < 0) return null

  for (let i = upper; i >= 0; i -= 1) {
    if (prefixMaxRowEnd[i] < rowIndex) {
      break
    }
    const m = sortedByRowStart[i]
    if (rowIndex <= m.rowEnd && columnIndex >= m.colStart && columnIndex <= m.colEnd) {
      return m
    }
  }
  return null
}

export function isCellInMerge(
  index: MergeIndex,
  rowIndex: number,
  columnIndex: number,
): boolean {
  return findMergeForCell(index, rowIndex, columnIndex) !== null
}

export function resolveMergeAnchor(
  index: MergeIndex,
  rowIndex: number,
  columnIndex: number,
): { rowIndex: number; columnIndex: number } {
  const merge = findMergeForCell(index, rowIndex, columnIndex)
  if (!merge) return { rowIndex, columnIndex }
  return { rowIndex: merge.rowStart, columnIndex: merge.colStart }
}

/**
 * 计算与当前可视行列区间有交集的 Merge Overlay 描述符（Overlay 渲染层核心）
 */
export function computeVisibleMergeOverlays(params: {
  normalizedMerges: readonly NormalizedMergeCell[]
  sortedByRowStart?: readonly NormalizedMergeCell[]
  prefixMaxRowEnd?: readonly number[]
  visibleRows: readonly number[]
  visibleCols: readonly number[]
  rowOffsets: readonly number[]
  colOffsets: readonly number[]
  theadHeight: number
  tbodyViewportHeight: number
  stickyMergeCell: boolean
  leftFixedOffsets: ReadonlyMap<number, number>
  rightFixedOffsets: ReadonlyMap<number, number>
}): MergeOverlayDescriptor[] {
  const {
    normalizedMerges,
    sortedByRowStart,
    prefixMaxRowEnd,
    visibleRows,
    visibleCols,
    rowOffsets,
    colOffsets,
    theadHeight,
    tbodyViewportHeight,
    stickyMergeCell,
    leftFixedOffsets,
    rightFixedOffsets,
  } = params

  const useIndexedScan =
    Boolean(sortedByRowStart && prefixMaxRowEnd && sortedByRowStart.length === prefixMaxRowEnd.length)
  const sourceList = useIndexedScan ? sortedByRowStart! : normalizedMerges

  if (
    sourceList.length === 0 ||
    visibleRows.length === 0 ||
    visibleCols.length === 0
  ) {
    return []
  }

  let minVisibleRow = visibleRows[0]
  let maxVisibleRow = visibleRows[0]
  for (let k = 1; k < visibleRows.length; k += 1) {
    const vr = visibleRows[k]
    if (vr < minVisibleRow) minVisibleRow = vr
    if (vr > maxVisibleRow) maxVisibleRow = vr
  }

  const candidateMerges: NormalizedMergeCell[] = []
  if (useIndexedScan) {
    // 二分定位最后一个 rowStart <= maxVisibleRow 的区间，再借助 prefixMaxRowEnd 提前剪枝
    let lo = 0
    let hi = sourceList.length - 1
    let upper = -1
    while (lo <= hi) {
      const mid = (lo + hi) >>> 1
      if (sourceList[mid].rowStart <= maxVisibleRow) {
        upper = mid
        lo = mid + 1
      } else {
        hi = mid - 1
      }
    }
    for (let i = upper; i >= 0; i -= 1) {
      if (prefixMaxRowEnd![i] < minVisibleRow) break
      const m = sourceList[i]
      if (m.rowEnd >= minVisibleRow) {
        candidateMerges.push(m)
      }
    }
    candidateMerges.reverse()
  }

  const mergesToCheck = useIndexedScan ? candidateMerges : normalizedMerges
  const result: MergeOverlayDescriptor[] = []

  for (let i = 0; i < mergesToCheck.length; i += 1) {
    const m = mergesToCheck[i]
    let rowIntersects = false
    for (let k = 0; k < visibleRows.length; k += 1) {
      const vr = visibleRows[k]
      if (vr >= m.rowStart && vr <= m.rowEnd) {
        rowIntersects = true
        break
      }
    }
    if (!rowIntersects) continue

    let allLeftFixed = true
    let allRightFixed = true
    for (let c = m.colStart; c <= m.colEnd; c += 1) {
      if (!leftFixedOffsets.has(c)) allLeftFixed = false
      if (!rightFixedOffsets.has(c)) allRightFixed = false
    }

    const fixed: 'left' | 'right' | undefined = allLeftFixed
      ? 'left'
      : allRightFixed
        ? 'right'
        : undefined

    if (!fixed) {
      let colIntersects = false
      for (let k = 0; k < visibleCols.length; k += 1) {
        const vc = visibleCols[k]
        if (vc >= m.colStart && vc <= m.colEnd) {
          colIntersects = true
          break
        }
      }
      if (!colIntersects) continue
    }

    const top = rowOffsets[m.rowStart] ?? 0
    const bottom = rowOffsets[m.rowEnd + 1] ?? top
    const left = colOffsets[m.colStart] ?? 0
    const right = colOffsets[m.colEnd + 1] ?? left
    const height = Math.max(0, bottom - top)
    const width = Math.max(0, right - left)

    const isStickyTall =
      stickyMergeCell && tbodyViewportHeight > 0 && height > tbodyViewportHeight

    const stickyHorizontalOffset =
      fixed === 'left'
        ? (leftFixedOffsets.get(m.colStart) ?? left)
        : fixed === 'right'
          ? (rightFixedOffsets.get(m.colEnd) ?? 0)
          : 0

    result.push({
      ...m,
      top,
      left,
      width,
      height,
      isStickyTall,
      stickyTop: theadHeight,
      stickyHeight: isStickyTall ? tbodyViewportHeight : height,
      fixed,
      stickyHorizontalOffset,
    })
  }

  return result
}
