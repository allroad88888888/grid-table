import type { Store } from '@einfach/core'
import type { ScrollLogicalPosition } from '@grid-table-vue/core'
import type { CSSProperties, Component, VNodeChild } from 'vue'
import type { TableLocale } from './locale'
import type { AreaRange, CellCoord } from './plugins/areaSelected/types'
import type { CopyTbodyCellInfoFn } from './plugins/copy/types'
import type {
  CellChangeItem,
  CellEditorSlotProps,
  ColumnEditableContext,
  ColumnValidateEditContext,
  ColumnValueFormatContext,
  ColumnValueParseContext,
  EditMoveDirection,
  EditingCell,
  ViewEditConfig,
} from './plugins/edit/types'
import type { FilterFn, FilterOption, FilterState, FilterValue } from './plugins/filter/types'
import type { FocusPosition, KeyboardHandler } from './plugins/keyboard/types'
import type { MergeCellsItem } from './plugins/mergeCells/types'
import type { TablePasteApplyResult, ViewPasteConfig } from './plugins/paste/types'
import type { SortCompareFn, SortDirection, SortState } from './plugins/sort/types'
import type { TreeTableConfig } from './plugins/tree/types'

export { DEFAULT_TABLE_LOCALE, type TableLocale } from './locale'

export type ColumnAlign = 'left' | 'center' | 'right'
export type ColumnFixed = 'left' | 'right'
export type RowKeyValue = string | number

export interface ViewCellRenderContext<RecordType = Record<string, any>> {
  value: any
  record: RecordType
  rowIndex: number
  columnIndex: number
  column: ResolvedViewLeafColumn<RecordType>
}

export interface ViewColumn<RecordType = Record<string, any>> {
  key?: string
  title: string
  dataIndex?: string | string[]
  width?: number
  minWidth?: number
  maxWidth?: number
  flexGrow?: number
  align?: ColumnAlign
  fixed?: ColumnFixed
  resizable?: boolean
  ellipsis?: boolean
  className?: string
  slotName?: string
  render?: (ctx: ViewCellRenderContext<RecordType>) => VNodeChild
  renderComponent?: Component
  sorter?: boolean | SortCompareFn<RecordType>
  filterType?: 'text' | 'number' | 'select'
  filterFn?: FilterFn<RecordType>
  filterOptions?: FilterOption[]
  defaultFilterValue?: FilterValue
  /**
   * 是否在该列显示树形展开图标与层级缩进
   */
  enabledExpand?: boolean
  /**
   * 是否允许该列参与区域选区
   * @default true
   */
  enableSelectArea?: boolean
  /**
   * 行内编辑开关（布尔或按行动态判定）
   */
  editable?: boolean | ((ctx: ColumnEditableContext<RecordType>) => boolean)
  /**
   * 自定义行内编辑器插槽名称（优先级高于通用 #editor 插槽）
   */
  editorSlotName?: string
  /**
   * 自定义行内编辑器组件
   */
  editorComponent?: Component
  /**
   * 进入编辑态前的展示值格式化器
   */
  valueFormatter?: (ctx: ColumnValueFormatContext<RecordType>) => string
  /**
   * 编辑提交/粘贴时的值解析器（如数字/日期转换）
   */
  valueParser?: (ctx: ColumnValueParseContext<RecordType>) => any
  /**
   * 提交前单元格校验（返回 false 或错误文本则阻止提交）
   */
  validateEdit?: (ctx: ColumnValidateEditContext<RecordType>) => boolean | string
  children?: ViewColumn<RecordType>[]
  /**
   * 内部系统列标记
   */
  internalType?: 'row-selection' | 'row-number'
}

export interface ResolvedViewLeafColumn<RecordType = Record<string, any>>
  extends ViewColumn<RecordType> {
  key: string
  baseWidth: number
  effectiveMinWidth: number
  effectiveMaxWidth: number
  effectiveFlexGrow: number
}

export interface ViewHeaderGridCell<RecordType = Record<string, any>> {
  key: string
  column: ViewColumn<RecordType>
  leafColumn?: ResolvedViewLeafColumn<RecordType>
  rowIndex: number
  colStart: number
  colSpan: number
  rowSpan: number
  isLeaf: boolean
  fixed?: ColumnFixed
}

export interface ViewRowSelectionConfig<RecordType = Record<string, any>> {
  type?: 'checkbox' | 'radio'
  width?: number
  fixed?: boolean
  selectedRowKeys?: RowKeyValue[]
  defaultSelectedRowKeys?: RowKeyValue[]
  getCheckboxProps?: (record: RecordType) => { disabled?: boolean }
  onChange?: (selectedRowKeys: RowKeyValue[], selectedRows: RecordType[]) => void
}

export interface ViewRowNumberConfig {
  title?: string
  width?: number
  fixed?: ColumnFixed
  /**
   * 起始序号
   * @default 1
   */
  startIndex?: number
}

export interface ViewSortConfig {
  state?: SortState
  defaultState?: SortState
  onChange?: (sortState: SortState, prevState: SortState) => void
  remote?: boolean
  enableMultiSort?: boolean
  cycle?: (SortDirection | null)[]
}

