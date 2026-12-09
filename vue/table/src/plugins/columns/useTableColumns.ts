import type { Store } from '@einfach/core'
import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import type {
  ResolvedViewLeafColumn,
  ViewColumn,
  ViewRowNumberConfig,
  ViewRowSelectionConfig,
} from '../../types'
import {
  buildViewColumnLayout,
  collectAllLeafColumns,
  computeEffectiveColumnWidths,
  computeStickyColumnsMeta,
} from '../../utils/columns'
import { useColumnResize } from '../columnResize/useColumnResize'
import { useColumnActions } from '../contextMenu/useColumnActions'

export interface UseTableColumnsOptions<RecordType> {
  columns: MaybeRefOrGetter<ViewColumn<RecordType>[]>
  rowSelection: MaybeRefOrGetter<ViewRowSelectionConfig<RecordType> | undefined>
  enableRowNumber: MaybeRefOrGetter<boolean | ViewRowNumberConfig>
  cellDefaultWidth: MaybeRefOrGetter<number>
  minColumnWidth: MaybeRefOrGetter<number>
  maxColumnWidth: MaybeRefOrGetter<number>
  containerWidth: MaybeRefOrGetter<number>
  rows: MaybeRefOrGetter<readonly RecordType[]>
  getWrapperEl: () => HTMLElement | null
  onColumnResize?: (columnKey: string, width: number) => void
}

export function useTableColumns<RecordType>(
  store: Store,
  options: UseTableColumnsOptions<RecordType>,
) {
  const {
    hiddenColumnKeys,
    stickyOverrideMap,
    setColumnFixed,
    setColumnHidden,
    showAllHiddenColumns,
  } = useColumnActions(store)

  const augmentedColumns = computed<ViewColumn<RecordType>[]>(() => {
    const cols: ViewColumn<RecordType>[] = []
    const rowSel = toValue(options.rowSelection)
    if (rowSel) {
      cols.push({
        key: '__gtv_selection__',
        title: '',
        width: rowSel.width ?? 46,
        minWidth: 42,
        flexGrow: 0,
        align: 'center',
        fixed: rowSel.fixed !== false ? 'left' : undefined,
        resizable: false,
        enableSelectArea: false,
        internalType: 'row-selection',
      })
    }
    const rowNum = toValue(options.enableRowNumber)
    if (rowNum) {
      const cfg = typeof rowNum === 'object' ? rowNum : {}
      cols.push({
        key: '__gtv_row_number__',
        title: cfg.title ?? '#',
        width: cfg.width ?? 60,
        minWidth: 46,
        flexGrow: 0,
        align: 'center',
        fixed: cfg.fixed ?? 'left',
        resizable: false,
        enableSelectArea: false,
        internalType: 'row-number',
      })
    }
    cols.push(...toValue(options.columns))
    return cols
  })

  // 业务列使用独立自增编号（跳过内置辅助列），确保运行中动态切换选择列/序号列时无键列的自动 key 永不漂移
  const allBusinessLeafColumns = computed(() =>
    collectAllLeafColumns(toValue(options.columns), {
      defaultWidth: toValue(options.cellDefaultWidth),
      defaultMinWidth: toValue(options.minColumnWidth),
      defaultMaxWidth: toValue(options.maxColumnWidth),
    }),
  )

  const allLeafColumnMap = computed(() => {
    const map = new Map<string, ResolvedViewLeafColumn<RecordType>>()
    const cols = allBusinessLeafColumns.value
    for (let i = 0; i < cols.length; i += 1) {
      map.set(cols[i].key, cols[i])
    }
    return map
  })

  const columnLayout = computed(() =>
    buildViewColumnLayout(augmentedColumns.value, {
      defaultWidth: toValue(options.cellDefaultWidth),
      defaultMinWidth: toValue(options.minColumnWidth),
      defaultMaxWidth: toValue(options.maxColumnWidth),
      hiddenKeys: hiddenColumnKeys.value,
      stickyOverrides: stickyOverrideMap.value,
    }),
  )

  const leafColumns = computed(() => columnLayout.value.leafColumns)
  const headerRows = computed(() => columnLayout.value.headerRows)
  const theadRowCount = computed(() => columnLayout.value.maxDepth)

  const columnKeyToIndex = computed(() => {
    const map = new Map<string, number>()
    const cols = leafColumns.value
    for (let i = 0; i < cols.length; i += 1) {
      map.set(cols[i].key, i)
    }
    return map
  })

  const {
    resizedWidthMap,
    draggingColKey,
    dragGuideLeft,
    startColumnResize,
    resetSingleColumnWidth,
    resetColumnWidths,
    autoColumnsSize,
  } = useColumnResize({
    leafColumns,
    effectiveWidths: () => effectiveColumnWidths.value,
    rows: options.rows,
    getWrapperEl: options.getWrapperEl,
    onResizeEnd: options.onColumnResize,
  })

  const effectiveColumnWidths: ComputedRef<number[]> = computed<number[]>(() =>
    computeEffectiveColumnWidths(
      leafColumns.value,
      resizedWidthMap.value,
      toValue(options.containerWidth),
    ),
  )

  const columnSizeVersion = computed(() => {
    let hash = effectiveColumnWidths.value.length
    for (let i = 0; i < effectiveColumnWidths.value.length; i += 1) {
      hash = (hash * 31 + effectiveColumnWidths.value[i]) | 0
    }
    return hash
  })

  const stickyMeta = computed(() =>
    computeStickyColumnsMeta(leafColumns.value, effectiveColumnWidths.value),
  )

  return {
    hiddenColumnKeys,
    allBusinessLeafColumns,
    allLeafColumnMap,
    leafColumns,
    headerRows,
    theadRowCount,
    columnKeyToIndex,
    effectiveColumnWidths,
    columnSizeVersion,
    stickyMeta,
    draggingColKey,
    dragGuideLeft,
    startColumnResize,
    resetSingleColumnWidth,
    resetColumnWidths,
    autoColumnsSize,
    setColumnFixed,
    setColumnHidden,
    showAllHiddenColumns,
  }
}
