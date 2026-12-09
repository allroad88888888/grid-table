import type { ResolvedViewLeafColumn, RowKeyValue } from '../../types'
import type { CellChangeItem, EditMoveDirection } from './types'

/**
 * 计算编辑提交后按 Enter / Tab / Shift+Tab 移动到的下一目标单元格坐标
 */
export function computeNextEditCoord(
  rowIndex: number,
  columnIndex: number,
  direction: EditMoveDirection,
  rowCount: number,
  colCount: number,
): { rowIndex: number; columnIndex: number } {
  let nextRow = rowIndex
  let nextCol = columnIndex
  if (direction === 'down') {
    nextRow = Math.min(rowCount - 1, rowIndex + 1)
  } else if (direction === 'right') {
    if (columnIndex + 1 < colCount) nextCol = columnIndex + 1
    else if (rowIndex + 1 < rowCount) [nextRow, nextCol] = [rowIndex + 1, 0]
  } else if (direction === 'left') {
    if (columnIndex > 0) nextCol = columnIndex - 1
    else if (rowIndex > 0) [nextRow, nextCol] = [rowIndex - 1, colCount - 1]
  }
  return { rowIndex: nextRow, columnIndex: nextCol }
}

/**
 * 解析草稿并依次执行列级 validateEdit、主键唯一性校验与全局 beforeCommit 校验
 */
export function buildValidatedEditChange<RecordType extends Record<string, any>>(params: {
  rawDraft: unknown
  oldValue: unknown
  rowKey: RowKeyValue
  liveRowIdx: number
  liveColIdx: number
  record: RecordType
  column: ResolvedViewLeafColumn<RecordType>
  validatePrimaryKey?: (change: CellChangeItem<RecordType>) => boolean | string
  beforeCommit?: (change: CellChangeItem<RecordType>) => boolean
}): { ok: true; change: CellChangeItem<RecordType> } | { ok: false; error: string } {
  const {
    rawDraft,
    oldValue,
    rowKey,
    liveRowIdx,
    liveColIdx,
    record,
    column,
    validatePrimaryKey,
    beforeCommit,
  } = params

  let parsedValue: unknown = rawDraft
  if (column.valueParser && typeof rawDraft === 'string') {
    parsedValue = column.valueParser({
      rawValue: rawDraft,
      oldValue,
      record,
      rowIndex: liveRowIdx,
      column,
    })
  }

  if (column.validateEdit) {
    const validation = column.validateEdit({
      value: parsedValue,
      oldValue,
      record,
      rowIndex: liveRowIdx,
      column,
    })
    if (validation === false || typeof validation === 'string') {
      return { ok: false, error: typeof validation === 'string' ? validation : '输入值无效' }
    }
  }

  const change: CellChangeItem<RecordType> = {
    rowKey,
    rowIndex: liveRowIdx,
    columnKey: column.key,
    columnIndex: liveColIdx,
    dataIndex: column.dataIndex ?? column.key,
    oldValue,
    newValue: parsedValue,
    record,
    column,
  }

  const pkCheck = validatePrimaryKey?.(change)
  if (pkCheck === false || typeof pkCheck === 'string') {
    return { ok: false, error: typeof pkCheck === 'string' ? pkCheck : '主键已存在' }
  }

  if (beforeCommit && beforeCommit(change) === false) {
    return { ok: false, error: '修改被阻止' }
  }

  return { ok: true, change }
}
