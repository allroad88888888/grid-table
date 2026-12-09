export const DEFAULT_MAX_PASTE_CELLS = 50_000
export const GRID_TABLE_TSV_MIME = 'application/x-grid-table-tsv'
export const TSV_MIME = 'text/tab-separated-values'

/**
 * 将单个单元格文本转义为 Excel 兼容的 TSV 字段
 */
export function escapeTsvCell(value: string): string {
  if (/[\t\r\n"]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

/**
 * 将二维数组格式化为标准 TSV 字符串（兼容 Excel 引号转义，并对单列末尾空单元格/单格空值使用 "" 消除往返歧义）
 */
export function formatToTsv(data: readonly (readonly string[])[]): string {
  if (data.length === 0) return ''
  const lastRowIdx = data.length - 1
  return data
    .map((row, rowIdx) => {
      if (row.length === 1 && row[0] === '' && (rowIdx === lastRowIdx || data.length === 1)) {
        return '""'
      }
      return row.map(escapeTsvCell).join('\t')
    })
    .join('\n')
}
