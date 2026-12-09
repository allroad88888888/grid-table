import type { MatrixParseResult } from './htmlTable'

function nextNormalizedLine(
  text: string,
  pos: number,
  endLimit: number,
): { line: string; nextPos: number } {
  let lineEnd = pos
  while (lineEnd < endLimit) {
    const code = text.charCodeAt(lineEnd)
    if (code === 10 || code === 13) break
    lineEnd += 1
  }
  let nextPos = lineEnd
  if (nextPos < endLimit && text.charCodeAt(nextPos) === 13) nextPos += 1
  if (nextPos < endLimit && text.charCodeAt(nextPos) === 10) nextPos += 1
  return { line: text.slice(pos, lineEnd), nextPos }
}

function trimWhitespaceBounds(text: string): { start: number; end: number } {
  let start = 0
  let end = text.length
  while (start < end && text.charCodeAt(start) <= 32) start += 1
  while (end > start && text.charCodeAt(end - 1) <= 32) end -= 1
  return { start, end }
}

/**
 * 仅扫描首行判断是否为常见分隔符表格，不对全文执行 split('\n')
 */
export function isFirstLineTabular(content: string): boolean {
  const { start, end } = trimWhitespaceBounds(content)
  if (start >= end) return false
  const { line } = nextNormalizedLine(content, start, end)
  return line.includes('\t') || line.includes(',')
}

/**
 * 带 maxCells 预算的逐行空格对齐表格解析（不在校验前对整段文本执行 split('\n')）
 */
export function parseSpaceAlignedTableResult(
  content: string,
  maxCells: number,
): MatrixParseResult | null {
  const { start, end } = trimWhitespaceBounds(content)
  if (start >= end) return null

  const first = nextNormalizedLine(content, start, end)
  if (first.nextPos >= end) return null
  const firstCols = first.line.split(/\s{2,}/).map((cell) => cell.trim())
  const colCount = firstCols.length
  if (colCount <= 1) return null
  if (colCount > maxCells) {
    return { data: null, limited: true, cellCount: colCount }
  }

  const data: string[][] = [firstCols]
  let cellCount = colCount
  let pos = first.nextPos
  while (pos < end) {
    const seg = nextNormalizedLine(content, pos, end)
    cellCount += colCount
    if (cellCount > maxCells) {
      return { data: null, limited: true, cellCount }
    }
    const cols = seg.line.split(/\s{2,}/).map((cell) => cell.trim())
    if (cols.length !== colCount) return null
    data.push(cols)
    pos = seg.nextPos
  }

  return data.length > 1 ? { data, limited: false, cellCount } : null
}

/**
 * 带 maxCells 预算的逐行单列纯文本解析（超限时立即终止扫描，不物化全量行数组）
 */
export function parseSingleColumnLinesResult(content: string, maxCells: number): MatrixParseResult {
  let end = content.length
  if (end > 0 && content.charCodeAt(end - 1) === 10) end -= 1
  if (end > 0 && content.charCodeAt(end - 1) === 13) end -= 1
  if (end === 0) return { data: null, limited: false, cellCount: 0 }

  const rows: string[][] = []
  let cellCount = 0
  let pos = 0
  while (pos < end) {
    cellCount += 1
    if (cellCount > maxCells) {
      return { data: null, limited: true, cellCount }
    }
    const seg = nextNormalizedLine(content, pos, end)
    rows.push([seg.line])
    pos = seg.nextPos
    if (
      pos === end &&
      seg.nextPos === end &&
      end > 0 &&
      (content.charCodeAt(end - 1) === 10 || content.charCodeAt(end - 1) === 13)
    ) {
      cellCount += 1
      if (cellCount > maxCells) {
        return { data: null, limited: true, cellCount }
      }
      rows.push([''])
    }
  }
  return { data: rows, limited: false, cellCount }
}
