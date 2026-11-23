<script setup lang="ts" generic="RecordType extends Record<string, any> = Record<string, any>">
import { VGridTable } from '@grid-table-vue/core'
import { computed, defineComponent, onBeforeUnmount, ref, shallowRef, useSlots, watch, type CSSProperties, type PropType } from 'vue'
import type {
  GridColumn,
  GridTableExpose,
  GridTableProps,
  HeaderGridCell,
  RowKeyValue,
  SortDirection,
  SortState,
} from './types'
import {
  buildColumnLayout,
  computeEffectiveColumnWidths,
  computeStickyColumnsMeta,
  readCellValue,
} from './utils/columns'
import { sortRecords } from './utils/sort'

const VNodeSlot = defineComponent({
  name: 'VNodeSlot',
  props: {
    render: {
      type: Function as PropType<() => any>,
      required: true,
    },
  },
  setup(p) {
    return () => p.render()
  },
})

const props = withDefaults(defineProps<GridTableProps<RecordType>>(), {
  rowKey: 'id',
  remoteSort: false,
  rowHeight: 38,
  headerRowHeight: 38,
  defaultColumnWidth: 130,
  minColumnWidth: 52,
  resizable: true,
  bordered: true,
  striped: false,
  hoverHighlight: true,
  loading: false,
  overRowCount: 10,
  overColumnCount: 4,
})

const emit = defineEmits<{
  'update:selectedRowKeys': [keys: RowKeyValue[]]
  'update:sortState': [sort: SortState]
  sortChange: [sort: SortState]
  selectionChange: [keys: RowKeyValue[], rows: RecordType[]]
  columnResize: [columnKey: string, width: number]
  rowClick: [payload: { record: RecordType; rowIndex: number; event: MouseEvent }]
}>()

const slots = useSlots()
const wrapperEl = ref<HTMLDivElement | null>(null)
const vGridRef = ref<InstanceType<typeof VGridTable> | null>(null)
const containerWidth = shallowRef(0)

// 滚动感知固定列阴影状态
const hasLeftShadow = shallowRef(false)
const hasRightShadow = shallowRef(false)

const handleGridResize = ({ width }: { width: number; height: number }) => {
  containerWidth.value = width
  const el = vGridRef.value?.gridEl
  if (el) {
    hasLeftShadow.value = el.scrollLeft > 1
    hasRightShadow.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
  }
}

const handleGridScroll = (payload: {
  scrollLeft: number
  clientWidth: number
  scrollWidth: number
}) => {
  hasLeftShadow.value = payload.scrollLeft > 1
  hasRightShadow.value = payload.scrollLeft + payload.clientWidth < payload.scrollWidth - 1
}

const getRecordKey = (record: RecordType, index: number): RowKeyValue => {
  if (typeof props.rowKey === 'function') {
    return props.rowKey(record, index)
  }
  return (record?.[props.rowKey] as RowKeyValue) ?? index
}

// 1. 组装内置列（rowSelection 复选框列 + rowNumber 序号列 + 业务列）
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

// 2. 构建多级表头矩阵与扁平叶子列
const columnLayout = computed(() =>
  buildColumnLayout(augmentedColumns.value, props.defaultColumnWidth, props.minColumnWidth),
)

const leafColumns = computed(() => columnLayout.value.leafColumns)
const headerRows = computed(() => columnLayout.value.headerRows)
const theadRowCount = computed(() => columnLayout.value.maxDepth)

const columnKeyToIndex = computed(() => {
  const map = new Map<string, number>()
  leafColumns.value.forEach((col, idx) => {
    map.set(col.key, idx)
  })
  return map
})

// 3. 列宽管理（支持用户拖拽调整 + flexGrow 自适应填充）
const resizedWidthMap = shallowRef<Map<string, number>>(new Map())

const effectiveColumnWidths = computed(() =>
  computeEffectiveColumnWidths(leafColumns.value, resizedWidthMap.value, containerWidth.value),
)

const sizeVersion = computed(() => {
  let hash = effectiveColumnWidths.value.length
  for (let i = 0; i < effectiveColumnWidths.value.length; i += 1) {
    hash = (hash * 31 + effectiveColumnWidths.value[i]) | 0
  }
  return hash
})

