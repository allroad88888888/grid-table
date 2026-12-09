import type { ResolvedViewLeafColumn, RowKeyValue } from '../../types'
import { readCellValue } from '../../utils/columns'
import type { AreaRange } from '../areaSelected/types'
import { findConflictingPrimaryKeyRows } from '../edit/primaryKeyGuard'
import { getRecordToken } from '../edit/recordIdentity'
import type { CellChangeItem } from '../edit/types'

export interface PendingPasteCandidate {
  rowKey: RowKeyValue
  colKey: string
  rowToken?: symbol
  usesIndexFallback: boolean
  expectedOldValue: unknown
  nextValue: unknown
}

/**
 * 异步格式化结束后，在最终提交前同步复验所有候选单元格的存活态、血统令牌、合并归属、可编辑态、值冲突与主键唯一性
 */
export function commitPasteCandidates<RecordType extends Record<string, any>>(params: {
  candidates: readonly PendingPasteCandidate[]
  allRecordByKey: ReadonlyMap<RowKeyValue, RecordType>
  sourceIndexByKey?: ReadonlyMap<RowKeyValue, number>
  rowKeyToIndex: ReadonlyMap<RowKeyValue, number>
  allLeafColumnMap: ReadonlyMap<string, ResolvedViewLeafColumn<RecordType>>
  columnKeyToIndex: ReadonlyMap<string, number>
  skipNonEditable: boolean
  isCellEditable: (rowIndex: number, columnIndex: number, allowWhenEditDisabled?: boolean) => boolean
  resolveMergeAnchor?: (rowIndex: number, columnIndex: number) => { rowIndex: number; columnIndex: number }
  getSourceRowKey?: (record: RecordType, index: number) => RowKeyValue
}): {
  changes: CellChangeItem<RecordType>[]
  skippedCount: number
  area: AreaRange | null
} {
  const {
    candidates,
    allRecordByKey,
    sourceIndexByKey,
    rowKeyToIndex,
    allLeafColumnMap,
    columnKeyToIndex,
    skipNonEditable,
    isCellEditable,
    resolveMergeAnchor,
    getSourceRowKey,
  } = params

  const changes: CellChangeItem<RecordType>[] = []
  let skippedCount = 0
  let minRowIdx = Infinity
  let maxRowIdx = -1
  let minColIdx = Infinity
  let maxColIdx = -1

  for (let i = 0; i < candidates.length; i += 1) {
    const cand = candidates[i]
    const record = allRecordByKey.get(cand.rowKey)
    const liveRowIdx = rowKeyToIndex.get(cand.rowKey)
    const column = allLeafColumnMap.get(cand.colKey)
    const liveColIdx = columnKeyToIndex.get(cand.colKey)

    if (!record || liveRowIdx === undefined || !column || liveColIdx === undefined) {
      skippedCount += 1
      continue
    }
    if (cand.usesIndexFallback && cand.rowToken && getRecordToken(record) !== cand.rowToken) {
      skippedCount += 1
      continue
    }
    if (column.internalType || column.enableSelectArea === false) {
      skippedCount += 1
      continue
    }
    if (resolveMergeAnchor) {
      const merged = resolveMergeAnchor(liveRowIdx, liveColIdx)
      if (merged.rowIndex !== liveRowIdx || merged.columnIndex !== liveColIdx) {
        skippedCount += 1
        continue
      }
    }
    if (skipNonEditable && !isCellEditable(liveRowIdx, liveColIdx, true)) {
      skippedCount += 1
      continue
    }

    const dataIndex = column.dataIndex ?? column.key
    const liveOldValue = readCellValue(record, dataIndex)
    if (!Object.is(liveOldValue, cand.expectedOldValue)) {
      skippedCount += 1
      continue
    }

    if (column.validateEdit) {
      const valid = column.validateEdit({
        value: cand.nextValue,
        oldValue: liveOldValue,
        record,
        rowIndex: liveRowIdx,
        column,
      })
      if (valid === false || typeof valid === 'string') {
        skippedCount += 1
        continue
      }
    }

    if (liveRowIdx < minRowIdx) minRowIdx = liveRowIdx
    if (liveRowIdx > maxRowIdx) maxRowIdx = liveRowIdx
    if (liveColIdx < minColIdx) minColIdx = liveColIdx
    if (liveColIdx > maxColIdx) maxColIdx = liveColIdx

    if (!Object.is(liveOldValue, cand.nextValue)) {
      changes.push({
        rowKey: cand.rowKey,
        rowIndex: liveRowIdx,
        columnKey: column.key,
        columnIndex: liveColIdx,
        dataIndex,
        oldValue: liveOldValue,
        newValue: cand.nextValue,
        record,
        column,
      })
    }
  }

  let finalChanges = changes
  if (getSourceRowKey && changes.length > 0) {
    const conflicts = findConflictingPrimaryKeyRows({
      changes,
      allRecordByKey,
      sourceIndexByKey,
      getSourceRowKey,
    })
    if (conflicts.size > 0) {
      finalChanges = changes.filter((ch) => {
        if (conflicts.has(ch.rowKey)) {
          skippedCount += 1
          return false
        }
        return true
      })
    }
  }

  const area: AreaRange | null =
    maxRowIdx >= minRowIdx && maxColIdx >= minColIdx
      ? {
          rowStartIndex: minRowIdx,
          rowEndIndex: maxRowIdx,
          columnStartIndex: minColIdx,
          columnEndIndex: maxColIdx,
          includeHeader: false,
        }
      : null

  return { changes: finalChanges, skippedCount, area }
}
