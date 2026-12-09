import { isLikelyCsv } from '../utils/detectFormat'
import {
  parseDelimitedMatrix,
  parseDelimitedMatrixResult,
  tryParseSingleColumnQuotedTsvResult,
} from './delimitedParser'
import {
  htmlTableToTsv,
  parseHtmlTable,
  parseHtmlTableResult,
  type MatrixParseResult,
} from './htmlTable'
import {
  isFirstLineTabular,
  parseSingleColumnLinesResult,
  parseSpaceAlignedTableResult,
} from './plainTextParser'
import {
  DEFAULT_MAX_PASTE_CELLS,
  escapeTsvCell,
  formatToTsv,
  GRID_TABLE_TSV_MIME,
  TSV_MIME,
} from './tsvCodec'

export {
  DEFAULT_MAX_PASTE_CELLS,
  escapeTsvCell,
  formatToTsv,
  GRID_TABLE_TSV_MIME,
  htmlTableToTsv,
  parseDelimitedMatrix,
  parseHtmlTable,
  parseHtmlTableResult,
  TSV_MIME,
  type MatrixParseResult,
}

export function parseTsvMatrix(tsv: string): string[][] {
  return parseDelimitedMatrix(tsv, '\t')
}

export function csvToTsv(csv: string, forceCommaDelimiter = false): string {
  const delimiter = !forceCommaDelimiter && csv.includes('\t') ? '\t' : ','
  const matrix = parseDelimitedMatrixResult(csv, delimiter, Infinity, delimiter === ',').data ?? []
  return formatToTsv(matrix)
}

/**
 * 智能转换粘贴内容为 TSV 格式（显式 MIME 优先于启发式猜测：专用 TSV -> 显式 CSV -> HTML -> 启发式文本表）
 */
export function convertToTsv(
  content: string,
  mimeType?: string,
  options?: { maxCells?: number },
): string | null {
  if (!content) return null
  const maxCells = options?.maxCells ?? DEFAULT_MAX_PASTE_CELLS
  if (mimeType === GRID_TABLE_TSV_MIME || mimeType === TSV_MIME) {
    const res = parseDelimitedMatrixResult(content, '\t', maxCells)
    return res.data && res.data.length > 0 ? formatToTsv(res.data) : null
  }
  if (mimeType === 'text/csv') {
    const res = parseDelimitedMatrixResult(content, ',', maxCells, true)
    return res.data && res.data.length > 0 ? formatToTsv(res.data) : null
  }
  if (mimeType === 'text/html') {
    return htmlTableToTsv(content, { maxCells })
  }
  if (content.toLowerCase().includes('<table')) {
    const htmlTsv = htmlTableToTsv(content, { maxCells })
    if (htmlTsv) return htmlTsv
  }
  if (isFirstLineTabular(content)) {
    const delimiter = content.includes('\t') ? '\t' : ','
    const res = parseDelimitedMatrixResult(content, delimiter, maxCells, delimiter === ',')
    return res.data && res.data.length > 0 ? formatToTsv(res.data) : null
  }
  const spaceTable = parseSpaceAlignedTableResult(content, maxCells)
  return spaceTable?.data ? formatToTsv(spaceTable.data) : null
}

/**
 * 将纯文本解析为二维表格矩阵（带流式 maxCells 预算控制；非显式 HTML 探测失败时保留原文/继续后续格式解析）
 */
