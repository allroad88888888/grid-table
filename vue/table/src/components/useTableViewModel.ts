import type { VGridTable } from '@grid-table-vue/core'
import { computed, ref, type Ref } from 'vue'
import { useBorder } from '../plugins/border/useBorder'
import { useTableColumns } from '../plugins/columns/useTableColumns'
import { useTableScrollMetrics } from '../plugins/columns/useTableScrollMetrics'
import { useHeaderOverlays } from '../plugins/contextMenu/useHeaderOverlays'
import { useTableData } from '../plugins/data/useTableData'
import { useTableEditAndPaste } from '../plugins/edit/useTableEditAndPaste'
import { useFilter } from '../plugins/filter/useFilter'
import { useTableInteractions } from '../plugins/interaction/useTableInteractions'
import { useMergeCells } from '../plugins/mergeCells/useMergeCells'
import { useRowSelection } from '../plugins/select/useRowSelection'
import { useSort } from '../plugins/sort/useSort'
import { provideTableStore } from '../state/store'
import {
  DEFAULT_TABLE_LOCALE,
  type ColumnFixed,
  type TableLocale,
  type TableViewExpose,
} from '../types'
import { adjustScrollLeftForFixedColumns } from '../utils/columns'
import type { ResolvedTableViewProps, TableViewEmitCallbacks } from './tableViewModelTypes'

export type { ResolvedTableViewProps, TableViewEmitCallbacks }

let tableInstanceSeq = 0

/**
 * 装配高级表格的全部插件状态、交互与公开实例方法，使 GridTableView 专注于视图绑定
 */
