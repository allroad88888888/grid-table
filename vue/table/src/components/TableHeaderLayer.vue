<script setup lang="ts" generic="RecordType extends Record<string, any> = Record<string, any>">
import { computed, type CSSProperties } from 'vue'
import type { AreaRange } from '../plugins/areaSelected/types'
import type { SortDirection } from '../plugins/sort/types'
import type { ViewHeaderGridCell, ViewRowSelectionConfig } from '../types'
import { computeHeaderCellPositionedStyle, type StickyColumnsMeta } from '../utils/columns'

const props = defineProps<{
  headerRows: readonly (readonly ViewHeaderGridCell<RecordType>[])[]
  columnIndexList: readonly number[]
  columnSizeList: readonly number[]
  theadSizeList: readonly number[]
  stickyMeta: StickyColumnsMeta
  hasLeftShadow: boolean
  hasRightShadow: boolean
  enableAria: boolean
  enableColumnResize: boolean
  rowSelection?: ViewRowSelectionConfig<RecordType>
  allSelectableInfo: { allChecked: boolean; indeterminate: boolean }
  selectedArea: AreaRange | null
  sortMap: ReadonlyMap<string, { direction: SortDirection; priority: number }>
  sortCount: number
  hasColumnFilter: (columnKey: string) => boolean
  getSpanHeadStyle: (
    rowStart: number,
    rowSpan: number,
    colStart: number,
    colSpan: number,
  ) => CSSProperties
}>()

const emit = defineEmits<{
  headerClick: [event: MouseEvent, cell: ViewHeaderGridCell<RecordType>]
  headerContextMenu: [event: MouseEvent, cell: ViewHeaderGridCell<RecordType>]
  toggleSelectAll: []
  toggleSort: [columnKey: string, shiftKey: boolean]
  openFilter: [event: MouseEvent, cell: ViewHeaderGridCell<RecordType>]
  startResize: [event: MouseEvent, colStart: number]
  resetColumnWidth: [columnKey: string]
}>()

const visibleColSet = computed(() => new Set<number>(props.columnIndexList))

const filterVisibleHeaderCells = (
  row: readonly ViewHeaderGridCell<RecordType>[],
): ViewHeaderGridCell<RecordType>[] => {
  const set = visibleColSet.value
  return row.filter((cell) => {
    if (cell.fixed) return true
    for (let c = cell.colStart; c < cell.colStart + cell.colSpan; c += 1) {
      if (set.has(c)) return true
    }
    return false
  })
}

const getHeaderCellClasses = (cell: ViewHeaderGridCell<RecordType>): string[] => {
  const classes = ['gtv-head-cell', `gtv-align-${cell.column.align ?? 'left'}`]
  if (!cell.isLeaf) classes.push('gtv-head-cell-group')
  if (cell.leafColumn?.sorter) classes.push('gtv-head-cell-sortable')
  if (
    cell.isLeaf &&
    props.selectedArea?.includeHeader &&
    cell.leafColumn?.enableSelectArea !== false &&
    cell.colStart >= props.selectedArea.columnStartIndex &&
    cell.colStart <= props.selectedArea.columnEndIndex
  ) {
    classes.push('gtv-head-col-selected')
  }
  if (cell.fixed) {
    classes.push('gtv-sticky-cell')
    const endIdx = cell.colStart + cell.colSpan - 1
    if (endIdx === props.stickyMeta.lastLeftFixedIndex && props.hasLeftShadow) {
      classes.push('gtv-sticky-shadow-right')
    }
    if (cell.colStart === props.stickyMeta.firstRightFixedIndex && props.hasRightShadow) {
      classes.push('gtv-sticky-shadow-left')
    }
  }
  return classes
}

const getHeaderStyle = (cell: ViewHeaderGridCell<RecordType>): CSSProperties =>
  computeHeaderCellPositionedStyle({
    cell,
    stickyMeta: props.stickyMeta,
    columnSizeList: props.columnSizeList,
    theadSizeList: props.theadSizeList,
    getSpanHeadStyle: props.getSpanHeadStyle,
  })
</script>

<template>
  <div
    v-for="(rowCells, depthIdx) in headerRows"
    :key="`hrow-${depthIdx}`"
    :role="enableAria ? 'row' : undefined"
    :aria-rowindex="enableAria ? depthIdx + 1 : undefined"
    style="display: contents"
  >
    <div
      v-for="cell in filterVisibleHeaderCells(rowCells)"
      :key="cell.key"
      role="columnheader"
      data-vgrid-head-cell=""
      :data-col-key="cell.key"
      :aria-colindex="enableAria ? cell.colStart + 1 : undefined"
      :aria-sort="
        enableAria && sortMap.get(cell.key)
          ? sortMap.get(cell.key)?.direction === 'asc'
            ? 'ascending'
            : 'descending'
          : undefined
      "
      :class="getHeaderCellClasses(cell)"
      :style="getHeaderStyle(cell)"
      @click="emit('headerClick', $event, cell)"
      @contextmenu="emit('headerContextMenu', $event, cell)"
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
          class="gtv-checkbox"
          :checked="allSelectableInfo.allChecked"
          :indeterminate="allSelectableInfo.indeterminate"
          @click.stop="emit('toggleSelectAll')"
        />
      </template>

      <div v-else class="gtv-head-title-wrap">
        <slot
          v-if="$slots.headerCell"
          name="headerCell"
          :column="cell.column"
          :is-leaf="cell.isLeaf"
        >
          <span class="gtv-head-title-text">{{ cell.column.title }}</span>
        </slot>
        <span v-else class="gtv-head-title-text">{{ cell.column.title }}</span>

        <!-- 排序触发器（支持多列优先级角标） -->
        <button
          v-if="cell.leafColumn?.sorter"
          type="button"
          class="gtv-sort-trigger"
          :aria-label="`排序 ${cell.column.title}`"
          @click.stop="emit('toggleSort', cell.key, $event.shiftKey)"
        >
          <span class="gtv-sort-carets">
            <span
              :class="[
                'gtv-sort-caret',
                { active: sortMap.get(cell.key)?.direction === 'asc' },
              ]"
            >
              ▲
            </span>
            <span
              :class="[
                'gtv-sort-caret',
                { active: sortMap.get(cell.key)?.direction === 'desc' },
              ]"
            >
              ▼
            </span>
          </span>
          <span v-if="sortCount > 1 && sortMap.get(cell.key)" class="gtv-sort-priority">
            {{ sortMap.get(cell.key)?.priority }}
          </span>
        </button>

        <!-- 筛选触发器 -->
        <button
          v-if="cell.leafColumn && (cell.leafColumn.filterType || cell.leafColumn.filterFn)"
          type="button"
          :class="['gtv-filter-trigger', { active: hasColumnFilter(cell.key) }]"
          :aria-label="`筛选 ${cell.column.title}`"
          @click.stop="emit('openFilter', $event, cell)"
        >
          ⏷
        </button>
      </div>

      <!-- 拖拽调整列宽手柄 -->
      <div
        v-if="cell.isLeaf && enableColumnResize && cell.leafColumn?.resizable !== false"
        class="gtv-resize-handle"
        @mousedown="emit('startResize', $event, cell.colStart)"
        @dblclick.stop="emit('resetColumnWidth', cell.key)"
        @click.stop
      />
    </div>
  </div>
</template>
