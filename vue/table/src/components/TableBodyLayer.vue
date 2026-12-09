<script setup lang="ts" generic="RecordType extends Record<string, any> = Record<string, any>">
import { computed, type CSSProperties } from 'vue'
import { getAreaBorderFlags, isCellInArea } from '../plugins/areaSelected/areaUtils'
import type { AreaRange } from '../plugins/areaSelected/types'
import type { TableBodyEditContext } from '../plugins/edit/types'
import type { FocusPosition } from '../plugins/keyboard/types'
import type { MergeOverlayDescriptor } from '../plugins/mergeCells/types'
import type { FlattenedTreeRow } from '../plugins/tree/types'
import type {
  ResolvedViewLeafColumn,
  RowKeyValue,
  ViewRowSelectionConfig,
} from '../types'
import type { StickyColumnsMeta } from '../utils/columns'
import TableCellContent from './TableCellContent.vue'

const props = defineProps<{
  rowIndexList: readonly number[]
  columnIndexList: readonly number[]
  rowSizeList: readonly number[]
  columnSizeList: readonly number[]
  theadHeight: number
  tbodyViewportHeight: number
  theadRowCount: number
  displayRows: readonly RecordType[]
  leafColumns: readonly ResolvedViewLeafColumn<RecordType>[]
  stickyMeta: StickyColumnsMeta
  hasLeftShadow: boolean
  hasRightShadow: boolean
  zebra: boolean
  enableAria: boolean
  gridDomId?: string
  rowNumberStartIndex: number
  rowSelection?: ViewRowSelectionConfig<RecordType>
  selectedKeySet: ReadonlySet<RowKeyValue>
  selectedArea: AreaRange | null
  copiedArea: AreaRange | null
  focusPosition: FocusPosition | null
  isTreeMode: boolean
  treeIndentSize: number
  rowTreeMetaMap: ReadonlyMap<RowKeyValue, FlattenedTreeRow<RecordType>>
  isRowCollapsed: (rowKey: RowKeyValue) => boolean
  getRowKey: (record: RecordType, index: number) => RowKeyValue
  shouldSkipOrdinaryCell: (rowIndex: number, columnIndex: number) => boolean
  getVisibleMergeOverlays: (params: {
    visibleRows: readonly number[]
    visibleCols: readonly number[]
    rowOffsets: readonly number[]
    colOffsets: readonly number[]
    theadHeight: number
    tbodyViewportHeight: number
  }) => MergeOverlayDescriptor[]
  getCellStyleByIndex: (rowIndex: number, columnIndex: number) => CSSProperties
  editContext?: TableBodyEditContext
  onToggleRowSelection: (record: RecordType, rowIndex: number) => void
  onToggleRowExpand: (record: RecordType, rowIndex: number) => void
}>()

const emit = defineEmits<{
  cellMouseDown: [rowIndex: number, colIndex: number, event: MouseEvent]
  cellMouseEnter: [rowIndex: number, colIndex: number, event: MouseEvent]
  cellDoubleClick: [rowIndex: number, colIndex: number, event: MouseEvent]
}>()

const visibleOverlays = computed(() =>
  props.getVisibleMergeOverlays({
    visibleRows: props.rowIndexList,
    visibleCols: props.columnIndexList,
    rowOffsets: props.rowSizeList,
    colOffsets: props.columnSizeList,
    theadHeight: props.theadHeight,
    tbodyViewportHeight: props.tbodyViewportHeight,
  }),
)

const getBodyCellExtraStyle = (colIndex: number): CSSProperties | undefined => {
  const leftOff = props.stickyMeta.leftOffsets.get(colIndex)
  if (leftOff !== undefined) return { left: `${leftOff}px` }
  const rightOff = props.stickyMeta.rightOffsets.get(colIndex)
  if (rightOff !== undefined) return { right: `${rightOff}px` }
  return undefined
}

