import type { Store } from '@einfach/core'
import { useAtomValue, useSetAtom } from '@einfach/vue'
import { computed, shallowRef, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import { focusPositionAtom, selectedAreaAtom, selectionAnchorAtom } from '../../state/store'
import type { ResolvedViewLeafColumn, RowKeyValue } from '../../types'
import { normalizeAreaRange } from '../areaSelected/areaUtils'
import type { AreaRange, CellCoord } from '../areaSelected/types'
import type { FocusPosition } from '../keyboard/types'
import type { TablePasteApplyResult, ViewPasteConfig } from '../paste/types'
import { useTableViewPaste } from '../paste/useTableViewPaste'
import type { TreeTableConfig } from '../tree/types'
import { buildNextDataSource, writeCellValueMutable } from './cellValueUtils'
import { computeNextEditCoord } from './editCommitHelpers'
import { findConflictingPrimaryKeyRows } from './primaryKeyGuard'
import { hasExplicitRowKey as checkExplicitRowKey } from './recordIdentity'
import type {
  BatchCellChangePayload,
  CellChangeItem,
  CellEditSource,
  EditMoveDirection,
  EditingCell,
  TableBodyEditContext,
  ViewEditConfig,
} from './types'
import { useCellEdit } from './useCellEdit'
import { useEditHistory } from './useEditHistory'

export interface UseTableEditAndPasteOptions<RecordType> {
  enableEdit: MaybeRefOrGetter<boolean | ViewEditConfig<RecordType> | undefined>
  enablePaste: MaybeRefOrGetter<boolean | ViewPasteConfig<RecordType> | undefined>
  enableSelectArea: MaybeRefOrGetter<boolean>
  enableCopy: MaybeRefOrGetter<boolean>
  dataSource: MaybeRefOrGetter<readonly RecordType[]>
  rowKey: MaybeRefOrGetter<string | ((record: RecordType, index: number) => RowKeyValue)>
  treeConfig: MaybeRefOrGetter<TreeTableConfig<RecordType> | undefined>
  isTreeMode: ComputedRef<boolean>
  displayRows: ComputedRef<RecordType[]>
  allRecordByKey: ComputedRef<ReadonlyMap<RowKeyValue, RecordType>>
  sourceIndexByKey: ComputedRef<ReadonlyMap<RowKeyValue, number>>
  rowKeyToIndex: ComputedRef<ReadonlyMap<RowKeyValue, number>>
  leafColumns: ComputedRef<ResolvedViewLeafColumn<RecordType>[]>
  allLeafColumnMap: ComputedRef<ReadonlyMap<string, ResolvedViewLeafColumn<RecordType>>>
  columnKeyToIndex: ComputedRef<ReadonlyMap<string, number>>
  getRecordKey: (record: RecordType, index: number) => RowKeyValue
  resolveEditTarget?: (rowIndex: number, columnIndex: number) => { rowIndex: number; columnIndex: number }
  getWrapperEl: () => HTMLElement | null
  getFocusTargetEl?: () => HTMLElement | null | undefined
  scrollToCell: (rowIndex: number, columnIndex: number) => void
  onFocusChange: (pos: FocusPosition | null) => void
  onAreaChange: (area: AreaRange | null) => void
  onUpdateDataSource: (nextRows: RecordType[]) => void
  onCellChange: (change: CellChangeItem<RecordType>, source: CellEditSource) => void
  onBatchCellChange: (payload: BatchCellChangePayload<RecordType>) => void
  onPaste: (result: TablePasteApplyResult<RecordType>) => void
  onPasteError?: (error: Error) => void
  onEditStart?: (cell: EditingCell) => void
  onEditCancel?: (cell: EditingCell) => void
}

/**
 * 编排单元格行内编辑、Undo/Redo 历史栈与剪贴板矩阵粘贴的统一组合模块
 */
export function useTableEditAndPaste<RecordType extends Record<string, any>>(
  store: Store,
  options: UseTableEditAndPasteOptions<RecordType>,
) {
  const editVersion = shallowRef(0)
  const selectedArea = useAtomValue(selectedAreaAtom, { store })
  const setSelectedArea = useSetAtom(selectedAreaAtom, { store })
  const focusPosition = useAtomValue(focusPositionAtom, { store })
  const setFocusPosition = useSetAtom(focusPositionAtom, { store })
  const setSelectionAnchor = useSetAtom(selectionAnchorAtom, { store })

  const getSourceRowKey = (record: RecordType, index: number): RowKeyValue => {
    const tCfg = toValue(options.treeConfig)
    if (tCfg?.getRowKey) return tCfg.getRowKey(record, index)
    const rk = toValue(options.rowKey)
    if (typeof rk === 'function') return rk(record, index)
    return (record?.[rk] as RowKeyValue) ?? index
  }

  const isExplicitRecordKey = (record: RecordType): boolean =>
    checkExplicitRowKey(record, toValue(options.rowKey), toValue(options.treeConfig))

  const hasPrimaryKeyConflicts = (changes: readonly CellChangeItem<RecordType>[]): boolean =>
    findConflictingPrimaryKeyRows({
      changes,
      allRecordByKey: options.allRecordByKey.value,
      sourceIndexByKey: options.sourceIndexByKey.value,
      getSourceRowKey,
    }).size > 0

  const validatePrimaryKey = (change: CellChangeItem<RecordType>): boolean | string =>
    hasPrimaryKeyConflicts([change]) ? '主键已存在，无法重复' : true

  const restoreGridFocus = () => {
    ;(options.getFocusTargetEl?.() ?? options.getWrapperEl())?.focus({ preventScroll: true })
  }

  const updateSelectionArea = (start: CellCoord, end: CellCoord) => {
    if (!toValue(options.enableSelectArea) && !toValue(options.enableCopy)) return
    const nextArea = normalizeAreaRange(start, end, false)
    setSelectedArea(nextArea)
    options.onAreaChange(nextArea)
  }

  const moveFocusAfterCommit = (rowIndex: number, columnIndex: number, direction: EditMoveDirection) => {
    const rowCount = options.displayRows.value.length
    const colCount = options.leafColumns.value.length
    if (rowCount <= 0 || colCount <= 0) return

    const coord = computeNextEditCoord(rowIndex, columnIndex, direction, rowCount, colCount)
    const nextPos: FocusPosition = { ...coord, region: 'tbody' }
    setSelectionAnchor(coord)
    setFocusPosition(nextPos)
    options.onFocusChange(nextPos)
    if (toValue(options.enableSelectArea) || toValue(options.enableCopy)) {
      if (options.leafColumns.value[coord.columnIndex]?.enableSelectArea === false) {
        setSelectedArea(null)
        options.onAreaChange(null)
      } else {
        updateSelectionArea(coord, coord)
      }
    }
    options.scrollToCell(coord.rowIndex, coord.columnIndex)
    restoreGridFocus()
  }

  const emitAndApplyChanges = (
    changes: CellChangeItem<RecordType>[],
    source: CellEditSource,
  ) => {
    if (changes.length === 0) return

    if (cellEdit.editConfig.value.mutateRecord) {
      const sourceRecordMap = options.allRecordByKey.value
      for (let i = 0; i < changes.length; i += 1) {
        const ch = changes[i]
        // 排序/过滤树表会浅克隆父节点，仅写回仍存在于数据源中的记录，避免写入已删行游离副本
        const sourceRecord = sourceRecordMap.get(ch.rowKey)
        if (!sourceRecord) continue
        writeCellValueMutable(sourceRecord, ch.dataIndex, ch.newValue, ch.columnKey)
        if (ch.record !== sourceRecord) {
          writeCellValueMutable(ch.record, ch.dataIndex, ch.newValue, ch.columnKey)
        }
      }
      editVersion.value += 1
      options.onUpdateDataSource([...toValue(options.dataSource)])
    } else {
      const nextRows = buildNextDataSource({
        dataSource: toValue(options.dataSource),
        changes,
        getSourceRowKey,
        isTreeMode: options.isTreeMode.value,
        childrenField: toValue(options.treeConfig)?.childrenField ?? 'children',
      })
      options.onUpdateDataSource(nextRows)
    }

    if (changes.length === 1) {
      options.onCellChange(changes[0], source)
    }
    options.onBatchCellChange({ changes, source })
  }

  const cellEdit = useCellEdit(store, {
    enableEdit: options.enableEdit,
    displayRows: options.displayRows,
    leafColumns: options.leafColumns,
    getRecordKey: options.getRecordKey,
    hasExplicitRowKey: isExplicitRecordKey,
    validatePrimaryKey,
    resolveEditTarget: options.resolveEditTarget,
    onCommitChange: (change) => {
      pushHistory([change], 'edit')
      emitAndApplyChanges([change], 'edit')
    },
    onMoveAfterCommit: moveFocusAfterCommit,
    onRestoreFocus: restoreGridFocus,
    onEditStart: options.onEditStart,
    onEditCancel: options.onEditCancel,
  })

  const historyEnabled = computed(() => {
    const rawEdit = toValue(options.enableEdit)
    const rawPaste = toValue(options.enablePaste)
    if (rawEdit && typeof rawEdit === 'object' && rawEdit.enableHistory === false) {
      return false
    }
    return Boolean(rawEdit || rawPaste)
  })

  const { canUndo, canRedo, pushHistory, undo: runUndo, redo: runRedo, clearHistory } =
    useEditHistory(store, {
      enabled: historyEnabled,
      maxHistorySize: () => cellEdit.editConfig.value.maxHistorySize,
      allRecordByKey: options.allRecordByKey,
      sourceIndexByKey: options.sourceIndexByKey,
      displayRows: options.displayRows,
      rowKeyToIndex: options.rowKeyToIndex,
      allLeafColumnMap: options.allLeafColumnMap,
      columnKeyToIndex: options.columnKeyToIndex,
      getSourceRowKey,
      hasExplicitRowKey: isExplicitRecordKey,
      validateHistoryChanges: (changes) => !hasPrimaryKeyConflicts(changes),
      onApplyHistoryChanges: (changes, source) => {
        emitAndApplyChanges(changes, source)
      },
    })

  const undo = () => {
    if (cellEdit.isEditing.value) cellEdit.cancelEdit(false)
    return runUndo()
  }

  const redo = () => {
    if (cellEdit.isEditing.value) cellEdit.cancelEdit(false)
    return runRedo()
  }

  const { pasteConfig, handleNativePaste, pasteText } = useTableViewPaste({
    enablePaste: options.enablePaste,
    isEditing: cellEdit.isEditing,
    displayRows: options.displayRows,
    allRecordByKey: options.allRecordByKey,
    sourceIndexByKey: options.sourceIndexByKey,
    rowKeyToIndex: options.rowKeyToIndex,
    leafColumns: options.leafColumns,
    allLeafColumnMap: options.allLeafColumnMap,
    columnKeyToIndex: options.columnKeyToIndex,
    selectedArea,
    focusPosition,
    getRecordKey: options.getRecordKey,
    getSourceRowKey,
    hasExplicitRowKey: isExplicitRecordKey,
    resolveMergeAnchor: options.resolveEditTarget,
    isCellEditable: cellEdit.isCellEditable,
    onApplyPasteChanges: (changes, result) => {
      if (changes.length > 0) {
        pushHistory(changes, 'paste')
        emitAndApplyChanges(changes, 'paste')
      }
      options.onPaste(result)
    },
    onUpdateSelectionArea: updateSelectionArea,
    onPasteError: options.onPasteError,
  })

  const bodyEditContext = computed<TableBodyEditContext>(() => ({
    editingCell: cellEdit.editingCell.value,
    editDraft: cellEdit.editDraft.value,
    editVersion: editVersion.value,
    isCellEditing: cellEdit.isCellEditing,
    updateDraft: cellEdit.updateDraft,
    commitEdit: cellEdit.commitEdit,
    cancelEdit: cellEdit.cancelEdit,
  }))

  const handleCellDoubleClick = (rowIndex: number, columnIndex: number) => {
    if (cellEdit.editConfig.value.enabled && cellEdit.editConfig.value.trigger === 'dblclick') {
      cellEdit.startEdit(rowIndex, columnIndex)
    }
  }

  const handleCellClickEdit = (rowIndex: number, columnIndex: number) => {
    if (cellEdit.editConfig.value.enabled && cellEdit.editConfig.value.trigger === 'click') {
      cellEdit.startEdit(rowIndex, columnIndex)
    }
  }

  return {
    ...cellEdit,
    pasteConfig,
    editVersion,
    bodyEditContext,
    canUndo,
    canRedo,
    undo,
    redo,
    clearHistory,
    handleNativePaste,
    pasteText,
    handleCellDoubleClick,
    handleCellClickEdit,
  }
}
