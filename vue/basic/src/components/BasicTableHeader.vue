<script setup lang="ts" generic="RecordType extends Record<string, any> = Record<string, any>">
import type { CSSProperties } from 'vue'
import type { HeaderGridCell, RowSelectionConfig, SortState } from '../types'

defineProps<{
  headerRows: readonly (readonly HeaderGridCell<RecordType>[])[]
  columnIndexList: readonly number[]
  columnSizeList: readonly number[]
  theadSizeList: readonly number[]
  rowSelection?: RowSelectionConfig<RecordType>
  allSelectableInfo: { allChecked: boolean; indeterminate: boolean }
  activeSort: SortState
  resizable: boolean
  filterVisibleHeaderCells: (
    row: readonly HeaderGridCell<RecordType>[],
    visibleColSet: ReadonlySet<number>,
  ) => HeaderGridCell<RecordType>[]
  getHeaderCellClasses: (cell: HeaderGridCell<RecordType>) => string[]
  getHeaderCellPositionedStyle: (
    cell: HeaderGridCell<RecordType>,
    getSpanHeadStyle: (rowStart: number, rowSpan: number, colStart: number, colSpan: number) => CSSProperties,
    columnSizeList: readonly number[],
    theadSizeList: readonly number[],
  ) => CSSProperties
  getSpanHeadStyle: (
    rowStart: number,
    rowSpan: number,
    colStart: number,
    colSpan: number,
  ) => CSSProperties
}>()

const emit = defineEmits<{
  toggleSort: [columnKey: string]
  toggleSelectAll: []
  startResize: [event: MouseEvent, colStart: number]
  resetColumnWidth: [columnKey: string]
}>()
</script>

<template>
  <template v-for="(rowCells, depthIdx) in headerRows" :key="`hrow-${depthIdx}`">
    <div
      v-for="cell in filterVisibleHeaderCells(rowCells, new Set(columnIndexList))"
      :key="cell.key"
      role="columnheader"
      data-vgrid-head-cell=""
      :data-col-key="cell.key"
      :class="getHeaderCellClasses(cell)"
      :style="getHeaderCellPositionedStyle(cell, getSpanHeadStyle, columnSizeList, theadSizeList)"
      @click="cell.leafColumn?.sorter ? emit('toggleSort', cell.key) : undefined"
    >
      <template
        v-if="cell.leafColumn?.internalType === 'row-selection' && rowSelection?.type !== 'radio'"
      >
        <input
          type="checkbox"
          class="gt-checkbox"
          :checked="allSelectableInfo.allChecked"
          :indeterminate="allSelectableInfo.indeterminate"
          @click.stop="emit('toggleSelectAll')"
        />
      </template>

      <div v-else class="gt-head-title-wrap">
        <slot v-if="$slots.headerCell" name="headerCell" :column="cell.column" :is-leaf="cell.isLeaf">
          <span class="gt-head-title-text">{{ cell.column.title }}</span>
        </slot>
        <span v-else class="gt-head-title-text">{{ cell.column.title }}</span>

        <span v-if="cell.leafColumn?.sorter" class="gt-sort-sorter">
          <span
            :class="[
              'gt-sort-caret',
              { active: activeSort.columnKey === cell.key && activeSort.direction === 'asc' },
            ]"
          >
            ▲
          </span>
          <span
            :class="[
              'gt-sort-caret',
              { active: activeSort.columnKey === cell.key && activeSort.direction === 'desc' },
            ]"
          >
            ▼
          </span>
        </span>
      </div>

      <div
        v-if="cell.isLeaf && resizable && cell.leafColumn?.resizable !== false"
        class="gt-resize-handle"
        @mousedown="emit('startResize', $event, cell.colStart)"
        @dblclick.stop="emit('resetColumnWidth', cell.key)"
        @click.stop
      />
    </div>
  </template>
</template>
