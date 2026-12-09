import { toValue, type MaybeRefOrGetter } from 'vue'
import type { ResolvedViewLeafColumn, RowKeyValue } from '../../types'
import { readCellValue } from '../../utils/columns'
import { getRecordToken } from '../edit/recordIdentity'
import type { PastePlan, PendingPasteCandidate, ResolvedPasteConfig } from './pasteUtils'

export interface PrePasteRowSnapshot {
  rowKey: RowKeyValue
  rowToken?: symbol
  usesIndexFallback: boolean
  cellValues: Map<string, unknown>
}

export interface PrePasteSnapshot<RecordType> {
  rowCount: number
  cols: ResolvedViewLeafColumn<RecordType>[]
  rowsByIndex: Map<number, PrePasteRowSnapshot>
}

/**
 * 在进入任何 await（含 beforePaste）前，对目标行列建立值与身份快照，
 * 防止等待期间原数组原地 reverse()/splice() 或字段并发更新导致写错行或静默覆盖新值。
 */
export function capturePrePasteSnapshot<RecordType>(params: {
  rows: readonly RecordType[]
  cols: readonly ResolvedViewLeafColumn<RecordType>[]
  startRowIndex: number
  rowCountHint: number
  targetColIndices: readonly number[]
  getRecordKey: (record: RecordType, index: number) => RowKeyValue
  hasExplicitRowKey?: (record: RecordType) => boolean
}): PrePasteSnapshot<RecordType> {
  const {
    rows,
    cols,
    startRowIndex,
    rowCountHint,
    targetColIndices,
    getRecordKey,
    hasExplicitRowKey,
  } = params

  const colsCopy = cols.slice()
  const rowsByIndex = new Map<number, PrePasteRowSnapshot>()
  const start = Math.max(0, startRowIndex)
  const end = Math.min(rows.length, start + Math.max(0, rowCountHint))

  for (let r = start; r < end; r += 1) {
    const rec = rows[r]
    const cellValues = new Map<string, unknown>()
    for (let c = 0; c < targetColIndices.length; c += 1) {
      const col = colsCopy[targetColIndices[c]]
      if (!col || col.internalType || col.enableSelectArea === false) continue
      cellValues.set(col.key, readCellValue(rec, col.dataIndex ?? col.key))
    }
    rowsByIndex.set(r, {
      rowKey: getRecordKey(rec, r),
      rowToken: getRecordToken(rec),
      usesIndexFallback: hasExplicitRowKey ? !hasExplicitRowKey(rec) : false,
      cellValues,
    })
  }

  return {
    rowCount: rows.length,
    cols: colsCopy,
    rowsByIndex,
  }
}

export interface TargetCellSnapshot<RecordType> {
  rowKey: RowKeyValue
  colKey: string
  rowToken?: symbol
  usesIndexFallback: boolean
  expectedOldValue: unknown
  rawValue: string
  record: RecordType
  column: ResolvedViewLeafColumn<RecordType>
  liveRowIdx: number
  liveColIdx: number
}

export interface CollectPasteCandidatesParams<RecordType> {
  effectiveMatrix: readonly (readonly string[])[]
  plan: PastePlan
  startRowIndex: number
  preSnapshot: PrePasteSnapshot<RecordType>
  cfg: ResolvedPasteConfig<RecordType>
  allRecordByKey: MaybeRefOrGetter<ReadonlyMap<RowKeyValue, RecordType>>
  rowKeyToIndex: MaybeRefOrGetter<ReadonlyMap<RowKeyValue, number>>
  allLeafColumnMap: MaybeRefOrGetter<ReadonlyMap<string, ResolvedViewLeafColumn<RecordType>>>
  columnKeyToIndex: MaybeRefOrGetter<ReadonlyMap<string, number>>
  resolveMergeAnchor?: (rowIndex: number, columnIndex: number) => { rowIndex: number; columnIndex: number }
  isCellEditable: (rowIndex: number, columnIndex: number, allowWhenEditDisabled?: boolean) => boolean
  isRunActive: () => boolean
}

/**
 * 基于首个 await 前冻结的行列身份与旧值快照执行列解析/异步 pasteFormatter，输出待提交候选集合
 */
