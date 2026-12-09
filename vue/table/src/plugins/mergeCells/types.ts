export interface MergeCellsItem {
  rowIndex: number
  columnIndex: number
  rowSpan?: number
  /**
   * 支持标准 colSpan 与 React 侧历史拼写 cloSpan
   */
  colSpan?: number
  cloSpan?: number
}

export interface NormalizedMergeCell {
  id: string
  rowStart: number
  rowEnd: number
  colStart: number
  colEnd: number
  rowSpan: number
  colSpan: number
}

export interface MergeOverlayDescriptor extends NormalizedMergeCell {
  top: number
  left: number
  width: number
  height: number
  isStickyTall: boolean
  stickyTop: number
  stickyHeight: number
  fixed: 'left' | 'right' | undefined
  stickyHorizontalOffset: number
}