const stickyMeta = computed(() =>
  computeStickyColumnsMeta(leafColumns.value, effectiveColumnWidths.value),
)

watch(
  [effectiveColumnWidths, containerWidth],
  () => {
    const el = vGridRef.value?.gridEl
    if (el) {
      hasRightShadow.value = el.scrollLeft + el.clientWidth < el.scrollWidth - 1
    }
  },
  { flush: 'post' },
)

// 为跨多列的合并表头保留可见分组的首尾边界列索引，确保 CSS Grid 稀疏轨道精确对齐分组宽度
const mergedGroupBoundaryIndices = computed(() => {
  if (theadRowCount.value <= 1) return stickyMeta.value.stayIndices
  const set = new Set<number>(stickyMeta.value.stayIndices)
  for (const row of headerRows.value) {
    for (const cell of row) {
      if (cell.colSpan > 1) {
        set.add(cell.colStart)
        set.add(cell.colStart + cell.colSpan - 1)
      }
    }
  }
  return Array.from(set).sort((a, b) => a - b)
})

// 4. 排序状态与十万行 O(N) 预提取键排序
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
  const nextState: SortState = {
    columnKey: nextDir ? colKey : '',
    direction: nextDir,
  }
  if (props.sortState === undefined) {
    internalSort.value = nextState
  }
  emit('update:sortState', nextState)
  emit('sortChange', nextState)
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

// 5. 行选择管理（支持全选 / 半选 / 单选 / 禁用行，O(1) Set 查询）
const internalSelectedKeys = shallowRef<RowKeyValue[]>(
  props.rowSelection?.defaultSelectedRowKeys ?? [],
)

const effectiveSelectedKeys = computed<RowKeyValue[]>(() => {
  if (props.selectedRowKeys !== undefined) return props.selectedRowKeys
  if (props.rowSelection?.selectedRowKeys !== undefined) return props.rowSelection.selectedRowKeys
  return internalSelectedKeys.value
})

const selectedKeySet = computed(() => new Set<RowKeyValue>(effectiveSelectedKeys.value))

const commitSelection = (nextKeys: RowKeyValue[]) => {
  if (props.selectedRowKeys === undefined && props.rowSelection?.selectedRowKeys === undefined) {
    internalSelectedKeys.value = nextKeys
  }
  emit('update:selectedRowKeys', nextKeys)
  if (props.rowSelection?.onChange) {
    const keySet = new Set(nextKeys)
    const selectedRows = props.dataSource.filter((r, i) => keySet.has(getRecordKey(r, i)))
    props.rowSelection.onChange(nextKeys, selectedRows)
    emit('selectionChange', nextKeys, selectedRows)
  }
}

const toggleRowSelection = (record: RecordType, index: number) => {
  if (!props.rowSelection) return
  if (props.rowSelection.getCheckboxProps?.(record)?.disabled) return

  const key = getRecordKey(record, index)
  if (props.rowSelection.type === 'radio') {
    commitSelection([key])
    return
  }

  const next = new Set(selectedKeySet.value)
  if (next.has(key)) next.delete(key)
  else next.add(key)
  commitSelection(Array.from(next))
}

const allSelectableInfo = computed(() => {
  if (!props.rowSelection || props.rowSelection.type === 'radio') {
    return { allChecked: false, indeterminate: false }
  }
  const rows = displayRows.value
  if (rows.length === 0) return { allChecked: false, indeterminate: false }

  const set = selectedKeySet.value
  if (set.size === 0) return { allChecked: false, indeterminate: false }

  const getProps = props.rowSelection.getCheckboxProps
  let enabledCount = 0
  let checkedCount = 0
  for (let i = 0; i < rows.length; i += 1) {
    if (getProps?.(rows[i])?.disabled) continue
    enabledCount += 1
    if (set.has(getRecordKey(rows[i], i))) {
      checkedCount += 1
    }
  }
  return {
    allChecked: enabledCount > 0 && checkedCount === enabledCount,
    indeterminate: checkedCount > 0 && checkedCount < enabledCount,
  }
})

