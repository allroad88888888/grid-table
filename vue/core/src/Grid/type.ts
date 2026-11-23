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

export interface GridBatchCellsSlotProps {
  rowIndexList: number[]
  columnIndexList: number[]
  getCellStyleByIndex: (rowIndex: number, columnIndex: number) => CSSProperties
}

export interface VGridTableExpose {
  gridEl: HTMLDivElement | null
  scrollTo: (options: ScrollToOptions) => void
  visibleRowIndices: number[]
  visibleColumnIndices: number[]
}
