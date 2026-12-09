import { computed, shallowRef, watch, type ComputedRef, type Ref } from 'vue'
import type { GridColumn, GridTableProps, RowKeyValue, SortDirection, SortState } from '../types'
import {
  buildColumnLayout,
  computeEffectiveColumnWidths,
  computeStickyColumnsMeta,
} from '../utils/columns'
import { sortRecords } from '../utils/sort'
import { useBasicColumnResize } from './useBasicColumnResize'

export type ResolvedBasicTableProps<RecordType> = Required<
  Pick<
    GridTableProps<RecordType>,
    | 'rowKey'
    | 'remoteSort'
    | 'rowHeight'
    | 'headerRowHeight'
    | 'defaultColumnWidth'
    | 'minColumnWidth'
    | 'resizable'
    | 'bordered'
    | 'striped'
    | 'hoverHighlight'
    | 'loading'
    | 'overRowCount'
    | 'overColumnCount'
  >
> &
  GridTableProps<RecordType>

/**
 * 编排基础表格的内置列组装、多级表头布局、列宽拖拽/自适应、固定列偏移与排序数据流
 */
export function useBasicTableModel<RecordType extends Record<string, any>>(params: {
  props: ResolvedBasicTableProps<RecordType>
  wrapperEl: Ref<HTMLDivElement | null>
  getGridEl: () => HTMLElement | null | undefined
  onColumnResize: (columnKey: string, width: number) => void
  onSortUpdate: (next: SortState) => void
}) {
  const { props, wrapperEl, getGridEl, onColumnResize, onSortUpdate } = params
  const containerWidth = shallowRef(0)
  const hasLeftShadow = shallowRef(false)
  const hasRightShadow = shallowRef(false)

  const getRecordKey = (record: RecordType, index: number): RowKeyValue => {
    if (typeof props.rowKey === 'function') {
      return props.rowKey(record, index)
    }
    return (record?.[props.rowKey] as RowKeyValue) ?? index
  }

  const augmentedColumns = computed<GridColumn<RecordType>[]>(() => {
    const cols: GridColumn<RecordType>[] = []

    if (props.rowSelection) {
      const selFixed = props.rowSelection.fixed !== false ? 'left' : undefined
      cols.push({
        key: '__gt_selection__',
        title: '',
        width: props.rowSelection.width ?? 46,
        minWidth: 42,
        flexGrow: 0,
        align: 'center',
        fixed: selFixed,
        resizable: false,
        internalType: 'row-selection',
      })
    }

    if (props.rowNumber) {
      const cfg = typeof props.rowNumber === 'object' ? props.rowNumber : {}
      cols.push({
        key: '__gt_row_number__',
        title: cfg.title ?? '#',
        width: cfg.width ?? 64,
        minWidth: 48,
        flexGrow: 0,
        align: 'center',
        fixed: cfg.fixed ?? 'left',
        resizable: false,
        internalType: 'row-number',
      })
    }

    cols.push(...props.columns)
    return cols
  })

  const columnLayout = computed(() =>
    buildColumnLayout(augmentedColumns.value, props.defaultColumnWidth, props.minColumnWidth),
  )
  const leafColumns = computed(() => columnLayout.value.leafColumns)
  const headerRows = computed(() => columnLayout.value.headerRows)
  const theadRowCount = computed(() => columnLayout.value.maxDepth)

  const columnKeyToIndex = computed(() => {
    const map = new Map<string, number>()
    leafColumns.value.forEach((col, idx) => map.set(col.key, idx))
    return map
  })

  const {
    resizedWidthMap,
    draggingColKey,
    dragGuideLeft,
    startColumnResize,
    resetSingleColumnWidth,
    resetAllColumnWidths,
  } = useBasicColumnResize({
    wrapperEl,
    leafColumns,
    getColumnWidth: (colIndex): number => effectiveColumnWidths.value[colIndex] ?? 120,
    onColumnResize,
  })

  const effectiveColumnWidths: ComputedRef<number[]> = computed<number[]>(() =>
    computeEffectiveColumnWidths(leafColumns.value, resizedWidthMap.value, containerWidth.value),
  )

  const stickyMeta = computed(() =>
    computeStickyColumnsMeta(leafColumns.value, effectiveColumnWidths.value),
  )

  watch(
    [effectiveColumnWidths, containerWidth],
    () => {
      const el = getGridEl()
      if (el) {
        hasRightShadow.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
      }
    },
    { flush: 'post' },
  )

  const columnSizeVersion = computed(() => {
    let hash = effectiveColumnWidths.value.length
    for (let i = 0; i < effectiveColumnWidths.value.length; i += 1) {
      hash = (hash * 31 + effectiveColumnWidths.value[i]) | 0
    }
    return hash
  })

  const internalSort = shallowRef<SortState>(
    props.defaultSortState ?? { columnKey: '', direction: null },
  )
  const activeSort = computed<SortState>(() => props.sortState ?? internalSort.value)

  const toggleColumnSort = (colKey: string) => {
    const leaf = leafColumns.value.find((c) => c.key === colKey)
    if (!leaf || !leaf.sorter) return

    let nextDir: SortDirection = 'asc'
    if (activeSort.value.columnKey === colKey) {
      if (activeSort.value.direction === 'asc') nextDir = 'desc'
      else if (activeSort.value.direction === 'desc') nextDir = null
    }
    const nextState: SortState = { columnKey: nextDir ? colKey : '', direction: nextDir }
    if (props.sortState === undefined) {
      internalSort.value = nextState
    }
    onSortUpdate(nextState)
  }

  const clearSort = () => {
    const empty: SortState = { columnKey: '', direction: null }
    internalSort.value = empty
    onSortUpdate(empty)
  }

  const displayRows = computed<RecordType[]>(() => {
    if (props.remoteSort || !activeSort.value.direction || !activeSort.value.columnKey) {
      return props.dataSource
    }
    const sortCol = leafColumns.value.find((c) => c.key === activeSort.value.columnKey)
    return sortRecords(props.dataSource, sortCol, activeSort.value.direction)
  })

  const rowKeyToIndex = computed(() => {
    const map = new Map<RowKeyValue, number>()
    const rows = displayRows.value
    for (let i = 0; i < rows.length; i += 1) {
      map.set(getRecordKey(rows[i], i), i)
    }
    return map
  })

  const rowHeightVersion = shallowRef(0)
  watch(
    () => {
      if (typeof props.rowHeight !== 'function') return null
      return [
        displayRows.value,
        props.rowHeight,
        activeSort.value.columnKey,
        activeSort.value.direction,
      ] as const
    },
    (next, prev) => {
      if (next !== null || prev !== null) {
        rowHeightVersion.value += 1
      }
    },
    { flush: 'sync' },
  )

  const rowSizeVersion = computed(() => {
    const staticRowH = typeof props.rowHeight === 'number' ? props.rowHeight : 0
    let hash = (props.headerRowHeight * 31 + staticRowH) | 0
    hash = (hash * 31 + rowHeightVersion.value) | 0
    return hash
  })

  const syncShadows = (scrollLeft: number, clientWidth: number, scrollWidth: number) => {
    hasLeftShadow.value = scrollLeft > 1
    hasRightShadow.value = scrollLeft + clientWidth < scrollWidth - 1
  }

  return {
    containerWidth,
    hasLeftShadow,
    hasRightShadow,
    getRecordKey,
    leafColumns,
    headerRows,
    theadRowCount,
    columnKeyToIndex,
    draggingColKey,
    dragGuideLeft,
    startColumnResize,
    resetSingleColumnWidth,
    resetAllColumnWidths,
    effectiveColumnWidths,
    stickyMeta,
    columnSizeVersion,
    activeSort,
    toggleColumnSort,
    clearSort,
    displayRows,
    rowKeyToIndex,
    rowSizeVersion,
    syncShadows,
  }
}
