import { escapeTsvCell, formatToTsv } from '@grid-table-vue/paste'
import type { ResolvedViewLeafColumn } from '../../types'
import { formatCellText, readCellValue } from '../../utils/columns'
import {
  AREA_CELL_IDS_MATERIALIZE_LIMIT,
  getAreaCellCount,
  isAreaOverLimit,
} from '../areaSelected/areaUtils'
import type { AreaRange } from '../areaSelected/types'
import type { CopyResult, CopyTbodyCellInfoFn } from './types'

/**
 * 将单个单元格字符串转义为 Excel 兼容的 TSV 字段
 */
export const escapeTsvField = escapeTsvCell

/**
 * 按选区将表格单元格序列化为 TSV 文本，超过保护阈值时直接拒绝避免内存溢出
 */
export function serializeAreaToTsv<RecordType>(params: {
  area: AreaRange | null | undefined
  rows: readonly RecordType[]
  columns: readonly ResolvedViewLeafColumn<RecordType>[]
  copyTbodyCellInfo?: CopyTbodyCellInfoFn<RecordType>
  limit?: number
}): CopyResult {
  const {
    area,
    rows,
    columns,
    copyTbodyCellInfo,
    limit = AREA_CELL_IDS_MATERIALIZE_LIMIT,
  } = params

  if (!area || rows.length === 0 || columns.length === 0) {
    return { text: '', cellCount: 0, limited: false, area: null }
  }

  const totalCells = getAreaCellCount(area)
  if (isAreaOverLimit(area, limit)) {
    return { text: '', cellCount: totalCells, limited: true, area }
  }

  const rStart = Math.max(0, area.rowStartIndex)
  const rEnd = Math.min(rows.length - 1, area.rowEndIndex)
  const cStart = Math.max(0, area.columnStartIndex)
  const cEnd = Math.min(columns.length - 1, area.columnEndIndex)

  if (rStart > rEnd || cStart > cEnd) {
    return { text: '', cellCount: 0, limited: false, area }
  }

  // 仅导出允许参与区域选区的列（跳过 enableSelectArea === false 的列，避免拖选跨过禁选列时泄露数据）
  const selectableColIndices: number[] = []
  for (let c = cStart; c <= cEnd; c += 1) {
    const col = columns[c]
    if (col && col.enableSelectArea !== false) {
      selectableColIndices.push(c)
    }
  }

  if (selectableColIndices.length === 0) {
    return { text: '', cellCount: 0, limited: false, area }
  }

  const matrix: string[][] = []

  if (area.includeHeader) {
    const headerCells: string[] = []
    for (let i = 0; i < selectableColIndices.length; i += 1) {
      headerCells.push(columns[selectableColIndices[i]]?.title ?? '')
    }
    matrix.push(headerCells)
  }

  for (let r = rStart; r <= rEnd; r += 1) {
    const record = rows[r]
    const lineCells: string[] = []
    for (let i = 0; i < selectableColIndices.length; i += 1) {
      const c = selectableColIndices[i]
      const col = columns[c]
      if (!col) {
        lineCells.push('')
        continue
      }
      if (col.internalType === 'row-number') {
        lineCells.push(String(r + 1))
        continue
      }
      if (col.internalType === 'row-selection') {
        lineCells.push('')
        continue
      }
      const value = readCellValue(record, col.dataIndex ?? col.key)
      const text = copyTbodyCellInfo
        ? copyTbodyCellInfo({ record, column: col, rowIndex: r, columnIndex: c, value })
        : formatCellText(value)
      lineCells.push(text)
    }
    matrix.push(lineCells)
  }

  return {
    text: formatToTsv(matrix),
    cellCount: (rEnd - rStart + 1) * selectableColIndices.length,
    limited: false,
    area,
  }
}
