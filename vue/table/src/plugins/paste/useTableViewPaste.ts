import {
  formatToTsv,
  isEditableEventTarget,
  parseClipboardToMatrixResult,
  parseTextToMatrixResult,
} from '@grid-table-vue/paste'
import { computed, getCurrentScope, onScopeDispose, toValue, watch, type MaybeRefOrGetter } from 'vue'
import type { ResolvedViewLeafColumn, RowKeyValue } from '../../types'
import type { AreaRange, CellCoord } from '../areaSelected/types'
import type { CellChangeItem } from '../edit/types'
import type { FocusPosition } from '../keyboard/types'
import { capturePrePasteSnapshot, collectPasteCandidates } from './pasteExecutor'
import {
  buildLimitedPasteResult,
  buildPastePlan,
  commitPasteCandidates,
  resolvePasteConfig,
} from './pasteUtils'
import type { TablePasteApplyResult, ViewPasteConfig } from './types'

export interface UseTableViewPasteOptions<RecordType> {
  enablePaste: MaybeRefOrGetter<boolean | ViewPasteConfig<RecordType> | undefined>
  isEditing: MaybeRefOrGetter<boolean>
  displayRows: MaybeRefOrGetter<readonly RecordType[]>
  allRecordByKey: MaybeRefOrGetter<ReadonlyMap<RowKeyValue, RecordType>>
  sourceIndexByKey?: MaybeRefOrGetter<ReadonlyMap<RowKeyValue, number>>
  rowKeyToIndex: MaybeRefOrGetter<ReadonlyMap<RowKeyValue, number>>
  leafColumns: MaybeRefOrGetter<readonly ResolvedViewLeafColumn<RecordType>[]>
  allLeafColumnMap: MaybeRefOrGetter<ReadonlyMap<string, ResolvedViewLeafColumn<RecordType>>>
  columnKeyToIndex: MaybeRefOrGetter<ReadonlyMap<string, number>>
  selectedArea: MaybeRefOrGetter<AreaRange | null>
  focusPosition: MaybeRefOrGetter<FocusPosition | null>
  getRecordKey: (record: RecordType, index: number) => RowKeyValue
  getSourceRowKey?: (record: RecordType, index: number) => RowKeyValue
  hasExplicitRowKey?: (record: RecordType) => boolean
  resolveMergeAnchor?: (rowIndex: number, columnIndex: number) => { rowIndex: number; columnIndex: number }
  isCellEditable: (rowIndex: number, columnIndex: number, allowWhenEditDisabled?: boolean) => boolean
  onApplyPasteChanges: (
    changes: CellChangeItem<RecordType>[],
    result: TablePasteApplyResult<RecordType>,
  ) => void
  onUpdateSelectionArea?: (start: CellCoord, end: CellCoord) => void
  onPasteError?: (error: Error) => void
}

/**
 * 表格区域粘贴插件：支持选区/焦点矩阵粘贴、展开前安全上限保护、合并单元格锚点对齐、
 * 禁用/卸载自动取消在途异步粘贴，以及最终提交前的实时目标与冲突复验。
 */
