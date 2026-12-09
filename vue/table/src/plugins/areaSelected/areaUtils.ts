import type { AreaBorderFlags, AreaRange, CellCoord } from './types'

/**
 * 防超大选区物化导致内存爆炸的单元格数量上限（与 React 侧对齐）
 */
export const AREA_CELL_IDS_MATERIALIZE_LIMIT = 200_000

export function normalizeAreaRange(
  start: CellCoord,
  end: CellCoord,
  includeHeader = false,
): AreaRange {
  return {
    rowStartIndex: Math.min(start.rowIndex, end.rowIndex),
    rowEndIndex: Math.max(start.rowIndex, end.rowIndex),
    columnStartIndex: Math.min(start.columnIndex, end.columnIndex),
    columnEndIndex: Math.max(start.columnIndex, end.columnIndex),
    includeHeader,
  }
}

export function getAreaCellCount(area: AreaRange | null | undefined): number {
  if (!area) return 0
  const rows = Math.max(0, area.rowEndIndex - area.rowStartIndex + 1)
  const cols = Math.max(0, area.columnEndIndex - area.columnStartIndex + 1)
  return rows * cols
}

export function isAreaOverLimit(
  area: AreaRange | null | undefined,
  limit = AREA_CELL_IDS_MATERIALIZE_LIMIT,
): boolean {
  return getAreaCellCount(area) > limit
}

export function isCellInArea(
  area: AreaRange | null | undefined,
  rowIndex: number,
  columnIndex: number,
): boolean {
  if (!area) return false
  return (
    rowIndex >= area.rowStartIndex &&
    rowIndex <= area.rowEndIndex &&
    columnIndex >= area.columnStartIndex &&
    columnIndex <= area.columnEndIndex
  )
}

export function getAreaBorderFlags(
  area: AreaRange | null | undefined,
  rowIndex: number,
  columnIndex: number,
): AreaBorderFlags {
  if (!isCellInArea(area, rowIndex, columnIndex) || !area) {
    return { inArea: false, top: false, bottom: false, left: false, right: false }
  }
  return {
    inArea: true,
    top: rowIndex === area.rowStartIndex,
    bottom: rowIndex === area.rowEndIndex,
    left: columnIndex === area.columnStartIndex,
    right: columnIndex === area.columnEndIndex,
  }
}

export function clampAreaRange(
  area: AreaRange | null,
  rowCount: number,
  columnCount: number,
): AreaRange | null {
  if (!area || rowCount <= 0 || columnCount <= 0) return null
  const rStart = Math.max(0, Math.min(rowCount - 1, area.rowStartIndex))
  const rEnd = Math.max(rStart, Math.min(rowCount - 1, area.rowEndIndex))
  const cStart = Math.max(0, Math.min(columnCount - 1, area.columnStartIndex))
  const cEnd = Math.max(cStart, Math.min(columnCount - 1, area.columnEndIndex))
  return {
    rowStartIndex: rStart,
    rowEndIndex: rEnd,
    columnStartIndex: cStart,
    columnEndIndex: cEnd,
    includeHeader: area.includeHeader,
  }
}
