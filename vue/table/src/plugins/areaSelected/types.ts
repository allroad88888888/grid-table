export interface CellCoord {
  rowIndex: number
  columnIndex: number
}

export interface AreaRange {
  rowStartIndex: number
  rowEndIndex: number
  columnStartIndex: number
  columnEndIndex: number
  includeHeader?: boolean
}

export interface AreaBorderFlags {
  inArea: boolean
  top: boolean
  bottom: boolean
  left: boolean
  right: boolean
}
