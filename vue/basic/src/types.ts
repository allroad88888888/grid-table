import type { ScrollLogicalPosition } from '@grid-table-vue/core'
import type { CSSProperties, VNodeChild } from 'vue'

export type ColumnAlign = 'left' | 'center' | 'right'
export type ColumnFixed = 'left' | 'right'
export type SortDirection = 'asc' | 'desc' | null
export type RowKeyValue = string | number

export interface SortState {
  columnKey: string
  direction: SortDirection
}

export interface CellRenderContext<RecordType = Record<string, any>> {
  value: any
  record: RecordType
  rowIndex: number
  columnIndex: number
  column: ResolvedLeafColumn<RecordType>
}

export interface GridColumn<RecordType = Record<string, any>> {
  key?: string
  title: string
  dataIndex?: string | string[]
  width?: number
  minWidth?: number
  maxWidth?: number
  /**
   * 容器有剩余宽度时的等比放大权重（默认 1；设为 0 则锁定固定宽度不参与拉伸）
   */
  flexGrow?: number
  align?: ColumnAlign
  fixed?: ColumnFixed
  ellipsis?: boolean
  className?: string
  /**
   * 是否允许拖拽调整该列宽度（默认跟随表格 resizable）
   */
  resizable?: boolean
  /**
   * 排序配置：true 使用内置智能比较器（数字优先 + 字符串比较），或传入自定义比较函数
   */
  sorter?: boolean | ((a: RecordType, b: RecordType) => number)
  /**
   * 绑定具名作用域插槽名称（如 slotName: 'status' 对应 <template #status="{ record, value }">）
   */
  slotName?: string
  /**
   * 自定义渲染函数
   */
  render?: (ctx: CellRenderContext<RecordType>) => VNodeChild
  /**
   * 多级表头子列
   */
  children?: GridColumn<RecordType>[]
  /**
   * @internal 内置功能列标记
   */
  internalType?: 'row-number' | 'row-selection'
}

export interface ResolvedLeafColumn<RecordType = Record<string, any>> extends GridColumn<RecordType> {
  key: string
  baseWidth: number
  effectiveMinWidth: number
  effectiveMaxWidth: number
  effectiveFlexGrow: number
  internalType?: 'row-number' | 'row-selection'
}

export interface HeaderGridCell<RecordType = Record<string, any>> {
  key: string
  column: GridColumn<RecordType>
  leafColumn?: ResolvedLeafColumn<RecordType>
  rowIndex: number
  colStart: number
  colSpan: number
  rowSpan: number
  isLeaf: boolean
  fixed?: ColumnFixed
}

export interface RowNumberConfig {
  title?: string
  width?: number
  fixed?: ColumnFixed
}

export interface RowSelectionConfig<RecordType = Record<string, any>> {
  type?: 'checkbox' | 'radio'
  selectedRowKeys?: RowKeyValue[]
  defaultSelectedRowKeys?: RowKeyValue[]
  width?: number
  fixed?: boolean
  getCheckboxProps?: (record: RecordType) => { disabled?: boolean }
  onChange?: (selectedKeys: RowKeyValue[], selectedRows: RecordType[]) => void
}

export interface GridTableProps<RecordType = Record<string, any>> {
  columns: GridColumn<RecordType>[]
  dataSource: RecordType[]
  rowKey?: string | ((record: RecordType, index: number) => RowKeyValue)
  /** Vue v-model:selectedRowKeys 快捷绑定 */
  selectedRowKeys?: RowKeyValue[]
  /** Vue v-model:sortState 快捷绑定 */
  sortState?: SortState
  defaultSortState?: SortState
  /** 设为 true 时仅触发 sortChange 事件而不对本地 dataSource 排序 */
  remoteSort?: boolean
  rowNumber?: boolean | RowNumberConfig
  rowSelection?: RowSelectionConfig<RecordType>
  rowHeight?: number | ((record: RecordType, rowIndex: number) => number)
  headerRowHeight?: number
  defaultColumnWidth?: number
  minColumnWidth?: number
  resizable?: boolean
  bordered?: boolean
  striped?: boolean
  hoverHighlight?: boolean
  loading?: boolean
  overRowCount?: number
  overColumnCount?: number
  rowStayIndexList?: readonly number[]
  className?: string
  style?: CSSProperties
}

export interface GridTableExpose {
  scrollToRow: (
    rowKeyOrIndex: RowKeyValue,
    options?: { behavior?: ScrollBehavior; logicalPosition?: ScrollLogicalPosition },
  ) => void
  scrollToColumn: (
    columnKey: string,
    options?: { behavior?: ScrollBehavior; logicalPosition?: ScrollLogicalPosition },
  ) => void
  resetColumnWidths: () => void
  clearSort: () => void
}
