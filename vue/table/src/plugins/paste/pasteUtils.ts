import type { ResolvedViewLeafColumn } from '../../types'
import type { AreaRange, CellCoord } from '../areaSelected/types'
import { MAX_PASTE_CELLS, type TablePasteApplyResult, type ViewPasteConfig } from './types'

export { commitPasteCandidates, type PendingPasteCandidate } from './pasteCommit'

export interface ResolvedPasteConfig<RecordType> {
  enabled: boolean
  allowSingleCell: boolean
  skipNonEditable: boolean
  maxCells: number
  pasteFormatter?: ViewPasteConfig<RecordType>['pasteFormatter']
  beforePaste?: ViewPasteConfig<RecordType>['beforePaste']
  onError?: ViewPasteConfig<RecordType>['onError']
}

export function resolvePasteConfig<RecordType>(
  raw: boolean | ViewPasteConfig<RecordType> | undefined,
): ResolvedPasteConfig<RecordType> {
  if (!raw) {
    return {
      enabled: false,
      allowSingleCell: true,
      skipNonEditable: true,
      maxCells: MAX_PASTE_CELLS,
    }
  }
  if (raw === true) {
    return {
      enabled: true,
      allowSingleCell: true,
      skipNonEditable: true,
      maxCells: MAX_PASTE_CELLS,
    }
  }
  return {
    enabled: true,
    allowSingleCell: raw.allowSingleCell ?? true,
    skipNonEditable: raw.skipNonEditable ?? true,
    maxCells: Math.max(1, raw.maxCells ?? MAX_PASTE_CELLS),
    pasteFormatter: raw.pasteFormatter,
    beforePaste: raw.beforePaste,
    onError: raw.onError,
  }
}

export function collectSelectableColumns<RecordType>(
  cols: readonly ResolvedViewLeafColumn<RecordType>[],
  startCol: number,
  endColInclusive: number,
): number[] {
  const result: number[] = []
  const clampedStart = Math.max(0, startCol)
  const clampedEnd = Math.min(cols.length - 1, endColInclusive)
  for (let c = clampedStart; c <= clampedEnd; c += 1) {
    if (cols[c] && cols[c].enableSelectArea !== false) {
      result.push(c)
    }
  }
  return result
}

export interface PastePlan {
  isSingleValueFill: boolean
  targetRowCount: number
  targetColIndices: number[]
  plannedCells: number
}

/**
 * 在物化大矩阵前预先计算本次粘贴的目标行列索引与受影响格数，
 * 确保单值填充多格选区时跳过 enableSelectArea: false 列并在超限时零内存分配直接拦截。
 */
export function buildPastePlan<RecordType>(params: {
  matrix: string[][]
  anchor: CellCoord
  snapArea: AreaRange | null
  snapRowCount: number
  snapCols: readonly ResolvedViewLeafColumn<RecordType>[]
}): PastePlan {
  const { matrix, anchor, snapArea, snapRowCount, snapCols } = params
  const isSingleValueFill =
    matrix.length === 1 &&
    matrix[0].length === 1 &&
    snapArea !== null &&
    (snapArea.rowEndIndex > snapArea.rowStartIndex ||
      snapArea.columnEndIndex > snapArea.columnStartIndex)

  const startRow = Math.max(0, anchor.rowIndex)
  const maxMatrixCols = matrix.reduce((m, r) => Math.max(m, r.length), 0)

  let targetColIndices: number[]
  let targetRowCount: number
  if (isSingleValueFill && snapArea) {
    const endRow = Math.min(snapRowCount - 1, snapArea.rowEndIndex)
    targetRowCount = Math.max(0, endRow - startRow + 1)
    targetColIndices = collectSelectableColumns(
      snapCols,
      snapArea.columnStartIndex,
      snapArea.columnEndIndex,
    )
  } else {
    targetRowCount = matrix.length
    const startColDef = snapCols[anchor.columnIndex]
    if (!startColDef) {
      targetColIndices = []
    } else if (startColDef.enableSelectArea === false && !snapArea) {
      targetColIndices = [anchor.columnIndex]
    } else {
      targetColIndices = collectSelectableColumns(
        snapCols,
        anchor.columnIndex,
        snapCols.length - 1,
      ).slice(0, maxMatrixCols)
    }
  }

  const plannedCells = isSingleValueFill
    ? targetRowCount * targetColIndices.length
    : matrix.reduce((sum, r) => sum + r.length, 0)

  return {
    isSingleValueFill,
    targetRowCount,
    targetColIndices,
    plannedCells,
  }
}

export function buildLimitedPasteResult<RecordType>(
  anchor: CellCoord,
  cellCount: number,
): TablePasteApplyResult<RecordType> {
  return {
    tsv: null,
    matrix: [],
    startRowIndex: anchor.rowIndex,
    startColumnIndex: anchor.columnIndex,
    changes: [],
    appliedCount: 0,
    skippedCount: cellCount,
    area: null,
    limited: true,
    cellCount,
  }
}
