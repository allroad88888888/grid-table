import { DEFAULT_MAX_PASTE_CELLS } from './tsvCodec'

export interface DelimitedParseResult {
  data: string[][] | null
  limited: boolean
  cellCount: number
}

/**
 * 在解析分隔符文本期间实时执行 maxCells 预算检查，超限时立即终止分配，避免超大粘贴卡死主线程
 */
export function parseDelimitedMatrixResult(
  content: string,
  delimiter: string,
  maxCells: number = DEFAULT_MAX_PASTE_CELLS,
  trimCells = false,
): DelimitedParseResult {
  const normalized = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
  const trimmedEnd = normalized.endsWith('\n') ? normalized.slice(0, -1) : normalized
  if (trimmedEnd.length === 0) {
    return { data: null, limited: false, cellCount: 0 }
  }

  const rows: string[][] = []
  let currentRow: string[] = []
  let currentCell = ''
  let inQuotes = false
  let wasQuoted = false
  let justClosedQuote = false
  let cellCount = 0

  const pushCell = (): boolean => {
    cellCount += 1
    if (cellCount > maxCells) return false
    // 仅裁剪未加引号字段旁的空白，完整保留引号包裹字段内的首尾空白（如 "  A  "）
    currentRow.push(trimCells && !wasQuoted ? currentCell.trim() : currentCell)
    currentCell = ''
    wasQuoted = false
    justClosedQuote = false
    return true
  }

  for (let i = 0; i < trimmedEnd.length; i += 1) {
    const ch = trimmedEnd[i]

    if (inQuotes) {
      if (ch === '"') {
        if (trimmedEnd[i + 1] === '"') {
          currentCell += '"'
          i += 1
        } else {
          inQuotes = false
          justClosedQuote = true
        }
      } else {
        currentCell += ch
      }
      continue
    }

    if (
      !wasQuoted &&
      ch === '"' &&
      (currentCell.length === 0 || (delimiter === ',' && currentCell.trim().length === 0))
    ) {
      currentCell = ''
      inQuotes = true
      wasQuoted = true
      justClosedQuote = false
      continue
    }

    if (ch === delimiter) {
      if (!pushCell()) return { data: null, limited: true, cellCount }
      continue
    }

    if (ch === '\n') {
      if (!pushCell()) return { data: null, limited: true, cellCount }
      rows.push(currentRow)
      currentRow = []
      continue
    }

    if (justClosedQuote) {
      if (delimiter === ',' && (ch === ' ' || ch === '\t')) {
        continue
      }
      justClosedQuote = false
    }

    currentCell += ch
  }

  if (!pushCell()) return { data: null, limited: true, cellCount }
  rows.push(currentRow)
  return { data: rows, limited: false, cellCount }
}

/**
 * 按指定分隔符解析 RFC 4180 / Excel 兼容的二维矩阵（支持引号包裹的多行单元格与 "" 转义）
 */
export function parseDelimitedMatrix(content: string, delimiter: string): string[][] {
  return parseDelimitedMatrixResult(content, delimiter, Infinity).data ?? []
}

/**
 * 严格解析无制表符但采用 RFC 4180 引号包裹的单列 TSV（防止把带引号的自然语言误拆，并支持 maxCells 预算拦截）
 */
export function tryParseSingleColumnQuotedTsvResult(
  text: string,
  maxCells: number = DEFAULT_MAX_PASTE_CELLS,
): DelimitedParseResult | null {
  const rows: string[][] = []
  let i = 0
  let sawQuoted = false
  let cellCount = 0

  while (i < text.length) {
    if (text[i] === '"') {
      sawQuoted = true
      i += 1
      let cell = ''
      let closed = false
      while (i < text.length) {
        if (text[i] === '"') {
          if (text[i + 1] === '"') {
            cell += '"'
            i += 2
          } else {
            i += 1
            closed = true
            break
          }
        } else {
          cell += text[i]
          i += 1
        }
      }
      if (!closed) return null
      if (i < text.length && text[i] !== '\n') return null
      cellCount += 1
      if (cellCount > maxCells) return { data: null, limited: true, cellCount }
      rows.push([cell])
      if (text[i] === '\n') i += 1
    } else {
      const nl = text.indexOf('\n', i)
      cellCount += 1
      if (cellCount > maxCells) return { data: null, limited: true, cellCount }
      if (nl === -1) {
        rows.push([text.slice(i)])
        break
      }
      rows.push([text.slice(i, nl)])
      i = nl + 1
    }
  }

  return sawQuoted && rows.length > 0 ? { data: rows, limited: false, cellCount } : null
}

export function tryParseSingleColumnQuotedTsv(text: string): string[][] | null {
  return tryParseSingleColumnQuotedTsvResult(text, Infinity)?.data ?? null
}