const getBodyCellClasses = (rowIndex: number, colIndex: number): string[] => {
  const col = props.leafColumns[colIndex]
  const rec = props.displayRows[rowIndex]
  const classes = ['v-grid-tbody-cell', 'gtv-body-cell', `gtv-align-${col?.align ?? 'left'}`]
  if (col?.className) classes.push(col.className)
  if (props.zebra && rowIndex % 2 === 1) classes.push('gtv-row-striped')
  if (rec && props.rowSelection && props.selectedKeySet.has(props.getRowKey(rec, rowIndex))) {
    classes.push('gtv-row-selected')
  }
  if (col?.fixed) {
    classes.push('gtv-sticky-cell')
    if (colIndex === props.stickyMeta.lastLeftFixedIndex && props.hasLeftShadow) {
      classes.push('gtv-sticky-shadow-right')
    }
    if (colIndex === props.stickyMeta.firstRightFixedIndex && props.hasRightShadow) {
      classes.push('gtv-sticky-shadow-left')
    }
  }

  // 仅对允许选区的列渲染选区与复制高亮，避免跨过 enableSelectArea: false 列时误高亮
  if (col?.enableSelectArea !== false) {
    const areaFlags = getAreaBorderFlags(props.selectedArea, rowIndex, colIndex)
    if (areaFlags.inArea) {
      classes.push('gtv-area-selected')
      if (areaFlags.top) classes.push('gtv-area-top')
      if (areaFlags.bottom) classes.push('gtv-area-bottom')
      if (areaFlags.left) classes.push('gtv-area-left')
      if (areaFlags.right) classes.push('gtv-area-right')
    }

    const copyFlags = getAreaBorderFlags(props.copiedArea, rowIndex, colIndex)
    if (copyFlags.inArea) {
      if (copyFlags.top) classes.push('gtv-copy-top')
      if (copyFlags.bottom) classes.push('gtv-copy-bottom')
      if (copyFlags.left) classes.push('gtv-copy-left')
      if (copyFlags.right) classes.push('gtv-copy-right')
    }
  }

  const fp = props.focusPosition
  if (fp && fp.region === 'tbody' && fp.rowIndex === rowIndex && fp.columnIndex === colIndex) {
    classes.push('gtv-cell-focused')
  }
  if (props.editContext?.isCellEditing(rowIndex, colIndex)) {
    classes.push('gtv-cell-editing')
  }

  return classes
}

const getMergeOverlayStyle = (overlay: MergeOverlayDescriptor): CSSProperties => {
  const style: CSSProperties = {
    position: 'absolute',
    top: `${overlay.top}px`,
    width: `${overlay.width}px`,
    height: `${overlay.height}px`,
  }
  if (overlay.fixed === 'left') {
    style.left = `calc(${overlay.stickyHorizontalOffset}px + var(--gtv-scroll-left, 0px))`
    style.zIndex = 4
  } else if (overlay.fixed === 'right') {
    style.right = `calc(${overlay.stickyHorizontalOffset}px + var(--gtv-scroll-right, 0px))`
    style.zIndex = 4
  } else {
    style.left = `${overlay.left}px`
    style.zIndex = 2
  }
  return style
}

const getMergeInnerStyle = (overlay: MergeOverlayDescriptor): CSSProperties | undefined => {
  if (!overlay.isStickyTall) return undefined
  return {
    position: 'sticky',
    top: `${overlay.stickyTop}px`,
    height: `${overlay.stickyHeight}px`,
  }
}
</script>