const toggleSelectAll = () => {
  if (!props.rowSelection) return
  const rows = displayRows.value
  const getProps = props.rowSelection.getCheckboxProps

  if (allSelectableInfo.value.allChecked) {
    commitSelection([])
    return
  }

  const allKeys: RowKeyValue[] = []
  for (let i = 0; i < rows.length; i += 1) {
    if (!getProps?.(rows[i])?.disabled) {
      allKeys.push(getRecordKey(rows[i], i))
    }
  }
  commitSelection(allKeys)
}

// 6. 列宽拖拽交互（参考线模式：拖动过程零重排，松手一次应用）
const draggingColKey = shallowRef<string | null>(null)
const dragGuideLeft = shallowRef(0)
let dragStartX = 0
let dragStartLeft = 0
let dragStartWidth = 0
let dragMinWidth = 50
let dragMaxWidth = Infinity

const onResizeMouseMove = (event: MouseEvent) => {
  if (!draggingColKey.value) return
  const delta = event.clientX - dragStartX
  const clampedWidth = Math.min(dragMaxWidth, Math.max(dragMinWidth, dragStartWidth + delta))
  dragGuideLeft.value = dragStartLeft + (clampedWidth - dragStartWidth)
}

const onResizeMouseUp = (event: MouseEvent) => {
  const colKey = draggingColKey.value
  if (!colKey) return
  const delta = event.clientX - dragStartX
  const nextWidth = Math.round(
    Math.min(dragMaxWidth, Math.max(dragMinWidth, dragStartWidth + delta)),
  )

  const nextMap = new Map(resizedWidthMap.value)
  nextMap.set(colKey, nextWidth)
  resizedWidthMap.value = nextMap
  emit('columnResize', colKey, nextWidth)

  draggingColKey.value = null
  detachDragListeners()
}

function detachDragListeners() {
  if (typeof window === 'undefined') return
  window.removeEventListener('mousemove', onResizeMouseMove)
  window.removeEventListener('mouseup', onResizeMouseUp)
}

onBeforeUnmount(() => {
  detachDragListeners()
})

const startColumnResize = (event: MouseEvent, colIndex: number) => {
  event.stopPropagation()
  event.preventDefault()
  const leaf = leafColumns.value[colIndex]
  if (!leaf || !wrapperEl.value) return

  const handleEl = event.currentTarget as HTMLElement
  const cellRect = handleEl.parentElement?.getBoundingClientRect()
  const wrapRect = wrapperEl.value.getBoundingClientRect()
  if (!cellRect) return

  draggingColKey.value = leaf.key
  dragStartX = event.clientX
  dragStartWidth = effectiveColumnWidths.value[colIndex] ?? leaf.baseWidth
  dragMinWidth = leaf.effectiveMinWidth
  dragMaxWidth = leaf.effectiveMaxWidth
  dragStartLeft = cellRect.right - wrapRect.left
  dragGuideLeft.value = dragStartLeft

  window.addEventListener('mousemove', onResizeMouseMove)
  window.addEventListener('mouseup', onResizeMouseUp)
}

const resetSingleColumnWidth = (colKey: string) => {
  if (!resizedWidthMap.value.has(colKey)) return
  const next = new Map(resizedWidthMap.value)
  next.delete(colKey)
  resizedWidthMap.value = next
}

// 7. 行高、列宽与固定列样式钩子
const calcRowSize = (rowIndex: number): number => {
  if (typeof props.rowHeight === 'function') {
    const rec = displayRows.value[rowIndex]
    return rec ? props.rowHeight(rec, rowIndex) : 38
  }
  return props.rowHeight
}

const calcColumnSize = (colIndex: number): number => effectiveColumnWidths.value[colIndex] ?? 120
const calcTheadRowSize = (): number => props.headerRowHeight

// 纯声明式列（无外部动态作用域插槽）自动开启 v-memo 锁死单元格内容，滚动时零插槽重算
const getAutoCellMemoKey = (rowIndex: number, colIndex: number): unknown => {
  const col = leafColumns.value[colIndex]
  const rec = displayRows.value[rowIndex]
  if (!col || !rec) return undefined
  if (col.internalType === 'row-selection') {
    return selectedKeySet.value.has(getRecordKey(rec, rowIndex))
  }
  if (col.internalType === 'row-number') {
    return rowIndex
  }
  if ((col.slotName && slots[col.slotName]) || col.render || slots.bodyCell) {
    // 含自定义插槽或 render 时每次递增以保证插槽内外部响应式变量实时更新
    return Symbol()
  }
  return readCellValue(rec, col.dataIndex)
}