export interface ViewFilterConfig {
  state?: FilterState
  defaultState?: FilterState
  onChange?: (filterState: FilterState) => void
  remote?: boolean
}

export interface TableViewProps<RecordType = Record<string, any>> {
  columns: ViewColumn<RecordType>[]
  dataSource: RecordType[]
  rowKey?: string | ((record: RecordType, index: number) => RowKeyValue)
  store?: Store
  rowHeight?: number | ((record: RecordType, index: number) => number)
  headerRowHeight?: number
  cellDefaultWidth?: number
  minColumnWidth?: number
  maxColumnWidth?: number
  loading?: boolean
  zebra?: boolean
  showHorizontalBorder?: boolean
  showVerticalBorder?: boolean
  hoverHighlight?: boolean
  enableColumnResize?: boolean
  enableRowNumber?: boolean | ViewRowNumberConfig
  rowSelection?: ViewRowSelectionConfig<RecordType>
  selectedRowKeys?: RowKeyValue[]
  /**
   * 排序插件配置
   */
  sort?: ViewSortConfig
  /**
   * 过滤插件配置
   */
  filter?: ViewFilterConfig
  /**
   * 区域选区与点击表头选中整列
   */
  enableSelectArea?: boolean
  /**
   * 复制插件配置（Ctrl/Cmd+C 输出 TSV）
   */
  enableCopy?: boolean
  copyTbodyCellInfo?: CopyTbodyCellInfoFn<RecordType>
  /**
   * 行内编辑与 Undo/Redo 历史栈配置
   */
  enableEdit?: boolean | ViewEditConfig<RecordType>
  /**
   * 剪贴板区域粘贴配置（基于 @grid-table-vue/paste）
   */
  enablePaste?: boolean | ViewPasteConfig<RecordType>
  /**
   * tbody 合并单元格配置列表（支持 Overlay + 超高 Sticky）
   */
  mergeCells?: MergeCellsItem[]
  stickyMergeCell?: boolean
  /**
   * 键盘导航与 ARIA
   */
  enableKeyboard?: boolean
  enableAria?: boolean
  ariaLabel?: string
  keyboardHandler?: KeyboardHandler
  /**
   * 表头右键菜单（动态固定列 / 隐藏列 / 自适应列宽）
   */
  enableHeadContextMenu?: boolean
  locale?: Partial<TableLocale>
  /**
   * 树形表格配置
   */
  treeConfig?: TreeTableConfig<RecordType>
  /**
   * 虚拟滚动参数
   */
  overRowCount?: number
  overColumnCount?: number
  rowStayIndexList?: readonly number[]
  speedThreshold?: number
  idleDelay?: number
  enableSpeedDelay?: boolean
  className?: string
  style?: CSSProperties
}

export interface TableViewExpose<RecordType = Record<string, any>> {
  scrollToRow: (
    rowKeyOrIndex: RowKeyValue,
    options?: { behavior?: ScrollBehavior; logicalPosition?: ScrollLogicalPosition },
  ) => void
  scrollToColumn: (
    columnKey: string,
    options?: { behavior?: ScrollBehavior; logicalPosition?: ScrollLogicalPosition },
  ) => void
  autoColumnsSize: (options?: { minWidth?: number; maxWidth?: number; padding?: number }) => void
  resetColumnWidths: () => void
  clearSort: () => void
  clearFilter: () => void
  clearSelectionArea: () => void
  getSelectedArea: () => AreaRange | null
  copySelectedArea: () => Promise<string>
  expandAllRows: () => void
  collapseAllRows: () => void
  showAllHiddenColumns: () => void
  setColumnFixed: (columnKey: string, fixed: ColumnFixed | undefined) => void
  setColumnHidden: (columnKey: string, hidden: boolean) => void
  getFocusPosition: () => FocusPosition | null
  startEdit: (rowIndex: number, columnIndex: number, initialValue?: unknown) => boolean
  commitEdit: (overrideValue?: unknown, moveDirection?: EditMoveDirection) => boolean
  cancelEdit: () => void
  getEditingCell: () => EditingCell | null
  undo: () => CellChangeItem<RecordType>[] | null
  redo: () => CellChangeItem<RecordType>[] | null
  canUndo: () => boolean
  canRedo: () => boolean
  clearHistory: () => void
  pasteText: (
    text: string,
    anchor?: CellCoord,
  ) => Promise<TablePasteApplyResult<RecordType> | null>
  store: Store
}

export interface TableHeaderCellSlotProps<RecordType = Record<string, any>> {
  column: ViewColumn<RecordType>
  isLeaf: boolean
}

export interface TableViewSlots<RecordType = Record<string, any>> {
  headerCell?: (props: TableHeaderCellSlotProps<RecordType>) => any
  bodyCell?: (props: ViewCellRenderContext<RecordType>) => any
  editor?: (props: CellEditorSlotProps<RecordType>) => any
  empty?: () => any
  loading?: () => any
  [slotName: string]: ((props: any) => any) | undefined
}