export function parseTextToMatrixResult(
  content: string,
  options: { mimeType?: string; allowSingleCell?: boolean; maxCells?: number } = {},
): MatrixParseResult {
  if (!content) return { data: null, limited: false, cellCount: 0 }
  const { mimeType, allowSingleCell = true } = options
  const maxCells = options.maxCells ?? DEFAULT_MAX_PASTE_CELLS

  if (mimeType === GRID_TABLE_TSV_MIME || mimeType === TSV_MIME) {
    return parseDelimitedMatrixResult(content, '\t', maxCells)
  }
  if (mimeType === 'text/csv') {
    return parseDelimitedMatrixResult(content, ',', maxCells, true)
  }
  if (mimeType === 'text/html') {
    return parseHtmlTableResult(content, { maxCells })
  }
  if (content.toLowerCase().includes('<table')) {
    const htmlRes = parseHtmlTableResult(content, { maxCells })
    if (htmlRes.limited || (htmlRes.data && htmlRes.data.length > 0)) {
      return htmlRes
    }
  }
  if (content.includes('\t')) {
    return parseDelimitedMatrixResult(content, '\t', maxCells)
  }
  if (isLikelyCsv(content)) {
    return parseDelimitedMatrixResult(content, ',', maxCells, true)
  }
  const spaceTable = parseSpaceAlignedTableResult(content, maxCells)
  if (spaceTable) return spaceTable
  if (!allowSingleCell) {
    return { data: null, limited: false, cellCount: 0 }
  }

  if (content.startsWith('"') || content.includes('\n"') || content.includes('\r"')) {
    const normalized = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n')
    const trimmedEnd = normalized.endsWith('\n') ? normalized.slice(0, -1) : normalized
    if (trimmedEnd.length === 0) return { data: null, limited: false, cellCount: 0 }
    const quoted = tryParseSingleColumnQuotedTsvResult(trimmedEnd, maxCells)
    if (quoted) return quoted
  }

  return parseSingleColumnLinesResult(content, maxCells)
}

export function parseTextToMatrix(
  content: string,
  options: { mimeType?: string; allowSingleCell?: boolean; maxCells?: number } = {},
): string[][] | null {
  return parseTextToMatrixResult(content, options).data
}

/**
 * 从剪贴板数据提取二维矩阵（严格按显式 MIME 优先级：表格专用 TSV -> HTML -> 显式 CSV -> 纯文本）
 */
export function parseClipboardToMatrixResult(
  clipboardData: DataTransfer,
  options: { allowSingleCell?: boolean; maxCells?: number } = {},
): MatrixParseResult {
  const { allowSingleCell = true } = options
  const maxCells = options.maxCells ?? DEFAULT_MAX_PASTE_CELLS

  const explicitTsv =
    clipboardData.getData(GRID_TABLE_TSV_MIME) || clipboardData.getData(TSV_MIME)
  if (explicitTsv) {
    return parseDelimitedMatrixResult(explicitTsv, '\t', maxCells)
  }

  const htmlContent = clipboardData.getData('text/html')
  if (htmlContent) {
    const htmlRes = parseHtmlTableResult(htmlContent, { maxCells })
    if (htmlRes.limited || (htmlRes.data && htmlRes.data.length > 0)) {
      return htmlRes
    }
  }

  const csvContent = clipboardData.getData('text/csv')
  if (csvContent) {
    return parseDelimitedMatrixResult(csvContent, ',', maxCells, true)
  }

  const textContent = clipboardData.getData('text/plain')
  if (textContent) {
    return parseTextToMatrixResult(textContent, { allowSingleCell, maxCells })
  }

  return { data: null, limited: false, cellCount: 0 }
}

export function parseClipboardToMatrix(
  clipboardData: DataTransfer,
  options: { allowSingleCell?: boolean; maxCells?: number } = {},
): string[][] | null {
  return parseClipboardToMatrixResult(clipboardData, options).data
}

export function extractAndConvertToTsv(
  clipboardData: DataTransfer,
  options?: { maxCells?: number },
): string | null {
  const maxCells = options?.maxCells ?? DEFAULT_MAX_PASTE_CELLS
  const explicitTsv =
    clipboardData.getData(GRID_TABLE_TSV_MIME) || clipboardData.getData(TSV_MIME)
  if (explicitTsv) {
    const res = parseDelimitedMatrixResult(explicitTsv, '\t', maxCells)
    if (res.data && res.data.length > 0) return formatToTsv(res.data)
  }
  const htmlContent = clipboardData.getData('text/html')
  if (htmlContent) {
    const tsv = htmlTableToTsv(htmlContent, { maxCells })
    if (tsv) return tsv
  }
  const csvContent = clipboardData.getData('text/csv')
  if (csvContent) {
    const res = parseDelimitedMatrixResult(csvContent, ',', maxCells, true)
    if (res.data && res.data.length > 0) return formatToTsv(res.data)
  }
  const textContent = clipboardData.getData('text/plain')
  return textContent ? convertToTsv(textContent, undefined, { maxCells }) : null
}