const hoveredRowIndex = shallowRef<number>(-1)

const getBodyCellExtraStyle = (_rowIndex: number, colIndex: number): CSSProperties | undefined => {
  const leftOff = stickyMeta.value.leftOffsets.get(colIndex)
  if (leftOff !== undefined) {
    return { left: `${leftOff}px` }
  }
  const rightOff = stickyMeta.value.rightOffsets.get(colIndex)
  if (rightOff !== undefined) {
    return { right: `${rightOff}px` }
  }
  return undefined
}

const getBodyCellClass = (rowIndex: number, colIndex: number): string => {
  const col = leafColumns.value[colIndex]
  const rec = displayRows.value[rowIndex]
  const classes = ['gt-body-cell', `gt-cell-align-${col?.align ?? 'left'}`]
  if (col?.className) classes.push(col.className)
  if (props.striped && rowIndex % 2 === 1) classes.push('gt-row-striped')
  if (props.hoverHighlight && hoveredRowIndex.value === rowIndex) classes.push('gt-row-hovered')
  if (rec && props.rowSelection && selectedKeySet.value.has(getRecordKey(rec, rowIndex))) {
    classes.push('gt-row-selected')
  }
  if (col?.fixed) {
    classes.push('gt-sticky-cell')
    if (colIndex === stickyMeta.value.lastLeftFixedIndex && hasLeftShadow.value) {
      classes.push('gt-sticky-shadow-right')
    }
    if (colIndex === stickyMeta.value.firstRightFixedIndex && hasRightShadow.value) {
      classes.push('gt-sticky-shadow-left')
    }
  }
  return classes.join(' ')
}

const getHeaderSpanExtraStyle = (cell: HeaderGridCell<RecordType>): CSSProperties | undefined => {
  if (cell.fixed === 'left') {
    const leftOff = stickyMeta.value.leftOffsets.get(cell.colStart)
    if (leftOff !== undefined) return { left: `${leftOff}px` }
  }
  if (cell.fixed === 'right') {
    const rightEndIdx = cell.colStart + cell.colSpan - 1
    const rightOff = stickyMeta.value.rightOffsets.get(rightEndIdx)
    if (rightOff !== undefined) return { right: `${rightOff}px` }
  }
  return undefined
}

const getHeaderCellClasses = (cell: HeaderGridCell<RecordType>): string[] => {
  const classes = ['gt-head-cell', `gt-align-${cell.column.align ?? 'left'}`]
  if (!cell.isLeaf) classes.push('gt-head-cell-group')
  if (cell.leafColumn?.sorter) classes.push('gt-head-cell-sortable')
  if (cell.fixed) {
    classes.push('gt-sticky-cell')
    const endIdx = cell.colStart + cell.colSpan - 1
    if (endIdx === stickyMeta.value.lastLeftFixedIndex && hasLeftShadow.value) {
      classes.push('gt-sticky-shadow-right')
    }
    if (cell.colStart === stickyMeta.value.firstRightFixedIndex && hasRightShadow.value) {
      classes.push('gt-sticky-shadow-left')
    }
  }
  return classes
}

const filterVisibleHeaderCells = (
  row: readonly HeaderGridCell<RecordType>[],
  visibleColSet: ReadonlySet<number>,
): HeaderGridCell<RecordType>[] => {
  return row.filter((cell) => {
    for (let c = cell.colStart; c < cell.colStart + cell.colSpan; c += 1) {
      if (visibleColSet.has(c)) return true
    }
    return false
  })
}

const onDelegatedCellClick = ({
  rowIndex,
  event,
}: {
  rowIndex: number
  columnIndex: number
  event: MouseEvent
}) => {
  const rec = displayRows.value[rowIndex]
  if (rec) {
    emit('rowClick', { record: rec, rowIndex, event })
  }
}

const onPointerMoveRow = (event: MouseEvent) => {
  if (!props.hoverHighlight) return
  const cell = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-vgrid-cell]')
  if (!cell) {
    hoveredRowIndex.value = -1
    return
  }
  const r = Number(cell.dataset.rowIndex)
  if (!Number.isNaN(r) && hoveredRowIndex.value !== r) {
    hoveredRowIndex.value = r
  }
}

