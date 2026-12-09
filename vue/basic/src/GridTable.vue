<script setup lang="ts" generic="RecordType extends Record<string, any> = Record<string, any>">
import { VGridTable } from '@grid-table-vue/core'
import { defineComponent, ref, useSlots, type PropType } from 'vue'
import BasicTableHeader from './components/BasicTableHeader.vue'
import { useBasicDomHover } from './hooks/useBasicDomHover'
import { useBasicPresentation } from './hooks/useBasicPresentation'
import { useBasicRowSelection } from './hooks/useBasicRowSelection'
import { useBasicTableModel } from './hooks/useBasicTableModel'
import type { GridTableExpose, GridTableProps, RowKeyValue, SortState } from './types'
import { readCellValue } from './utils/columns'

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

const model = useBasicTableModel({
  props,
  wrapperEl,
  getGridEl: () => vGridRef.value?.gridEl,
  onColumnResize: (columnKey, width) => emit('columnResize', columnKey, width),
  onSortUpdate: (nextState) => {
    emit('update:sortState', nextState)
    emit('sortChange', nextState)
  },
})

const { selectedKeySet, allSelectableInfo, toggleRowSelection, toggleSelectAll } =
  useBasicRowSelection({
    rowSelection: () => props.rowSelection,
    selectedRowKeys: () => props.selectedRowKeys,
    displayRows: model.displayRows,
    rowKeyToIndex: model.rowKeyToIndex,
    getRecordKey: model.getRecordKey,
    onUpdateSelectedRowKeys: (keys) => emit('update:selectedRowKeys', keys),
    onSelectionChange: (keys, rows) => emit('selectionChange', keys, rows),
  })

const { clearHoveredRow, onPointerMoveRow } = useBasicDomHover({
  enabled: () => props.hoverHighlight,
  getGridEl: () => vGridRef.value?.gridEl,
  resetDeps: [model.displayRows, model.leafColumns],
})

const {
  getBodyCellExtraStyle,
  getBodyCellClass,
  getHeaderCellPositionedStyle,
  getHeaderCellClasses,
  filterVisibleHeaderCells,
} = useBasicPresentation({
  leafColumns: model.leafColumns,
  displayRows: model.displayRows,
  stickyMeta: model.stickyMeta,
  selectedKeySet,
  hasLeftShadow: model.hasLeftShadow,
  hasRightShadow: model.hasRightShadow,
  striped: () => props.striped,
  rowSelection: () => props.rowSelection,
  getRecordKey: model.getRecordKey,
})

const handleGridResize = ({ width }: { width: number; height: number }) => {
  model.containerWidth.value = width
  const el = vGridRef.value?.gridEl
  if (el) model.syncShadows(el.scrollLeft, el.clientWidth, el.scrollWidth)
}

const handleGridScroll = (p: {
  scrollTop: number
  scrollLeft: number
  clientWidth: number
  scrollWidth: number
}) => {
  model.syncShadows(p.scrollLeft, p.clientWidth, p.scrollWidth)
  clearHoveredRow()
}

const calcRowSize = (rowIndex: number): number => {
  if (typeof props.rowHeight === 'function') {
    const rec = model.displayRows.value[rowIndex]
    return rec ? props.rowHeight(rec, rowIndex) : 38
  }
  return props.rowHeight
}

const calcColumnSize = (colIndex: number): number =>
  model.effectiveColumnWidths.value[colIndex] ?? 120
const calcTheadRowSize = (): number => props.headerRowHeight

const getAutoCellMemoKey = (rowIndex: number, colIndex: number): unknown => {
  const col = model.leafColumns.value[colIndex]
  const rec = model.displayRows.value[rowIndex]
  if (!col || !rec) return undefined
  if (col.internalType === 'row-selection') {
    const type = props.rowSelection?.type ?? 'checkbox'
    const checked = selectedKeySet.value.has(model.getRecordKey(rec, rowIndex))
    const disabled = Boolean(props.rowSelection?.getCheckboxProps?.(rec)?.disabled)
    return `${type}:${checked ? 1 : 0}:${disabled ? 1 : 0}`
  }
  if (col.internalType === 'row-number') return rowIndex
  if ((col.slotName && slots[col.slotName]) || col.render || slots.bodyCell) return Symbol()
  return readCellValue(rec, col.dataIndex)
}

const onDelegatedCellClick = (p: { rowIndex: number; columnIndex: number; event: MouseEvent }) => {
  const rec = model.displayRows.value[p.rowIndex]
  if (rec) emit('rowClick', { record: rec, rowIndex: p.rowIndex, event: p.event })
}

defineExpose<GridTableExpose>({
  scrollToRow: (rowKeyOrIndex, options) => {
    let idx = model.rowKeyToIndex.value.get(rowKeyOrIndex)
    if (idx === undefined && typeof rowKeyOrIndex === 'number' && Number.isInteger(rowKeyOrIndex) && rowKeyOrIndex >= 0 && rowKeyOrIndex < model.displayRows.value.length) {
      idx = rowKeyOrIndex
    }
    if (idx !== undefined) {
      vGridRef.value?.scrollTo({ rowIndex: idx, logicalPosition: options?.logicalPosition ?? 'nearest', behavior: options?.behavior ?? 'auto' })
    }
  },
  scrollToColumn: (columnKey, options) => {
    const colIdx = model.columnKeyToIndex.value.get(columnKey)
    if (colIdx !== undefined) {
      vGridRef.value?.scrollTo({ columnIndex: colIdx, logicalPosition: options?.logicalPosition ?? 'nearest', behavior: options?.behavior ?? 'auto' })
    }
  },
  resetColumnWidths: model.resetAllColumnWidths,
  clearSort: model.clearSort,
})
</script>

