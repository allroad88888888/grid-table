<script setup lang="ts" generic="RecordType extends Record<string, any> = Record<string, any>">
import { VGridTable } from '@grid-table-vue/core'
import type { AreaRange } from '../plugins/areaSelected/types'
import TheadContextMenu from '../plugins/contextMenu/TheadContextMenu.vue'
import type { CopyResult } from '../plugins/copy/types'
import type {
  BatchCellChangePayload,
  CellChangeItem,
  CellEditSource,
  EditingCell,
} from '../plugins/edit/types'
import FilterPopover from '../plugins/filter/FilterPopover.vue'
import type { FilterState } from '../plugins/filter/types'
import type { FocusPosition } from '../plugins/keyboard/types'
import type { TablePasteApplyResult } from '../plugins/paste/types'
import type { SortState } from '../plugins/sort/types'
import type {
  RowKeyValue,
  TableViewExpose,
  TableViewProps,
  TableViewSlots,
} from '../types'
import TableBodyLayer from './TableBodyLayer.vue'
import TableHeaderLayer from './TableHeaderLayer.vue'
import { useTableViewModel } from './useTableViewModel'

const props = withDefaults(defineProps<TableViewProps<RecordType>>(), {
  rowKey: 'id',
  rowHeight: 38,
  headerRowHeight: 38,
  cellDefaultWidth: 120,
  minColumnWidth: 52,
  maxColumnWidth: Infinity,
  loading: false,
  zebra: false,
  showHorizontalBorder: true,
  showVerticalBorder: true,
  hoverHighlight: true,
  enableColumnResize: true,
  enableRowNumber: false,
  enableSelectArea: false,
  enableCopy: false,
  enableEdit: false,
  enablePaste: false,
  stickyMergeCell: true,
  enableKeyboard: true,
  enableAria: true,
  enableHeadContextMenu: false,
  overRowCount: 10,
  overColumnCount: 4,
  enableSpeedDelay: false,
})

const emit = defineEmits<{
  'update:dataSource': [rows: RecordType[]]
  'update:selectedRowKeys': [keys: RowKeyValue[]]
  selectionChange: [keys: RowKeyValue[], rows: RecordType[]]
  sortChange: [sortState: SortState, prevState: SortState]
  filterChange: [filterState: FilterState]
  areaChange: [area: AreaRange | null]
  copy: [result: CopyResult]
  paste: [result: TablePasteApplyResult<RecordType>]
  pasteError: [error: Error]
  cellChange: [change: CellChangeItem<RecordType>, source: CellEditSource]
  batchCellChange: [payload: BatchCellChangePayload<RecordType>]
  editStart: [cell: EditingCell]
  editCancel: [cell: EditingCell]
  focusChange: [pos: FocusPosition | null]
  columnResize: [columnKey: string, width: number]
  rowClick: [payload: { record: RecordType; rowIndex: number; event: MouseEvent }]
}>()

defineSlots<TableViewSlots<RecordType>>()

const vm = useTableViewModel(props, {
  updateDataSource: (rows) => emit('update:dataSource', rows),
  updateSelectedRowKeys: (keys) => emit('update:selectedRowKeys', keys),
  selectionChange: (keys, rows) => emit('selectionChange', keys, rows),
  sortChange: (next, prev) => emit('sortChange', next, prev),
  filterChange: (state) => emit('filterChange', state),
  areaChange: (area) => emit('areaChange', area),
  copy: (res) => emit('copy', res),
  paste: (res) => emit('paste', res),
  pasteError: (err) => emit('pasteError', err),
  cellChange: (change, source) => emit('cellChange', change, source),
  batchCellChange: (payload) => emit('batchCellChange', payload),
  editStart: (cell) => emit('editStart', cell),
  editCancel: (cell) => emit('editCancel', cell),
  focusChange: (pos) => emit('focusChange', pos),
  columnResize: (key, width) => emit('columnResize', key, width),
  rowClick: (payload) => emit('rowClick', payload),
})

const { wrapperEl, vGridRef } = vm

defineExpose<TableViewExpose<RecordType>>(vm.expose)
</script>

