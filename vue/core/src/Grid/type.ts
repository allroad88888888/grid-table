import type { CSSProperties } from 'vue'

export type ScrollLogicalPosition = 'start' | 'center' | 'end' | 'nearest'

export interface ScrollToOptions {
  rowIndex?: number
  columnIndex?: number
  logicalPosition?: ScrollLogicalPosition
  behavior?: ScrollBehavior
}

export interface GridCellSlotProps {
  rowIndex: number
  columnIndex: number
  style: CSSProperties
}

export interface GridTheadCellsSlotProps {
  rowIndexList: number[]
  columnIndexList: number[]
  columnSizeList: readonly number[]
  theadSizeList: readonly number[]
  getCellStyleByIndex: (rowIndex: number, columnIndex: number) => CSSProperties
  getSpanHeadStyle: (
    rowStart: number,
    rowSpan: number,
    colStart: number,
    colSpan: number,
  ) => CSSProperties
}

export interface GridBatchCellsSlotProps {
  rowIndexList: number[]
  columnIndexList: number[]
  rowSizeList: readonly number[]
  columnSizeList: readonly number[]
  theadHeight: number
  tbodyViewportHeight: number
  getCellStyleByIndex: (rowIndex: number, columnIndex: number) => CSSProperties
}

export interface VGridTableExpose {
  gridEl: HTMLDivElement | null
  scrollTo: (options: ScrollToOptions) => void
  visibleRowIndices: number[]
  visibleColumnIndices: number[]
  rowSizeList: readonly number[]
  columnSizeList: readonly number[]
  theadSizeList: readonly number[]
  theadHeight: number
  tbodyViewportHeight: number
}
