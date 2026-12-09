import type { ColumnFixed } from '../../types'

export interface HeaderContextMenuState {
  columnKey: string
  columnTitle: string
  fixed?: ColumnFixed
  x: number
  y: number
}