export async function collectPasteCandidates<RecordType extends Record<string, any>>(
  params: CollectPasteCandidatesParams<RecordType>,
): Promise<{ candidates: PendingPasteCandidate[]; skippedCount: number } | null> {
  const {
    effectiveMatrix,
    plan,
    startRowIndex,
    preSnapshot,
    cfg,
    allRecordByKey,
    rowKeyToIndex,
    allLeafColumnMap,
    columnKeyToIndex,
    resolveMergeAnchor,
    isCellEditable,
    isRunActive,
  } = params

  const liveRecordMap = toValue(allRecordByKey)
  const liveRowIdxMap = toValue(rowKeyToIndex)
  const liveColMap = toValue(allLeafColumnMap)
  const liveColIdxMap = toValue(columnKeyToIndex)

  const snapshots: TargetCellSnapshot<RecordType>[] = []
  let skippedCount = 0

  for (let rOff = 0; rOff < effectiveMatrix.length; rOff += 1) {
    const snapRowIdx = startRowIndex + rOff
    const rowValues = effectiveMatrix[rOff]
    const rowSnap = preSnapshot.rowsByIndex.get(snapRowIdx)
    if (!rowSnap) {
      skippedCount += rowValues.length
      continue
    }
    const { rowKey, rowToken, usesIndexFallback, cellValues } = rowSnap
    const record = liveRecordMap.get(rowKey)
    const liveRowIdx = liveRowIdxMap.get(rowKey)
    if (!record || liveRowIdx === undefined) {
      skippedCount += rowValues.length
      continue
    }
    if (usesIndexFallback && rowToken && getRecordToken(record) !== rowToken) {
      skippedCount += rowValues.length
      continue
    }

    for (let cOff = 0; cOff < rowValues.length; cOff += 1) {
      const snapColIdx = plan.targetColIndices[cOff]
      if (snapColIdx === undefined || snapColIdx < 0 || snapColIdx >= preSnapshot.cols.length) {
        skippedCount += 1
        continue
      }
      const colKey = preSnapshot.cols[snapColIdx].key
      const column = liveColMap.get(colKey)
      const liveColIdx = liveColIdxMap.get(colKey)
      if (!column || liveColIdx === undefined || column.internalType || column.enableSelectArea === false) {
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
      if (cfg.skipNonEditable && !isCellEditable(liveRowIdx, liveColIdx, true)) {
        skippedCount += 1
        continue
      }

      const dataIndex = column.dataIndex ?? column.key
      const liveVal = readCellValue(record, dataIndex)
      const expectedOldValue = cellValues.has(colKey) ? cellValues.get(colKey) : liveVal
      if (!Object.is(liveVal, expectedOldValue)) {
        skippedCount += 1
        continue
      }

      snapshots.push({
        rowKey,
        colKey,
        rowToken,
        usesIndexFallback,
        expectedOldValue,
        rawValue: rowValues[cOff],
        record,
        column,
        liveRowIdx,
        liveColIdx,
      })
    }
  }

  const candidates: PendingPasteCandidate[] = []
  for (let i = 0; i < snapshots.length; i += 1) {
    const snap = snapshots[i]
    let nextValue: unknown = snap.rawValue
    if (cfg.pasteFormatter) {
      nextValue = await Promise.resolve(
        cfg.pasteFormatter({
          rawValue: snap.rawValue,
          rowIndex: snap.liveRowIdx,
          columnIndex: snap.liveColIdx,
          record: snap.record,
          column: snap.column,
        }),
      )
      if (!isRunActive()) return null
    } else if (snap.column.valueParser) {
      nextValue = snap.column.valueParser({
        rawValue: snap.rawValue,
        oldValue: snap.expectedOldValue,
        record: snap.record,
        rowIndex: snap.liveRowIdx,
        column: snap.column,
      })
    }

    candidates.push({
      rowKey: snap.rowKey,
      colKey: snap.colKey,
      rowToken: snap.rowToken,
      usesIndexFallback: snap.usesIndexFallback,
      expectedOldValue: snap.expectedOldValue,
      nextValue,
    })
  }

  return { candidates, skippedCount }
}
