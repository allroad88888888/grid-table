import type { PasteItem } from '../types'

/**
 * 检查是否为有效的 JSON
 */
export function isValidJson(text: string): boolean {
  const trimmed = text.trim()
  if (
    !(trimmed.startsWith('{') && trimmed.endsWith('}')) &&
    !(trimmed.startsWith('[') && trimmed.endsWith(']'))
  ) {
    return false
  }

  try {
    JSON.parse(trimmed)
    return true
  } catch {
    return false
  }
}

/**
 * 检查是否为有效的 HTTP/HTTPS URL
 */
export function isValidUrl(text: string): boolean {
  const trimmed = text.trim()
  try {
    const url = new URL(trimmed)
    return url.protocol === 'http:' || url.protocol === 'https:'
  } catch {
    return false
  }
}

function countCharInRange(text: string, start: number, end: number, targetCode: number): number {
  let count = 0
  for (let i = start; i < end; i += 1) {
    if (text.charCodeAt(i) === targetCode) count += 1
  }
  return count
}

function nextLineSliceBounds(
  text: string,
  pos: number,
  endLimit: number,
): { lineStart: number; lineEnd: number; nextPos: number } {
  let lineEnd = pos
  while (lineEnd < endLimit) {
    const code = text.charCodeAt(lineEnd)
    if (code === 10 || code === 13) break
    lineEnd += 1
  }
  let nextPos = lineEnd
  if (nextPos < endLimit && text.charCodeAt(nextPos) === 13) nextPos += 1
  if (nextPos < endLimit && text.charCodeAt(nextPos) === 10) nextPos += 1
  return { lineStart: pos, lineEnd, nextPos }
}

/**
 * 检查是否可能是 CSV/TSV 表格文本（采用零数组分配的逐行扫描，首行不含分隔符时 O(首行) 立即返回）
 */
export function isLikelyCsv(text: string, maxSampleLines = 200): boolean {
  let start = 0
  let end = text.length
  while (start < end && text.charCodeAt(start) <= 32) start += 1
  while (end > start && text.charCodeAt(end - 1) <= 32) end -= 1
  if (start >= end) return false

  const first = nextLineSliceBounds(text, start, end)
  if (first.nextPos >= end) return false

  const firstLineCommas = countCharInRange(text, first.lineStart, first.lineEnd, 44)
  const firstLineTabs = countCharInRange(text, first.lineStart, first.lineEnd, 9)
  if (firstLineCommas === 0 && firstLineTabs === 0) return false

  const targetCode = firstLineTabs > firstLineCommas ? 9 : 44
  const expectedCount = targetCode === 9 ? firstLineTabs : firstLineCommas

  let totalLines = 1
  let matchingLines = 1
  let pos = first.nextPos
  while (pos < end && totalLines < maxSampleLines) {
    const seg = nextLineSliceBounds(text, pos, end)
    totalLines += 1
    if (countCharInRange(text, seg.lineStart, seg.lineEnd, targetCode) === expectedCount) {
      matchingLines += 1
    }
    pos = seg.nextPos
  }

  return totalLines >= 2 && matchingLines / totalLines >= 0.8
}

/**
 * 从纯文本中检测并解析特殊格式
 */
export function detectSpecialFormat(text: string, timestamp: number): PasteItem | null {
  if (isValidJson(text)) {
    return {
      id: `json-detected-${timestamp}`,
      type: 'json',
      content: text,
      mimeType: 'application/json',
    }
  }

  if (isValidUrl(text)) {
    return {
      id: `url-detected-${timestamp}`,
      type: 'url',
      content: text,
      mimeType: 'text/uri-list',
    }
  }

  if (isLikelyCsv(text)) {
    return {
      id: `csv-detected-${timestamp}`,
      type: 'csv',
      content: text,
      mimeType: 'text/csv',
    }
  }

  return null
}