export function useTableViewModel<RecordType extends Record<string, any>>(
  props: ResolvedTableViewProps<RecordType>,
  callbacks: TableViewEmitCallbacks<RecordType>,
) {
  const store = provideTableStore(props.store)
  const gridDomId = `gtv-grid-${++tableInstanceSeq}`
  const wrapperEl = ref<HTMLDivElement | null>(null)
  const vGridRef = ref<InstanceType<typeof VGridTable> | null>(null)
  const containerWidth = ref(0)

  const mergedLocale = computed<TableLocale>(() => ({ ...DEFAULT_TABLE_LOCALE, ...props.locale }))
  const rowNumberStartIndex = computed(() =>
    typeof props.enableRowNumber === 'object' ? (props.enableRowNumber.startIndex ?? 1) : 1,
  )

  const { borderClasses } = useBorder({
    showHorizontalBorder: () => props.showHorizontalBorder,
    showVerticalBorder: () => props.showVerticalBorder,
    zebra: () => props.zebra,
  })

  const colState = useTableColumns(store, {
    columns: () => props.columns,
    rowSelection: () => props.rowSelection,
    enableRowNumber: () => props.enableRowNumber,
    cellDefaultWidth: () => props.cellDefaultWidth,
    minColumnWidth: () => props.minColumnWidth,
    maxColumnWidth: () => props.maxColumnWidth,
    containerWidth,
    rows: (): RecordType[] => tableData.displayRows.value,
    getWrapperEl: () => wrapperEl.value,
    onColumnResize: callbacks.columnResize,
  })

  const visibleBusinessColumnCount = computed(
    () => colState.leafColumns.value.filter((c) => !c.internalType).length,
  )

  const scrollMetrics = useTableScrollMetrics({
    containerWidth,
    getGridEl: () => vGridRef.value?.gridEl,
    effectiveColumnWidths: colState.effectiveColumnWidths,
  })

  const filterApi = useFilter(
    () => props.filter,
    store,
    callbacks.filterChange,
    colState.allBusinessLeafColumns,
  )

  const sortApi = useSort(() => props.sort, store, callbacks.sortChange)

  const tableData = useTableData(store, {
    dataSource: () => props.dataSource,
    rowKey: () => props.rowKey,
    rowHeight: () => props.rowHeight,
    headerRowHeight: () => props.headerRowHeight,
    treeConfig: () => props.treeConfig,
    filterState: filterApi.filterState,
    remoteFilter: () => Boolean(props.filter?.remote),
    sortState: sortApi.sortState,
    remoteSort: () => Boolean(props.sort?.remote),
    allColumnMap: colState.allLeafColumnMap,
  })

  const mergeApi = useMergeCells({
    mergeCells: () => props.mergeCells,
    rowCount: () => tableData.displayRows.value.length,
    columnCount: () => colState.leafColumns.value.length,
    stickyMergeCell: () => props.stickyMergeCell,
    leftFixedOffsets: () => colState.stickyMeta.value.leftOffsets,
    rightFixedOffsets: () => colState.stickyMeta.value.rightOffsets,
  })

  const overlays = useHeaderOverlays({
    enableContextMenu: () => props.enableHeadContextMenu,
    getWrapperEl: () => wrapperEl.value,
    getAllSourceRows: () =>
      tableData.isTreeMode.value && tableData.treeMeta.value
        ? tableData.treeMeta.value.allFlattened.map((item) => item.record)
        : props.dataSource,
  })

  const adjustColumnHorizontal = (columnIndex: number) =>
    adjustScrollLeftForFixedColumns({
      gridEl: vGridRef.value?.gridEl,
      columnIndex,
      leafColumns: colState.leafColumns.value,
      colWidths: colState.effectiveColumnWidths.value,
      stickyMeta: colState.stickyMeta.value,
    })

  const scrollToCell = (rowIndex: number, columnIndex: number) => {
    // 固定列始终常驻可视区，在固定列内上下导航时仅滚动行轴，保留用户当前的横向滚动位置
    if (colState.leafColumns.value[columnIndex]?.fixed) {
      vGridRef.value?.scrollTo({ rowIndex, logicalPosition: 'nearest', behavior: 'auto' })
      return
    }
    vGridRef.value?.scrollTo({ rowIndex, columnIndex, logicalPosition: 'nearest', behavior: 'auto' })
    adjustColumnHorizontal(columnIndex)
  }

  const editPaste = useTableEditAndPaste(store, {
    enableEdit: () => props.enableEdit,
    enablePaste: () => props.enablePaste,
    enableSelectArea: () => props.enableSelectArea,
    enableCopy: () => props.enableCopy,
    dataSource: () => props.dataSource,
    rowKey: () => props.rowKey,
    treeConfig: () => props.treeConfig,
    isTreeMode: tableData.isTreeMode,
    displayRows: tableData.displayRows,
    allRecordByKey: tableData.allRecordByKey,
    sourceIndexByKey: tableData.sourceIndexByKey,
    rowKeyToIndex: tableData.rowKeyToIndex,
    leafColumns: colState.leafColumns,
    allLeafColumnMap: colState.allLeafColumnMap,
    columnKeyToIndex: colState.columnKeyToIndex,
    getRecordKey: tableData.getRecordKey,
    resolveEditTarget: mergeApi.resolveMergeAnchor,
    getWrapperEl: () => wrapperEl.value,
    getFocusTargetEl: () => vGridRef.value?.gridEl,
    scrollToCell,
    onFocusChange: callbacks.focusChange,
    onAreaChange: callbacks.areaChange,
    onUpdateDataSource: callbacks.updateDataSource,
    onCellChange: callbacks.cellChange,
    onBatchCellChange: callbacks.batchCellChange,
    onPaste: callbacks.paste,
    onPasteError: callbacks.pasteError,
    onEditStart: callbacks.editStart,
    onEditCancel: callbacks.editCancel,
  })

  const interactions = useTableInteractions(store, {
    enableSelectArea: () => props.enableSelectArea,
    enableCopy: () => props.enableCopy,
    enableKeyboard: () => props.enableKeyboard,
    allowPointerFocus: () => Boolean(props.enablePaste || props.enableEdit),
    hoverHighlight: () => props.hoverHighlight,
    displayRows: tableData.displayRows,
    leafColumns: colState.leafColumns,
    theadRowCount: colState.theadRowCount,
    copyTbodyCellInfo: computed(() => props.copyTbodyCellInfo),
    keyboardHandler: computed(() => props.keyboardHandler),
    getGridEl: () => vGridRef.value?.gridEl,
    getHeaderHeight: () => vGridRef.value?.theadHeight ?? 0,
    scrollToCell,
    onAreaChange: callbacks.areaChange,
    onCopy: callbacks.copy,
    onFocusChange: callbacks.focusChange,
    onToggleSort: (colKey, shiftKey) => sortApi.toggleColumnSort(colKey, shiftKey),
    onCloseOverlays: overlays.closeAllHeaderOverlays,
    onStartEdit: (pos) => editPaste.startEdit(pos.rowIndex, pos.columnIndex),
    onUndoShortcut: () => Boolean(editPaste.undo()),
    onRedoShortcut: () => Boolean(editPaste.redo()),
  })

  const selectionApi = useRowSelection({
    rowSelection: () => props.rowSelection,
    controlledKeys: () => props.selectedRowKeys,
    displayRows: tableData.displayRows,
    allRecordByKey: tableData.allRecordByKey,
    getRecordKey: tableData.getRecordKey,
    onSelectionChange: (keys, rows) => {
      callbacks.updateSelectedRowKeys(keys)
      callbacks.selectionChange(keys, rows)
    },
  })

  const calcRowSize = (rowIndex: number): number => {
    if (typeof props.rowHeight === 'function') {
      const rec = tableData.displayRows.value[rowIndex]
      return rec ? props.rowHeight(rec, rowIndex) : 38
    }
    return props.rowHeight
  }
  const calcColumnSize = (colIndex: number): number =>
    colState.effectiveColumnWidths.value[colIndex] ?? 120
  const calcTheadRowSize = (): number => props.headerRowHeight

  const handleDelegatedCellClick = (p: { rowIndex: number; columnIndex: number; event: MouseEvent }) => {
    editPaste.handleCellClickEdit(p.rowIndex, p.columnIndex)
    const rec = tableData.displayRows.value[p.rowIndex]
    if (rec) callbacks.rowClick({ record: rec, rowIndex: p.rowIndex, event: p.event })
  }

  const handleTreeExpandRecord = (record: RecordType, rowIndex: number) => {
    tableData.toggleRowExpand(tableData.getRecordKey(record, rowIndex))
  }

  const expose: TableViewExpose<RecordType> = {
    scrollToRow: (rowKeyOrIndex, options) => {
      let idx = tableData.rowKeyToIndex.value.get(rowKeyOrIndex)
      if (idx === undefined && typeof rowKeyOrIndex === 'number' && Number.isInteger(rowKeyOrIndex) && rowKeyOrIndex >= 0 && rowKeyOrIndex < tableData.displayRows.value.length) {
        idx = rowKeyOrIndex
      }
      if (idx !== undefined) {
        vGridRef.value?.scrollTo({ rowIndex: idx, logicalPosition: options?.logicalPosition ?? 'nearest', behavior: options?.behavior ?? 'auto' })
      }
    },
    scrollToColumn: (columnKey, options) => {
      const colIdx = colState.columnKeyToIndex.value.get(columnKey)
      if (colIdx === undefined) return
      vGridRef.value?.scrollTo({ columnIndex: colIdx, logicalPosition: options?.logicalPosition ?? 'nearest', behavior: options?.behavior ?? 'auto' })
      adjustColumnHorizontal(colIdx)
    },
    autoColumnsSize: colState.autoColumnsSize,
    resetColumnWidths: colState.resetColumnWidths,
    clearSort: sortApi.clearSort,
    clearFilter: filterApi.clearFilter,
    clearSelectionArea: interactions.clearSelectionArea,
    getSelectedArea: () => interactions.selectedArea.value,
    copySelectedArea: () => interactions.copySelectedArea(),
    expandAllRows: tableData.expandAllRows,
    collapseAllRows: tableData.collapseAllRows,
    showAllHiddenColumns: colState.showAllHiddenColumns,
    setColumnFixed: (colKey: string, fixed: ColumnFixed | undefined) =>
      colState.setColumnFixed(colKey, fixed),
    setColumnHidden: (colKey: string, hidden: boolean) => colState.setColumnHidden(colKey, hidden),
    getFocusPosition: () => interactions.focusPosition.value,
    startEdit: editPaste.startEdit,
    commitEdit: editPaste.commitEdit,
    cancelEdit: editPaste.cancelEdit,
    getEditingCell: () => editPaste.editingCell.value,
    undo: editPaste.undo,
    redo: editPaste.redo,
    canUndo: () => editPaste.canUndo.value,
    canRedo: () => editPaste.canRedo.value,
    clearHistory: editPaste.clearHistory,
    pasteText: editPaste.pasteText,
    store,
  }

  const activeCellDomId = computed(() => {
    if (!props.enableAria) return undefined
    const fp = interactions.focusPosition.value
    if (!fp || fp.region !== 'tbody') return undefined
    const target = mergeApi.resolveMergeAnchor(fp.rowIndex, fp.columnIndex)
    return `${gridDomId}-c-${target.rowIndex}-${target.columnIndex}`
  })

  return {
    gridDomId,
    activeCellDomId,
    wrapperEl: wrapperEl as Ref<HTMLDivElement | null>,
    vGridRef,
    mergedLocale,
    rowNumberStartIndex,
    borderClasses,
    colState,
    visibleBusinessColumnCount,
    scrollMetrics,
    filterApi,
    sortApi,
    tableData,
    mergeApi,
    overlays,
    editPaste,
    interactions,
    selectionApi,
    calcRowSize,
    calcColumnSize,
    calcTheadRowSize,
    handleDelegatedCellClick,
    handleTreeExpandRecord,
    expose,
  }
}