<template>
  <!-- 1. 普通单元格层（自动跳过被 mergeCells 覆盖的格子与锚点，display: contents 保留 Grid 布局并补齐 ARIA row 语义） -->
  <div
    v-for="rIdx in rowIndexList"
    :key="`vr-${rIdx}`"
    :role="enableAria ? 'row' : undefined"
    :aria-rowindex="enableAria ? rIdx + theadRowCount + 1 : undefined"
    style="display: contents"
  >
    <template v-for="cIdx in columnIndexList" :key="`vc-${rIdx}-${cIdx}`">
      <div
        v-if="displayRows[rIdx] && leafColumns[cIdx] && !shouldSkipOrdinaryCell(rIdx, cIdx)"
        :id="enableAria && gridDomId ? `${gridDomId}-c-${rIdx}-${cIdx}` : undefined"
        role="gridcell"
        data-vgrid-cell=""
        :data-row-index="rIdx"
        :data-col-index="cIdx"
        :aria-colindex="enableAria ? cIdx + 1 : undefined"
        :aria-selected="
          enableAria && leafColumns[cIdx].enableSelectArea !== false
            ? isCellInArea(selectedArea, rIdx, cIdx) || undefined
            : undefined
        "
        :class="getBodyCellClasses(rIdx, cIdx)"
        :style="{
          ...getCellStyleByIndex(rIdx, cIdx),
          ...getBodyCellExtraStyle(cIdx),
        }"
        @mousedown="emit('cellMouseDown', rIdx, cIdx, $event)"
        @mouseenter="emit('cellMouseEnter', rIdx, cIdx, $event)"
        @dblclick="emit('cellDoubleClick', rIdx, cIdx, $event)"
      >
        <div class="v-grid-cell-inner gtv-cell-inner">
          <TableCellContent
            :record="displayRows[rIdx]"
            :column="leafColumns[cIdx]"
            :row-index="rIdx"
            :column-index="cIdx"
            :row-number-start-index="rowNumberStartIndex"
            :row-selection="rowSelection"
            :is-row-selected="selectedKeySet.has(getRowKey(displayRows[rIdx], rIdx))"
            :is-tree-mode="isTreeMode"
            :tree-indent-size="treeIndentSize"
            :tree-meta="rowTreeMetaMap.get(getRowKey(displayRows[rIdx], rIdx))"
            :is-tree-row-collapsed="isRowCollapsed(getRowKey(displayRows[rIdx], rIdx))"
            :is-editing="editContext?.isCellEditing(rIdx, cIdx)"
            :editing-cell="editContext?.editingCell"
            :edit-draft="editContext?.editDraft"
            :edit-version="editContext?.editVersion"
            :on-update-draft="editContext?.updateDraft"
            :on-commit-edit="editContext?.commitEdit"
            :on-cancel-edit="editContext?.cancelEdit"
            :on-toggle-row-selection="onToggleRowSelection"
            :on-toggle-row-expand="onToggleRowExpand"
          >
            <template v-for="(_, slotName) in $slots" :key="slotName" #[slotName]="slotProps">
              <slot :name="slotName" v-bind="slotProps" />
            </template>
          </TableCellContent>
        </div>
      </div>
    </template>
  </div>

  <!-- 2. 独立 Merge Overlay 层（与普通单元格共用 TableCellContent，彻底消除自定义渲染降级） -->
  <div
    v-for="overlay in visibleOverlays"
    :key="overlay.id"
    :role="enableAria ? 'row' : undefined"
    :aria-rowindex="enableAria ? overlay.rowStart + theadRowCount + 1 : undefined"
    style="display: contents"
  >
    <div
      :id="enableAria && gridDomId ? `${gridDomId}-c-${overlay.rowStart}-${overlay.colStart}` : undefined"
      role="gridcell"
      data-vgrid-cell=""
      data-merge-overlay=""
      :data-row-index="overlay.rowStart"
      :data-col-index="overlay.colStart"
      :aria-colindex="enableAria ? overlay.colStart + 1 : undefined"
      :aria-rowspan="enableAria ? overlay.rowSpan : undefined"
      :aria-colspan="enableAria ? overlay.colSpan : undefined"
      :class="[
        ...getBodyCellClasses(overlay.rowStart, overlay.colStart),
        'gtv-merge-overlay',
        { 'gtv-merge-sticky': overlay.isStickyTall },
      ]"
      :style="getMergeOverlayStyle(overlay)"
      @mousedown="emit('cellMouseDown', overlay.rowStart, overlay.colStart, $event)"
      @mouseenter="emit('cellMouseEnter', overlay.rowStart, overlay.colStart, $event)"
      @dblclick="emit('cellDoubleClick', overlay.rowStart, overlay.colStart, $event)"
    >
      <div
        :class="['gtv-merge-overlay-content', { 'gtv-merge-sticky-inner': overlay.isStickyTall }]"
        :style="getMergeInnerStyle(overlay)"
      >
        <TableCellContent
          v-if="displayRows[overlay.rowStart] && leafColumns[overlay.colStart]"
          :record="displayRows[overlay.rowStart]"
          :column="leafColumns[overlay.colStart]"
          :row-index="overlay.rowStart"
          :column-index="overlay.colStart"
          :row-number-start-index="rowNumberStartIndex"
          :row-selection="rowSelection"
          :is-row-selected="
            selectedKeySet.has(getRowKey(displayRows[overlay.rowStart], overlay.rowStart))
          "
          :is-tree-mode="isTreeMode"
          :tree-indent-size="treeIndentSize"
          :tree-meta="rowTreeMetaMap.get(getRowKey(displayRows[overlay.rowStart], overlay.rowStart))"
          :is-tree-row-collapsed="
            isRowCollapsed(getRowKey(displayRows[overlay.rowStart], overlay.rowStart))
          "
          :is-editing="editContext?.isCellEditing(overlay.rowStart, overlay.colStart)"
          :editing-cell="editContext?.editingCell"
          :edit-draft="editContext?.editDraft"
          :edit-version="editContext?.editVersion"
          :on-update-draft="editContext?.updateDraft"
          :on-commit-edit="editContext?.commitEdit"
          :on-cancel-edit="editContext?.cancelEdit"
          :on-toggle-row-selection="onToggleRowSelection"
          :on-toggle-row-expand="onToggleRowExpand"
        >
          <template v-for="(_, slotName) in $slots" :key="slotName" #[slotName]="slotProps">
            <slot :name="slotName" v-bind="slotProps" />
          </template>
        </TableCellContent>
      </div>
    </div>
  </div>
</template>