<template>
  <div
    ref="wrapperEl"
    data-grid-table=""
    tabindex="-1"
    :class="[
      'gtv-wrapper',
      ...vm.borderClasses.value,
      {
        'gtv-resizing': Boolean(vm.colState.draggingColKey.value),
        'gtv-area-selecting': vm.interactions.isAreaEnabled.value,
      },
      className,
    ]"
    :style="style"
    @mousemove="vm.interactions.onPointerMoveRow"
    @mouseleave="vm.interactions.applyDomHoverRow(-1)"
    @keydown="vm.interactions.handleKeyboardDown"
    @copy="vm.interactions.handleNativeCopy"
    @paste="vm.editPaste.handleNativePaste"
  >
    <div
      v-if="vm.colState.draggingColKey.value"
      class="gtv-resize-guide-line"
      :style="{ left: `${vm.colState.dragGuideLeft.value}px` }"
    />

    <VGridTable
      ref="vGridRef"
      :row-count="vm.tableData.displayRows.value.length"
      :column-count="vm.colState.leafColumns.value.length"
      :row-calc-size="vm.calcRowSize"
      :column-calc-size="vm.calcColumnSize"
      :thead-row-count="vm.colState.theadRowCount.value"
      :thead-row-calc-size="vm.calcTheadRowSize"
      :over-row-count="overRowCount"
      :over-column-count="overColumnCount"
      :row-stay-index-list="rowStayIndexList"
      :column-stay-index-list="vm.colState.stickyMeta.value.stayIndices"
      :row-size-version="vm.tableData.rowSizeVersion.value"
      :column-size-version="vm.colState.columnSizeVersion.value"
      :loading="loading"
      :speed-threshold="speedThreshold"
      :idle-delay="idleDelay"
      :enable-speed-delay="enableSpeedDelay"
      :table-role="enableAria ? 'grid' : 'table'"
      :aria-label="enableAria ? ariaLabel : undefined"
      :aria-rowcount="enableAria ? vm.tableData.displayRows.value.length + vm.colState.theadRowCount.value : undefined"
      :aria-colcount="enableAria ? vm.colState.leafColumns.value.length : undefined"
      :aria-activedescendant="vm.activeCellDomId.value"
      @resize="vm.scrollMetrics.handleGridResize"
      @scroll="vm.scrollMetrics.handleGridScroll"
      @cell-click="vm.handleDelegatedCellClick"
    >
      <template #theadCells="{ columnIndexList, columnSizeList, theadSizeList, getSpanHeadStyle }">
        <TableHeaderLayer
          :header-rows="vm.colState.headerRows.value"
          :column-index-list="columnIndexList"
          :column-size-list="columnSizeList"
          :thead-size-list="theadSizeList"
          :sticky-meta="vm.colState.stickyMeta.value"
          :has-left-shadow="vm.scrollMetrics.hasLeftShadow.value"
          :has-right-shadow="vm.scrollMetrics.hasRightShadow.value"
          :enable-aria="enableAria"
          :enable-column-resize="enableColumnResize"
          :row-selection="rowSelection"
          :all-selectable-info="vm.selectionApi.allSelectableInfo.value"
          :selected-area="vm.interactions.selectedArea.value"
          :sort-map="vm.sortApi.sortMap.value"
          :sort-count="vm.sortApi.sortState.value.length"
          :has-column-filter="vm.filterApi.hasColumnFilter"
          :get-span-head-style="getSpanHeadStyle"
          @header-click="vm.interactions.handleHeaderClick"
          @header-context-menu="vm.overlays.openHeaderContextMenu"
          @toggle-select-all="vm.selectionApi.toggleSelectAll"
          @toggle-sort="(key, shift) => vm.sortApi.toggleColumnSort(key, shift)"
          @open-filter="vm.overlays.openFilterPopover"
          @start-resize="vm.colState.startColumnResize"
          @reset-column-width="vm.colState.resetSingleColumnWidth"
        >
          <template v-if="$slots.headerCell" #headerCell="slotProps">
            <slot name="headerCell" v-bind="slotProps" />
          </template>
        </TableHeaderLayer>
      </template>

      <template
        #tbodyCells="{
          rowIndexList,
          columnIndexList,
          rowSizeList,
          columnSizeList,
          theadHeight,
          tbodyViewportHeight,
          getCellStyleByIndex,
        }"
      >
        <TableBodyLayer
          :row-index-list="rowIndexList"
          :column-index-list="columnIndexList"
          :row-size-list="rowSizeList"
          :column-size-list="columnSizeList"
          :thead-height="theadHeight"
          :tbody-viewport-height="tbodyViewportHeight"
          :thead-row-count="vm.colState.theadRowCount.value"
          :display-rows="vm.tableData.displayRows.value"
          :leaf-columns="vm.colState.leafColumns.value"
          :sticky-meta="vm.colState.stickyMeta.value"
          :has-left-shadow="vm.scrollMetrics.hasLeftShadow.value"
          :has-right-shadow="vm.scrollMetrics.hasRightShadow.value"
          :zebra="zebra"
          :enable-aria="enableAria"
          :grid-dom-id="vm.gridDomId"
          :row-number-start-index="vm.rowNumberStartIndex.value"
          :row-selection="rowSelection"
          :selected-key-set="vm.selectionApi.selectedKeySet.value"
          :selected-area="vm.interactions.selectedArea.value"
          :copied-area="vm.interactions.copiedArea.value"
          :focus-position="vm.interactions.focusPosition.value"
          :is-tree-mode="vm.tableData.isTreeMode.value"
          :tree-indent-size="vm.tableData.treeIndentSize.value"
          :row-tree-meta-map="vm.tableData.rowTreeMetaMap.value"
          :is-row-collapsed="vm.tableData.isRowCollapsed"
          :get-row-key="vm.tableData.getRecordKey"
          :should-skip-ordinary-cell="vm.mergeApi.shouldSkipOrdinaryCell"
          :get-visible-merge-overlays="vm.mergeApi.getVisibleMergeOverlays"
          :get-cell-style-by-index="getCellStyleByIndex"
          :edit-context="vm.editPaste.bodyEditContext.value"
          :on-toggle-row-selection="vm.selectionApi.toggleRowSelection"
          :on-toggle-row-expand="vm.handleTreeExpandRecord"
          @cell-mouse-down="vm.interactions.handleCellMouseDown"
          @cell-mouse-enter="(r, c, ev) => vm.interactions.extendCellSelection(r, c, ev)"
          @cell-double-click="(r, c) => vm.editPaste.handleCellDoubleClick(r, c)"
        >
          <template v-for="(_, slotName) in $slots" :key="slotName" #[slotName]="slotProps">
            <slot :name="slotName" v-bind="slotProps" />
          </template>
        </TableBodyLayer>
      </template>

      <template v-if="$slots.empty" #empty><slot name="empty" /></template>
      <template v-if="$slots.loading" #loading><slot name="loading" /></template>
    </VGridTable>

    <TheadContextMenu
      :menu="vm.overlays.contextMenuState.value"
      :hidden-count="vm.colState.hiddenColumnKeys.value.size"
      :can-hide-column="vm.visibleBusinessColumnCount.value > 1"
      :locale="vm.mergedLocale.value"
      @close="vm.overlays.contextMenuState.value = null"
      @pin="(key, fixed) => vm.colState.setColumnFixed(key, fixed)"
      @hide="(key) => vm.colState.setColumnHidden(key, true)"
      @show-all-hidden="vm.colState.showAllHiddenColumns"
      @auto-fit="vm.colState.autoColumnsSize()"
      @reset-widths="vm.colState.resetColumnWidths"
    />

    <FilterPopover
      :popover="vm.overlays.activeFilterPopover.value"
      :current-value="
        vm.overlays.activeFilterPopover.value
          ? vm.filterApi.filterState.value.get(vm.overlays.activeFilterPopover.value.columnKey)
          : undefined
      "
      :locale="vm.mergedLocale.value"
      @apply="(colKey, val) => vm.filterApi.setColumnFilter(colKey, val)"
      @close="vm.overlays.activeFilterPopover.value = null"
    />
  </div>
</template>