export function useTableViewPaste<RecordType extends Record<string, any>>(
  options: UseTableViewPasteOptions<RecordType>,
) {
  const pasteConfig = computed(() => resolvePasteConfig(toValue(options.enablePaste)))
  let activePasteRunId = 0

  watch(
    () => pasteConfig.value.enabled,
    (enabled) => {
      if (!enabled) activePasteRunId += 1
    },
  )

  if (getCurrentScope()) {
    onScopeDispose(() => {
      activePasteRunId += 1
    })
  }

  const resolveStartAnchor = (explicitAnchor?: CellCoord): CellCoord | null => {
    if (explicitAnchor) return explicitAnchor
    const area = toValue(options.selectedArea)
    if (area) return { rowIndex: area.rowStartIndex, columnIndex: area.columnStartIndex }
    const fp = toValue(options.focusPosition)
    if (fp && fp.region === 'tbody') return { rowIndex: fp.rowIndex, columnIndex: fp.columnIndex }
    return null
  }

  const emitLimitedResult = (anchor: CellCoord, cellCount: number) => {
    const limitedRes = buildLimitedPasteResult<RecordType>(anchor, cellCount)
    options.onApplyPasteChanges([], limitedRes)
    return limitedRes
  }

  const applyMatrix = async (
    rawMatrix: string[][] | null,
    explicitAnchor?: CellCoord,
  ): Promise<TablePasteApplyResult<RecordType> | null> => {
    const cfg = pasteConfig.value
    if (!cfg.enabled || !rawMatrix || rawMatrix.length === 0) return null

    const rawAnchor = resolveStartAnchor(explicitAnchor)
    if (!rawAnchor) return null

    const liveRows = toValue(options.displayRows)
    const liveCols = toValue(options.leafColumns)
    if (liveRows.length === 0 || liveCols.length === 0) return null

    const snapArea = !explicitAnchor ? toValue(options.selectedArea) : null
    const isMultiCellArea =
      snapArea !== null &&
      (snapArea.rowEndIndex > snapArea.rowStartIndex ||
        snapArea.columnEndIndex > snapArea.columnStartIndex)

    // 单格粘贴命中被合并覆盖的子格时，自动对齐到合并锚点，与行内编辑行为一致
    const anchor =
      rawMatrix.length === 1 &&
      rawMatrix[0].length === 1 &&
      !isMultiCellArea &&
      options.resolveMergeAnchor
        ? options.resolveMergeAnchor(rawAnchor.rowIndex, rawAnchor.columnIndex)
        : rawAnchor

    // 在首个 await（含 beforePaste）前冻结目标行列键与旧值快照，防范等待期间原数组 reverse() 或并发写
    const initialPlan = buildPastePlan({
      matrix: rawMatrix,
      anchor,
      snapArea,
      snapRowCount: liveRows.length,
      snapCols: liveCols,
    })
    const preSnapshot = capturePrePasteSnapshot({
      rows: liveRows,
      cols: liveCols,
      startRowIndex: anchor.rowIndex,
      rowCountHint: Math.min(initialPlan.targetRowCount, cfg.maxCells),
      targetColIndices: initialPlan.targetColIndices,
      getRecordKey: options.getRecordKey,
      hasExplicitRowKey: options.hasExplicitRowKey,
    })

    const runId = ++activePasteRunId
    const isRunActive = () => runId === activePasteRunId && pasteConfig.value.enabled
    let matrix = rawMatrix
    if (cfg.beforePaste) {
      const hookResult = await Promise.resolve(
        cfg.beforePaste({
          matrix,
          startRowIndex: anchor.rowIndex,
          startColumnIndex: anchor.columnIndex,
        }),
      )
      if (!isRunActive() || hookResult === false) return null
      if (Array.isArray(hookResult)) matrix = hookResult
    }
    if (matrix.length === 0) return null

    const plan = buildPastePlan({
      matrix,
      anchor,
      snapArea,
      snapRowCount: preSnapshot.rowCount,
      snapCols: preSnapshot.cols,
    })

    if (plan.plannedCells > cfg.maxCells) {
      return emitLimitedResult(anchor, plan.plannedCells)
    }

    // 若 beforePaste 扩展了行数或列数，按当前实时视图仅对新增的目标格补齐快照，原目标格保持 await 前快照
    if (plan.targetRowCount > initialPlan.targetRowCount || plan.targetColIndices.length > initialPlan.targetColIndices.length) {
      const extraSnap = capturePrePasteSnapshot({
        rows: toValue(options.displayRows),
        cols: preSnapshot.cols,
        startRowIndex: anchor.rowIndex,
        rowCountHint: plan.targetRowCount,
        targetColIndices: plan.targetColIndices,
        getRecordKey: options.getRecordKey,
        hasExplicitRowKey: options.hasExplicitRowKey,
      })
      extraSnap.rowsByIndex.forEach((entry, idx) => {
        const existing = preSnapshot.rowsByIndex.get(idx)
        if (!existing) {
          preSnapshot.rowsByIndex.set(idx, entry)
        } else {
          entry.cellValues.forEach((v, k) => {
            if (!existing.cellValues.has(k)) existing.cellValues.set(k, v)
          })
        }
      })
    }

    const effectiveMatrix: string[][] = plan.isSingleValueFill
      ? Array.from({ length: plan.targetRowCount }, () =>
          Array.from({ length: plan.targetColIndices.length }, () => matrix[0][0]),
        )
      : matrix

    const collected = await collectPasteCandidates({
      effectiveMatrix,
      plan,
      startRowIndex: anchor.rowIndex,
      preSnapshot,
      cfg,
      allRecordByKey: options.allRecordByKey,
      rowKeyToIndex: options.rowKeyToIndex,
      allLeafColumnMap: options.allLeafColumnMap,
      columnKeyToIndex: options.columnKeyToIndex,
      resolveMergeAnchor: options.resolveMergeAnchor,
      isCellEditable: options.isCellEditable,
      isRunActive,
    })
    if (!collected || !isRunActive()) return null

    const committed = commitPasteCandidates({
      candidates: collected.candidates,
      allRecordByKey: toValue(options.allRecordByKey),
      sourceIndexByKey: options.sourceIndexByKey ? toValue(options.sourceIndexByKey) : undefined,
      rowKeyToIndex: toValue(options.rowKeyToIndex),
      allLeafColumnMap: toValue(options.allLeafColumnMap),
      columnKeyToIndex: toValue(options.columnKeyToIndex),
      skipNonEditable: cfg.skipNonEditable,
      isCellEditable: options.isCellEditable,
      resolveMergeAnchor: options.resolveMergeAnchor,
      getSourceRowKey: options.getSourceRowKey,
    })

    const result: TablePasteApplyResult<RecordType> = {
      tsv: formatToTsv(effectiveMatrix),
      matrix: effectiveMatrix,
      startRowIndex: anchor.rowIndex,
      startColumnIndex: anchor.columnIndex,
      changes: committed.changes,
      appliedCount: committed.changes.length,
      skippedCount: collected.skippedCount + committed.skippedCount,
      area: committed.area,
      limited: false,
      cellCount: plan.plannedCells,
    }

    options.onApplyPasteChanges(committed.changes, result)
    if (committed.area) {
      options.onUpdateSelectionArea?.(
        { rowIndex: committed.area.rowStartIndex, columnIndex: committed.area.columnStartIndex },
        { rowIndex: committed.area.rowEndIndex, columnIndex: committed.area.columnEndIndex },
      )
    }

    return result
  }

  const handleNativePaste = (event: ClipboardEvent) => {
    if (event.defaultPrevented) return
    const cfg = pasteConfig.value
    if (!cfg.enabled || toValue(options.isEditing)) return

    const activeEl = typeof document !== 'undefined' ? document.activeElement : null
    if (isEditableEventTarget(event.target) || isEditableEventTarget(activeEl)) return
    const anchor = resolveStartAnchor()
    if (!anchor || !event.clipboardData) return

    const parsed = parseClipboardToMatrixResult(event.clipboardData, {
      allowSingleCell: cfg.allowSingleCell,
      maxCells: cfg.maxCells,
    })
    if (parsed.limited) {
      event.preventDefault()
      event.stopPropagation()
      emitLimitedResult(anchor, parsed.cellCount)
      return
    }
    if (!parsed.data || parsed.data.length === 0) return

    event.preventDefault()
    event.stopPropagation()
    applyMatrix(parsed.data).catch((err: unknown) => {
      const errorObj = err instanceof Error ? err : new Error(String(err))
      cfg.onError?.(errorObj)
      options.onPasteError?.(errorObj)
    })
  }

  const pasteText = async (
    text: string,
    anchor?: CellCoord,
  ): Promise<TablePasteApplyResult<RecordType> | null> => {
    const cfg = pasteConfig.value
    if (!cfg.enabled) return null
    const resolvedAnchor = resolveStartAnchor(anchor)
    if (!resolvedAnchor) return null
    const parsed = parseTextToMatrixResult(text, {
      allowSingleCell: cfg.allowSingleCell,
      maxCells: cfg.maxCells,
    })
    if (parsed.limited) {
      return emitLimitedResult(resolvedAnchor, parsed.cellCount)
    }
    return applyMatrix(parsed.data, anchor)
  }

  return {
    pasteConfig,
    handleNativePaste,
    pasteText,
    applyMatrix,
  }
}