<template>
  <div
    ref="wrapperEl"
    :class="['gt-basic-wrapper', { 'gt-bordered': bordered, 'gt-resizing': Boolean(model.draggingColKey.value) }, className]"
    :style="style"
    @mousemove="onPointerMoveRow"
    @mouseleave="clearHoveredRow"
  >
    <div v-if="model.draggingColKey.value" class="gt-resize-guide-line" :style="{ left: `${model.dragGuideLeft.value}px` }" />

    <VGridTable
      ref="vGridRef"
      :row-count="model.displayRows.value.length"
      :column-count="model.leafColumns.value.length"
      :row-calc-size="calcRowSize"
      :column-calc-size="calcColumnSize"
      :thead-row-count="model.theadRowCount.value"
      :thead-row-calc-size="calcTheadRowSize"
      :over-row-count="overRowCount"
      :over-column-count="overColumnCount"
      :row-stay-index-list="rowStayIndexList"
      :column-stay-index-list="model.stickyMeta.value.stayIndices"
      :row-size-version="model.rowSizeVersion.value"
      :column-size-version="model.columnSizeVersion.value"
      :loading="loading"
      :get-cell-extra-style="getBodyCellExtraStyle"
      :get-cell-class="getBodyCellClass"
      :cell-memo-key="getAutoCellMemoKey"
      @resize="handleGridResize"
      @scroll="handleGridScroll"
      @cell-click="onDelegatedCellClick"
    >
      <template #theadCells="{ columnIndexList, columnSizeList, theadSizeList, getSpanHeadStyle }">
        <BasicTableHeader
          :header-rows="model.headerRows.value"
          :column-index-list="columnIndexList"
          :column-size-list="columnSizeList"
          :thead-size-list="theadSizeList"
          :row-selection="rowSelection"
          :all-selectable-info="allSelectableInfo"
          :active-sort="model.activeSort.value"
          :resizable="resizable"
          :filter-visible-header-cells="filterVisibleHeaderCells"
          :get-header-cell-classes="getHeaderCellClasses"
          :get-header-cell-positioned-style="getHeaderCellPositionedStyle"
          :get-span-head-style="getSpanHeadStyle"
          @toggle-sort="model.toggleColumnSort"
          @toggle-select-all="toggleSelectAll"
          @start-resize="model.startColumnResize"
          @reset-column-width="model.resetSingleColumnWidth"
        >
          <template v-if="$slots.headerCell" #headerCell="slotProps">
            <slot name="headerCell" v-bind="slotProps" />
          </template>
        </BasicTableHeader>
      </template>

      <template #bodyCell="{ rowIndex, columnIndex }">
        <template v-if="model.displayRows.value[rowIndex] && model.leafColumns.value[columnIndex]">
          <input
            v-if="model.leafColumns.value[columnIndex].internalType === 'row-selection'"
            :type="rowSelection?.type === 'radio' ? 'radio' : 'checkbox'"
            class="gt-checkbox"
            :checked="selectedKeySet.has(model.getRecordKey(model.displayRows.value[rowIndex], rowIndex))"
            :disabled="rowSelection?.getCheckboxProps?.(model.displayRows.value[rowIndex])?.disabled"
            @click.stop="toggleRowSelection(model.displayRows.value[rowIndex], rowIndex)"
          />

          <span v-else-if="model.leafColumns.value[columnIndex].internalType === 'row-number'" class="gt-row-number-text">
            {{ rowIndex + 1 }}
          </span>

          <slot
            v-else-if="model.leafColumns.value[columnIndex].slotName && $slots[model.leafColumns.value[columnIndex].slotName!]"
            :name="model.leafColumns.value[columnIndex].slotName!"
            :record="model.displayRows.value[rowIndex]"
            :value="readCellValue(model.displayRows.value[rowIndex], model.leafColumns.value[columnIndex].dataIndex)"
            :column="model.leafColumns.value[columnIndex]"
            :row-index="rowIndex"
            :column-index="columnIndex"
          />

          <VNodeSlot
            v-else-if="model.leafColumns.value[columnIndex].render"
            :render="
              () =>
                model.leafColumns.value[columnIndex].render!({
                  value: readCellValue(model.displayRows.value[rowIndex], model.leafColumns.value[columnIndex].dataIndex),
                  record: model.displayRows.value[rowIndex],
                  rowIndex,
                  columnIndex,
                  column: model.leafColumns.value[columnIndex],
                })
            "
          />

          <slot
            v-else-if="$slots.bodyCell"
            name="bodyCell"
            :record="model.displayRows.value[rowIndex]"
            :value="readCellValue(model.displayRows.value[rowIndex], model.leafColumns.value[columnIndex].dataIndex)"
            :column="model.leafColumns.value[columnIndex]"
            :row-index="rowIndex"
            :column-index="columnIndex"
          />

          <span v-else :class="{ 'gt-cell-ellipsis': model.leafColumns.value[columnIndex].ellipsis !== false }">
            {{ readCellValue(model.displayRows.value[rowIndex], model.leafColumns.value[columnIndex].dataIndex) ?? '' }}
          </span>
        </template>
      </template>

      <template v-if="$slots.empty" #empty><slot name="empty" /></template>
      <template v-if="$slots.loading" #loading><slot name="loading" /></template>
    </VGridTable>
  </div>
</template>
