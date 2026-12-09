import type { CSSProperties, ComputedRef, Ref } from 'vue'
import type { HeaderGridCell, ResolvedLeafColumn, RowKeyValue, RowSelectionConfig } from '../types'
import type { StickyColumnsMeta } from '../utils/columns'

export interface UseBasicPresentationOptions<RecordType extends Record<string, any>> {
  leafColumns: ComputedRef<ResolvedLeafColumn<RecordType>[]>
  displayRows: ComputedRef<RecordType[]>
  stickyMeta: ComputedRef<StickyColumnsMeta>
  selectedKeySet: ComputedRef<Set<RowKeyValue>>
  hasLeftShadow: Ref<boolean>
  hasRightShadow: Ref<boolean>
  striped: () => boolean
  rowSelection: () => RowSelectionConfig<RecordType> | undefined
  getRecordKey: (record: RecordType, index: number) => RowKeyValue
}

/**
 * 基础表格表头与表体单元格的样式、类名和可见表头过滤计算
 */
export function useBasicPresentation<RecordType extends Record<string, any>>(
  options: UseBasicPresentationOptions<RecordType>,
) {
  const getBodyCellExtraStyle = (_rowIndex: number, colIndex: number): CSSProperties | undefined => {
    const leftOff = options.stickyMeta.value.leftOffsets.get(colIndex)
    if (leftOff !== undefined) return { left: `${leftOff}px` }
    const rightOff = options.stickyMeta.value.rightOffsets.get(colIndex)
    if (rightOff !== undefined) return { right: `${rightOff}px` }
    return undefined
  }

  const getBodyCellClass = (rowIndex: number, colIndex: number): string => {
    const col = options.leafColumns.value[colIndex]
    const rec = options.displayRows.value[rowIndex]
    const classes = ['gt-body-cell', `gt-cell-align-${col?.align ?? 'left'}`]
    if (col?.className) classes.push(col.className)
    if (options.striped() && rowIndex % 2 === 1) classes.push('gt-row-striped')
    if (rec && options.rowSelection() && options.selectedKeySet.value.has(options.getRecordKey(rec, rowIndex))) {
      classes.push('gt-row-selected')
    }
    if (col?.fixed) {
      classes.push('gt-sticky-cell')
      if (colIndex === options.stickyMeta.value.lastLeftFixedIndex && options.hasLeftShadow.value) {
        classes.push('gt-sticky-shadow-right')
      }
      if (colIndex === options.stickyMeta.value.firstRightFixedIndex && options.hasRightShadow.value) {
        classes.push('gt-sticky-shadow-left')
      }
    }
    return classes.join(' ')
  }

  const getHeaderSpanExtraStyle = (cell: HeaderGridCell<RecordType>): CSSProperties | undefined => {
    if (cell.fixed === 'left') {
      const leftOff = options.stickyMeta.value.leftOffsets.get(cell.colStart)
      if (leftOff !== undefined) return { left: `${leftOff}px` }
    }
    if (cell.fixed === 'right') {
      const rightEndIdx = cell.colStart + cell.colSpan - 1
      const rightOff = options.stickyMeta.value.rightOffsets.get(rightEndIdx)
      if (rightOff !== undefined) return { right: `${rightOff}px` }
    }
    return undefined
  }

  const getHeaderCellPositionedStyle = (
    cell: HeaderGridCell<RecordType>,
    getSpanHeadStyle: (
      rowStart: number,
      rowSpan: number,
      colStart: number,
      colSpan: number,
    ) => CSSProperties,
    columnSizeList: readonly number[],
    theadSizeList: readonly number[],
  ): CSSProperties => {
    if (cell.fixed) {
      return {
        ...getSpanHeadStyle(cell.rowIndex, cell.rowSpan, cell.colStart, cell.colSpan),
        ...getHeaderSpanExtraStyle(cell),
      }
    }
    const left = columnSizeList[cell.colStart] ?? 0
    const right = columnSizeList[cell.colStart + cell.colSpan] ?? left
    const top = theadSizeList[cell.rowIndex] ?? 0
    const bottom = theadSizeList[cell.rowIndex + cell.rowSpan] ?? top
    return {
      position: 'absolute',
      top: `${top}px`,
      left: `${left}px`,
      width: `${Math.max(0, right - left)}px`,
      height: `${Math.max(0, bottom - top)}px`,
      zIndex: 1,
    }
  }

  const getHeaderCellClasses = (cell: HeaderGridCell<RecordType>): string[] => {
    const classes = ['gt-head-cell', `gt-align-${cell.column.align ?? 'left'}`]
    if (!cell.isLeaf) classes.push('gt-head-cell-group')
    if (cell.leafColumn?.sorter) classes.push('gt-head-cell-sortable')
    if (cell.fixed) {
      classes.push('gt-sticky-cell')
      const endIdx = cell.colStart + cell.colSpan - 1
      if (endIdx === options.stickyMeta.value.lastLeftFixedIndex && options.hasLeftShadow.value) {
        classes.push('gt-sticky-shadow-right')
      }
      if (cell.colStart === options.stickyMeta.value.firstRightFixedIndex && options.hasRightShadow.value) {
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

  return {
    getBodyCellExtraStyle,
    getBodyCellClass,
    getHeaderCellPositionedStyle,
    getHeaderCellClasses,
    filterVisibleHeaderCells,
  }
}
