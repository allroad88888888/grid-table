import type { ResolvedViewLeafColumn, RowKeyValue } from '../../types'

export type CellEditSource = 'edit' | 'paste' | 'undo' | 'redo'

export type EditMoveDirection = 'down' | 'right' | 'left' | 'none'

export type EditTriggerMode = 'dblclick' | 'click' | 'manual'

export interface EditingCell {
  rowKey: RowKeyValue
  recordToken?: symbol
  usesIndexFallback?: boolean
  rowIndex: number
  columnKey: string
  columnIndex: number
  initialValue: unknown
  originalValue: unknown
  selectAll: boolean
  hasInitialOverride?: boolean
  error?: string
}

export interface CellChangeItem<RecordType = Record<string, any>> {
  rowKey: RowKeyValue
  rowIndex: number
  columnKey: string
  columnIndex: number
  dataIndex?: string | string[]
  oldValue: any
  newValue: any
  record: RecordType
  column: ResolvedViewLeafColumn<RecordType>
}

export interface BatchCellChangePayload<RecordType = Record<string, any>> {
  changes: CellChangeItem<RecordType>[]
  source: CellEditSource
}

export interface HistoryChangeSnapshot {
  rowKey: RowKeyValue
  afterRowKey?: RowKeyValue
  recordToken?: symbol
  usesIndexFallback?: boolean
  afterUsesIndexFallback?: boolean
  rowIndex: number
  columnKey: string
  columnIndex: number
  dataIndex?: string | string[]
  oldValue: any
  newValue: any
}

export interface EditHistoryEntry {
  id: number
  source: 'edit' | 'paste'
  changes: HistoryChangeSnapshot[]
  timestamp: number
}

export interface CellEditorSlotProps<RecordType = Record<string, any>> {
  value: any
  modelValue: any
  draft: any
  originalValue: any
  record: RecordType
  column: ResolvedViewLeafColumn<RecordType>
  rowIndex: number
  columnIndex: number
  error?: string
  selectAll: boolean
  updateDraft: (value: any) => void
  commit: (overrideValue?: any, moveDirection?: EditMoveDirection) => boolean
  cancel: () => void
}

export interface ColumnEditableContext<RecordType = Record<string, any>> {
  record: RecordType
  rowIndex: number
  column: ResolvedViewLeafColumn<RecordType>
}

export interface ColumnValueFormatContext<RecordType = Record<string, any>> {
  value: any
  record: RecordType
  rowIndex: number
  column: ResolvedViewLeafColumn<RecordType>
}

export interface ColumnValueParseContext<RecordType = Record<string, any>> {
  rawValue: string
  oldValue: any
  record: RecordType
  rowIndex: number
  column: ResolvedViewLeafColumn<RecordType>
}

export interface ColumnValidateEditContext<RecordType = Record<string, any>> {
  value: any
  oldValue: any
  record: RecordType
  rowIndex: number
  column: ResolvedViewLeafColumn<RecordType>
}

export interface ViewEditConfig<RecordType = Record<string, any>> {
  /**
   * 鼠标触发进入行内编辑的方式（键盘 F2 / Enter 始终可用）
   * @default 'dblclick'
   */
  trigger?: EditTriggerMode
  /**
   * 当列未显式设置 editable 时的默认可编辑态
   * @default true
   */
  defaultEditable?: boolean
  /**
   * 是否启用 Undo / Redo 历史栈
   * @default true
   */
  enableHistory?: boolean
  /**
   * 最大历史栈深度
   * @default 100
   */
  maxHistorySize?: number
  /**
   * 是否直接原地修改 record 对象（适用于 10 万行 shallowRef 场景）；
   * 默认 false，遵循不可变更新并通过 update:dataSource / cellChange / batchCellChange 通知外部。
   * @default false
   */
  mutateRecord?: boolean
  /**
   * 提交前全局钩子，返回 false 可阻止本次提交
   */
  beforeCommit?: (change: CellChangeItem<RecordType>) => boolean
}

export interface TableBodyEditContext {
  editingCell: EditingCell | null
  editDraft: unknown
  editVersion: number
  isCellEditing: (rowIndex: number, columnIndex: number) => boolean
  updateDraft: (value: unknown) => void
  commitEdit: (overrideValue?: unknown, moveDirection?: EditMoveDirection) => boolean
  cancelEdit: () => void
}
