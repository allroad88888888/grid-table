import type { CellCoord } from '../areaSelected/types'
import type { FocusPosition, NavigationDirection } from './types'

export function clampCoordToBounds(
  coord: CellCoord | null,
  rows: number,
  cols: number,
): CellCoord | null {
  if (!coord || rows <= 0 || cols <= 0) return null
  if (coord.rowIndex < rows && coord.columnIndex < cols && coord.rowIndex >= 0 && coord.columnIndex >= 0) {
    return coord
  }
  return {
    rowIndex: Math.min(Math.max(0, coord.rowIndex), rows - 1),
    columnIndex: Math.min(Math.max(0, coord.columnIndex), cols - 1),
  }
}

export function clampFocusToBounds(
  pos: FocusPosition | null,
  rows: number,
  cols: number,
  headRows: number,
): FocusPosition | null {
  if (!pos || cols <= 0) return null
  const maxRow = pos.region === 'thead' ? headRows - 1 : rows - 1
  if (maxRow < 0) return null
  if (pos.rowIndex >= 0 && pos.rowIndex <= maxRow && pos.columnIndex >= 0 && pos.columnIndex < cols) {
    return pos
  }
  return {
    region: pos.region,
    rowIndex: Math.min(Math.max(0, pos.rowIndex), maxRow),
    columnIndex: Math.min(Math.max(0, pos.columnIndex), cols - 1),
  }
}

export function computeNextFocusPosition(params: {
  current: FocusPosition
  direction: NavigationDirection
  extendSelection: boolean
  rows: number
  cols: number
  headRows: number
}): FocusPosition {
  const { current, direction, extendSelection, rows, cols, headRows } = params
  let nextRegion = current.region
  if (nextRegion === 'tbody' && rows <= 0 && headRows > 0) nextRegion = 'thead'
  else if (nextRegion === 'thead' && headRows <= 0 && rows > 0) nextRegion = 'tbody'
  const curMaxRow = nextRegion === 'thead' ? headRows - 1 : rows - 1
  let nextRow = Math.min(Math.max(0, current.rowIndex), Math.max(0, curMaxRow))
  let nextCol = Math.min(Math.max(0, current.columnIndex), cols - 1)

  switch (direction) {
    case 'up':
      if (nextRow > 0) {
        nextRow -= 1
      } else if (nextRegion === 'tbody' && headRows > 0 && !extendSelection) {
        nextRegion = 'thead'
        nextRow = headRows - 1
      }
      break
    case 'down':
      if (nextRow < curMaxRow) {
        nextRow += 1
      } else if (nextRegion === 'thead' && rows > 0) {
        nextRegion = 'tbody'
        nextRow = 0
      }
      break
    case 'left':
      if (nextCol > 0) nextCol -= 1
      break
    case 'right':
      if (nextCol < cols - 1) nextCol += 1
      break
    case 'home':
      nextCol = 0
      break
    case 'end':
      nextCol = cols - 1
      break
    case 'ctrlHome':
      nextRegion = rows > 0 ? 'tbody' : 'thead'
      nextRow = 0
      nextCol = 0
      break
    case 'ctrlEnd':
      nextRegion = rows > 0 ? 'tbody' : 'thead'
      nextRow = Math.max(0, (rows > 0 ? rows : headRows) - 1)
      nextCol = cols - 1
      break
    case 'pageUp':
      nextRow = Math.max(0, nextRow - 20)
      break
    case 'pageDown':
      nextRow = Math.min(Math.max(0, curMaxRow), nextRow + 20)
      break
  }

  return { rowIndex: nextRow, columnIndex: nextCol, region: nextRegion }
}
