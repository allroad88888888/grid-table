import type { Store } from '@einfach/core'
import { useAtomValue, useSetAtom } from '@einfach/vue'
import { computed, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { editDraftAtom, editingCellAtom } from '../../state/store'
import type { ResolvedViewLeafColumn, RowKeyValue } from '../../types'
import { formatCellText, readCellValue } from '../../utils/columns'
import { resolveEditConfig } from './cellValueUtils'
import { buildValidatedEditChange } from './editCommitHelpers'
import { getRecordToken } from './recordIdentity'
import type {
  CellChangeItem,
  EditMoveDirection,
  EditingCell,
  ViewEditConfig,
} from './types'

export { resolveEditConfig }

export interface UseCellEditOptions<RecordType> {
  enableEdit: MaybeRefOrGetter<boolean | ViewEditConfig<RecordType> | undefined>
  displayRows: MaybeRefOrGetter<readonly RecordType[]>
  leafColumns: MaybeRefOrGetter<readonly ResolvedViewLeafColumn<RecordType>[]>
  getRecordKey: (record: RecordType, index: number) => RowKeyValue
  hasExplicitRowKey?: (record: RecordType) => boolean
  validatePrimaryKey?: (change: CellChangeItem<RecordType>) => boolean | string
  resolveEditTarget?: (rowIndex: number, columnIndex: number) => { rowIndex: number; columnIndex: number }
  onCommitChange: (change: CellChangeItem<RecordType>) => void
  onMoveAfterCommit?: (
    rowIndex: number,
    columnIndex: number,
    direction: EditMoveDirection,
  ) => void
  onRestoreFocus?: () => void
  onEditStart?: (cell: EditingCell) => void
  onEditCancel?: (cell: EditingCell) => void
}

/**
 * 单元格行内编辑状态机（全部状态托管于 Einfach 原子，支持列级 editable 判定、valueFormatter/valueParser 与 validateEdit）
 */
export function useCellEdit<RecordType extends Record<string, any>>(
  store: Store,
  options: UseCellEditOptions<RecordType>,
) {
  const editingCell = useAtomValue(editingCellAtom, { store })
  const setEditingCell = useSetAtom(editingCellAtom, { store })
  const editDraft = useAtomValue(editDraftAtom, { store })
  const setEditDraft = useSetAtom(editDraftAtom, { store })

  const editConfig = computed(() => resolveEditConfig(toValue(options.enableEdit)))
  const isEditing = computed(() => editingCell.value !== null)

  const isCellEditable = (
    rowIndex: number,
    columnIndex: number,
    allowWhenEditDisabled = false,
  ): boolean => {
    const cfg = editConfig.value
    if (!cfg.enabled && !allowWhenEditDisabled) return false

    const rows = toValue(options.displayRows)
    const cols = toValue(options.leafColumns)
    const record = rows[rowIndex]
    const column = cols[columnIndex]
    if (!record || !column) return false
    if (column.internalType) return false

    if (column.editable === false) return false
    if (typeof column.editable === 'function') {
      return Boolean(column.editable({ record, rowIndex, column }))
    }
    if (column.editable === true) return true
    if (column.dataIndex === undefined) return false
    return cfg.defaultEditable
  }

  const isCellEditing = (rowIndex: number, columnIndex: number): boolean => {
    const curr = editingCell.value
    if (!curr) return false
    const rows = toValue(options.displayRows)
    const cols = toValue(options.leafColumns)
    const rec = rows[rowIndex]
    const col = cols[columnIndex]
    if (!rec || !col) return false
    return (
      curr.columnKey === col.key && curr.rowKey === options.getRecordKey(rec, rowIndex)
    )
  }

  const startEdit = (
    rowIndex: number,
    columnIndex: number,
    initialOverride?: unknown,
  ): boolean => {
    const resolvedTarget = options.resolveEditTarget
      ? options.resolveEditTarget(rowIndex, columnIndex)
      : { rowIndex, columnIndex }
    const targetRow = resolvedTarget.rowIndex
    const targetCol = resolvedTarget.columnIndex

    if (!isCellEditable(targetRow, targetCol)) return false

    const rows = toValue(options.displayRows)
    const cols = toValue(options.leafColumns)
    const record = rows[targetRow]
    const column = cols[targetCol]
    if (!record || !column) return false

    const rowKey = options.getRecordKey(record, targetRow)
    const curr = editingCell.value
    if (curr && curr.rowKey === rowKey && curr.columnKey === column.key) {
      return true
    }
    if (curr && !commitEdit(undefined, 'none')) {
      return false
    }

    const originalValue = readCellValue(record, column.dataIndex ?? column.key)
    const formattedInitial =
      initialOverride !== undefined
        ? initialOverride
        : column.valueFormatter
          ? column.valueFormatter({ value: originalValue, record, rowIndex: targetRow, column })
          : formatCellText(originalValue)

    const nextCell: EditingCell = {
      rowKey,
      recordToken: getRecordToken(record),
      usesIndexFallback: options.hasExplicitRowKey ? !options.hasExplicitRowKey(record) : false,
      rowIndex: targetRow,
      columnKey: column.key,
      columnIndex: targetCol,
      initialValue: formattedInitial,
      originalValue,
      selectAll: initialOverride === undefined,
      hasInitialOverride: initialOverride !== undefined,
    }

    setEditDraft(formattedInitial)
    setEditingCell(nextCell)
    options.onEditStart?.(nextCell)
    return true
  }

  const updateDraft = (value: unknown) => {
    setEditDraft(value)
    const curr = editingCell.value
    if (curr?.error) {
      setEditingCell({ ...curr, error: undefined })
    }
  }

  const cancelEdit = (restoreFocus = true) => {
    const curr = editingCell.value
    if (!curr) return
    setEditingCell(null)
    setEditDraft(undefined)
    options.onEditCancel?.(curr)
    if (restoreFocus) {
      options.onRestoreFocus?.()
    }
  }

  const commitEdit = (
    overrideValue?: unknown,
    moveDirection: EditMoveDirection = 'none',
  ): boolean => {
    const curr = editingCell.value
    if (!curr) return false

    const rows = toValue(options.displayRows)
    const cols = toValue(options.leafColumns)
    const liveRowIdx = rows.findIndex((r, idx) => options.getRecordKey(r, idx) === curr.rowKey)
    const liveColIdx = cols.findIndex((c) => c.key === curr.columnKey)
    if (liveRowIdx < 0 || liveColIdx < 0) {
      cancelEdit(false)
      return false
    }

    const record = rows[liveRowIdx]
    const column = cols[liveColIdx]
    // 无显式主键时复验对象血统，防止编辑期间删行位移导致草稿错写到后续行
    if (curr.usesIndexFallback && curr.recordToken && getRecordToken(record) !== curr.recordToken) {
      cancelEdit(false)
      return false
    }
    // 提交前重新校验目标格是否仍然可编辑（防止编辑期间行被锁定或列变为只读）
    if (!isCellEditable(liveRowIdx, liveColIdx)) {
      cancelEdit(false)
      return false
    }
    const rawDraft = overrideValue !== undefined ? overrideValue : editDraft.value
    const liveValue = readCellValue(record, column.dataIndex ?? column.key)

    // 若用户未修改初始显示草稿，直接退出编辑并保留当前实时值与类型（不覆写外部更新，也不误将数值转为字符串）
    if (!curr.hasInitialOverride && Object.is(rawDraft, curr.initialValue)) {
      setEditingCell(null)
      setEditDraft(undefined)
      if (moveDirection !== 'none') {
        options.onMoveAfterCommit?.(liveRowIdx, liveColIdx, moveDirection)
      } else {
        options.onRestoreFocus?.()
      }
      return true
    }

    // 以当前实际被替换的实时值作为 oldValue，防止编辑期间外部更新在事件和撤销栈中丢失
    const validated = buildValidatedEditChange({
      rawDraft,
      oldValue: liveValue,
      rowKey: curr.rowKey,
      liveRowIdx,
      liveColIdx,
      record,
      column,
      validatePrimaryKey: options.validatePrimaryKey,
      beforeCommit: editConfig.value.beforeCommit,
    })
    if (!validated.ok) {
      setEditingCell({ ...curr, error: validated.error })
      return false
    }

    setEditingCell(null)
    setEditDraft(undefined)

    if (!Object.is(liveValue, validated.change.newValue)) {
      options.onCommitChange(validated.change)
    }

    if (moveDirection !== 'none') {
      options.onMoveAfterCommit?.(liveRowIdx, liveColIdx, moveDirection)
    } else {
      options.onRestoreFocus?.()
    }
    return true
  }

  // 若外部关闭编辑能力，自动退出编辑态
  watch(
    () => editConfig.value.enabled,
    (enabled) => {
      if (!enabled && editingCell.value) {
        cancelEdit(false)
      }
    },
  )

  // 当正在编辑的行或列因清空、筛选、折叠或隐藏而消失时，立即结束编辑会话
  watch(
    [() => toValue(options.displayRows), () => toValue(options.leafColumns)],
    ([rows, cols]) => {
      const curr = editingCell.value
      if (!curr) return
      const hasCol = cols.some((col) => col.key === curr.columnKey)
      if (!hasCol) {
        cancelEdit(false)
        return
      }
      const matchedRowIdx = rows.findIndex((rec, idx) => options.getRecordKey(rec, idx) === curr.rowKey)
      if (matchedRowIdx < 0) {
        cancelEdit(false)
        return
      }
      if (
        curr.usesIndexFallback &&
        curr.recordToken &&
        getRecordToken(rows[matchedRowIdx]) !== curr.recordToken
      ) {
        cancelEdit(false)
      }
    },
  )

  return {
    editConfig,
    editingCell,
    editDraft,
    isEditing,
    isCellEditable,
    isCellEditing,
    startEdit,
    updateDraft,
    commitEdit,
    cancelEdit,
  }
}