// 8. 暴露命令式方法
defineExpose<GridTableExpose>({
  scrollToRow: (rowKeyOrIndex, options) => {
    const idx =
      typeof rowKeyOrIndex === 'number' && rowKeyOrIndex >= 0 && rowKeyOrIndex < displayRows.value.length
        ? rowKeyOrIndex
        : rowKeyToIndex.value.get(rowKeyOrIndex)
    if (idx !== undefined) {
      vGridRef.value?.scrollTo({
        rowIndex: idx,
        logicalPosition: options?.logicalPosition ?? 'nearest',
        behavior: options?.behavior ?? 'auto',
      })
    }
  },
  scrollToColumn: (columnKey, options) => {
    const colIdx = columnKeyToIndex.value.get(columnKey)
    if (colIdx !== undefined) {
      vGridRef.value?.scrollTo({
        columnIndex: colIdx,
        logicalPosition: options?.logicalPosition ?? 'nearest',
        behavior: options?.behavior ?? 'auto',
      })
    }
  },
  resetColumnWidths: () => {
    resizedWidthMap.value = new Map()
  },
  clearSort: () => {
    const empty: SortState = { columnKey: '', direction: null }
    internalSort.value = empty
    emit('update:sortState', empty)
    emit('sortChange', empty)
  },
})
</script>

<template>
  <div
    ref="wrapperEl"
    :class="[
      'gt-basic-wrapper',
      {
        'gt-bordered': bordered,
        'gt-resizing': Boolean(draggingColKey),
      },
      className,
    ]"
    :style="style"
    @mousemove="onPointerMoveRow"
    @mouseleave="hoveredRowIndex = -1"
  >
    <div
      v-if="draggingColKey"
      class="gt-resize-guide-line"
      :style="{ left: `${dragGuideLeft}px` }"
    />

    <VGridTable
      ref="vGridRef"
      :row-count="displayRows.length"
      :column-count="leafColumns.length"
      :row-calc-size="calcRowSize"
      :column-calc-size="calcColumnSize"
      :thead-row-count="theadRowCount"
      :thead-row-calc-size="calcTheadRowSize"
      :over-row-count="overRowCount"
      :over-column-count="overColumnCount"
      :row-stay-index-list="rowStayIndexList"
      :column-stay-index-list="mergedGroupBoundaryIndices"
      :size-version="sizeVersion"
      :loading="loading"
      :get-cell-extra-style="getBodyCellExtraStyle"
      :get-cell-class="getBodyCellClass"
      :cell-memo-key="getAutoCellMemoKey"
      @resize="handleGridResize"
      @scroll="handleGridScroll"
      @cell-click="onDelegatedCellClick"
    >
      <!-- 多级分组表头渲染 -->
      <template #theadCells="{ columnIndexList, getSpanHeadStyle }">
        <template v-for="(rowCells, depthIdx) in headerRows" :key="`hrow-${depthIdx}`">
          <div
            v-for="cell in filterVisibleHeaderCells(rowCells, new Set(columnIndexList))"
            :key="cell.key"
            role="columnheader"
            data-vgrid-head-cell=""
            :data-col-key="cell.key"
            :class="getHeaderCellClasses(cell)"
            :style="{
              ...getSpanHeadStyle(cell.rowIndex, cell.rowSpan, cell.colStart, cell.colSpan),
              ...getHeaderSpanExtraStyle(cell),
            }"
            @click="cell.leafColumn?.sorter ? toggleColumnSort(cell.key) : undefined"
          >
            <!-- 全选复选框表头 -->
            <template
              v-if="
                cell.leafColumn?.internalType === 'row-selection' &&
                rowSelection?.type !== 'radio'
              "
            >
              <input
                type="checkbox"
                class="gt-checkbox"
                :checked="allSelectableInfo.allChecked"
                :indeterminate="allSelectableInfo.indeterminate"
                @click.stop="toggleSelectAll"
              />
            </template>

            <div v-else class="gt-head-title-wrap">
              <slot
                v-if="$slots.headerCell"
                name="headerCell"
                :column="cell.column"
                :is-leaf="cell.isLeaf"
              >
                <span class="gt-head-title-text">{{ cell.column.title }}</span>
              </slot>
              <span v-else class="gt-head-title-text">{{ cell.column.title }}</span>

              <span v-if="cell.leafColumn?.sorter" class="gt-sort-sorter">
                <span
                  :class="[
                    'gt-sort-caret',
                    {
                      active:
                        activeSort.columnKey === cell.key && activeSort.direction === 'asc',
                    },
                  ]"
                >
                  ▲
                </span>
                <span
                  :class="[
                    'gt-sort-caret',
                    {
                      active:
                        activeSort.columnKey === cell.key && activeSort.direction === 'desc',
                    },
                  ]"
                >
                  ▼
                </span>
              </span>
            </div>

            <!-- 叶子列右侧拖拽调整手柄（双击复位默认宽度） -->
            <div
              v-if="
                cell.isLeaf &&
                resizable &&
                cell.leafColumn?.resizable !== false
              "
              class="gt-resize-handle"
              @mousedown="startColumnResize($event, cell.colStart)"
              @dblclick.stop="resetSingleColumnWidth(cell.key)"
              @click.stop
            />
          </div>
        </template>
      </template>

      <!-- 虚拟化单元格内容渲染 -->
      <template #bodyCell="{ rowIndex, columnIndex }">
        <template v-if="displayRows[rowIndex] && leafColumns[columnIndex]">
          <!-- 多选/单选列 -->
          <input
            v-if="leafColumns[columnIndex].internalType === 'row-selection'"
            :type="rowSelection?.type === 'radio' ? 'radio' : 'checkbox'"
            class="gt-checkbox"
            :checked="selectedKeySet.has(getRecordKey(displayRows[rowIndex], rowIndex))"
            :disabled="rowSelection?.getCheckboxProps?.(displayRows[rowIndex])?.disabled"
            @click.stop="toggleRowSelection(displayRows[rowIndex], rowIndex)"
          />

          <!-- 序号列 -->
          <span
            v-else-if="leafColumns[columnIndex].internalType === 'row-number'"
            class="gt-row-number-text"
          >
            {{ rowIndex + 1 }}
          </span>

          <!-- 具名插槽列（如 slotName: 'status'） -->
          <slot
            v-else-if="
              leafColumns[columnIndex].slotName &&
              $slots[leafColumns[columnIndex].slotName!]
            "
            :name="leafColumns[columnIndex].slotName!"
            :record="displayRows[rowIndex]"
            :value="readCellValue(displayRows[rowIndex], leafColumns[columnIndex].dataIndex)"
            :column="leafColumns[columnIndex]"
            :row-index="rowIndex"
            :column-index="columnIndex"
          />

          <!-- 列自定义 render 函数 -->
          <VNodeSlot
            v-else-if="leafColumns[columnIndex].render"
            :render="
              () =>
                leafColumns[columnIndex].render!({
                  value: readCellValue(
                    displayRows[rowIndex],
                    leafColumns[columnIndex].dataIndex,
                  ),
                  record: displayRows[rowIndex],
                  rowIndex,
                  columnIndex,
                  column: leafColumns[columnIndex],
                })
            "
          />

          <!-- 通用 #bodyCell 插槽 -->
          <slot
            v-else-if="$slots.bodyCell"
            name="bodyCell"
            :record="displayRows[rowIndex]"
            :value="readCellValue(displayRows[rowIndex], leafColumns[columnIndex].dataIndex)"
            :column="leafColumns[columnIndex]"
            :row-index="rowIndex"
            :column-index="columnIndex"
          />

          <!-- 默认文本渲染 -->
          <span
            v-else
            :class="{ 'gt-cell-ellipsis': leafColumns[columnIndex].ellipsis !== false }"
          >
            {{ readCellValue(displayRows[rowIndex], leafColumns[columnIndex].dataIndex) ?? '' }}
          </span>
        </template>
      </template>

      <template v-if="$slots.empty" #empty>
        <slot name="empty" />
      </template>
      <template v-if="$slots.loading" #loading>
        <slot name="loading" />
      </template>
    </VGridTable>
  </div>
</template>
