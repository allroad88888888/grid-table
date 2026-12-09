import { DEFAULT_MAX_PASTE_CELLS, formatToTsv } from './tsvCodec'

export interface MatrixParseResult {
  data: string[][] | null
  limited: boolean
  cellCount: number
}

function extractHtmlCellText(cell: Element): string {
  const clone = cell.cloneNode(true) as Element
  clone.querySelectorAll('br').forEach((br) => {
    br.replaceWith('\n')
  })
  return (clone.textContent ?? '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim()
}

function getDirectTableRows(table: HTMLTableElement): HTMLTableRowElement[] {
  const result: HTMLTableRowElement[] = []
  const allRows = table.querySelectorAll('tr')
  allRows.forEach((row) => {
    if (row.closest('table') === table) {
      result.push(row)
    }
  })
  return result
}

function getDirectRowCells(row: HTMLTableRowElement): HTMLTableCellElement[] {
  const result: HTMLTableCellElement[] = []
  const children = row.children
  for (let i = 0; i < children.length; i += 1) {
    const child = children[i]
    if (child.tagName === 'TD' || child.tagName === 'TH') {
      result.push(child as HTMLTableCellElement)
    }
  }
  return result
}

/**
 * 解析 HTML 表格为二维数组（支持容量上限保护、保留 <br> 换行、忽略嵌套子表重复展开、
 * 保留被 rowspan 完全覆盖的空 <tr> 行，并按 colspan / rowspan 展开网格占位）
 */
export function parseHtmlTableResult(
  html: string,
  options: { maxCells?: number } = {},
): MatrixParseResult {
  if (!html || !html.toLowerCase().includes('<table')) {
    return { data: null, limited: false, cellCount: 0 }
  }

  const maxCells = options.maxCells ?? DEFAULT_MAX_PASTE_CELLS
  const parser = new DOMParser()
  const doc = parser.parseFromString(html, 'text/html')
  const table = doc.querySelector('table') as HTMLTableElement | null
  if (!table) {
    return { data: null, limited: false, cellCount: 0 }
  }

  const rows = getDirectTableRows(table)
  if (rows.length === 0) {
    return { data: null, limited: false, cellCount: 0 }
  }

  // 按 HTML 规范预计算每行所属行组（thead / tbody / tfoot / table）的末行索引，以正确展开 rowspan="0"
  const sectionEndIdx = new Array<number>(rows.length)
  for (let i = rows.length - 1; i >= 0; i -= 1) {
    if (i < rows.length - 1 && rows[i].parentElement === rows[i + 1].parentElement) {
      sectionEndIdx[i] = sectionEndIdx[i + 1]
    } else {
      sectionEndIdx[i] = i
    }
  }

  const grid: Array<Array<string | undefined>> = []
  let maxCols = 0
  let maxRowReached = -1
  let writtenCells = 0

  for (let rowIdx = 0; rowIdx < rows.length; rowIdx += 1) {
    const cells = getDirectRowCells(rows[rowIdx])
    if (!grid[rowIdx]) grid[rowIdx] = []

    // 即使当前 <tr> 无直属 <td>（被上方 rowspan 完全覆盖），只要已有跨度占位或后续行仍应推进物理行索引
    if (cells.length === 0) {
      if (grid[rowIdx].length > 0 && rowIdx > maxRowReached) {
        maxRowReached = rowIdx
      }
      continue
    }

    let colCursor = 0
    for (let ci = 0; ci < cells.length; ci += 1) {
      const cell = cells[ci]
      while (grid[rowIdx][colCursor] !== undefined) {
        colCursor += 1
      }

      const colSpan = Math.max(1, Number.parseInt(cell.getAttribute('colspan') ?? '1', 10) || 1)
      const rawRowSpanAttr = cell.getAttribute('rowspan')
      const parsedRowSpan = rawRowSpanAttr === null ? 1 : Number.parseInt(rawRowSpanAttr, 10)
      const rowSpan =
        parsedRowSpan === 0
          ? Math.max(1, sectionEndIdx[rowIdx] - rowIdx + 1)
          : Number.isFinite(parsedRowSpan) && parsedRowSpan > 0
            ? parsedRowSpan
            : 1
      const spanArea = colSpan * rowSpan
      const nextMaxCols = Math.max(maxCols, colCursor + colSpan)
      const nextMaxRow = Math.max(maxRowReached, rowIdx + rowSpan - 1)
      const projectedTotal = Math.max(writtenCells + spanArea, (nextMaxRow + 1) * nextMaxCols)

      if (projectedTotal > maxCells) {
        return { data: null, limited: true, cellCount: projectedTotal }
      }

      const text = extractHtmlCellText(cell)
      for (let r = 0; r < rowSpan; r += 1) {
        const targetRow = rowIdx + r
        if (!grid[targetRow]) grid[targetRow] = []
        for (let c = 0; c < colSpan; c += 1) {
          grid[targetRow][colCursor + c] = r === 0 && c === 0 ? text : ''
        }
      }

      writtenCells += spanArea
      maxCols = nextMaxCols
      maxRowReached = nextMaxRow
      colCursor += colSpan
    }
  }

  if (maxRowReached < 0 || maxCols === 0) {
    return { data: null, limited: false, cellCount: 0 }
  }

  const finalRowCount = maxRowReached + 1
  const totalCells = finalRowCount * maxCols
  if (totalCells > maxCells) {
    return { data: null, limited: true, cellCount: totalCells }
  }

  const result: string[][] = new Array(finalRowCount)
  for (let r = 0; r < finalRowCount; r += 1) {
    const srcRow = grid[r]
    const normalized = new Array<string>(maxCols)
    for (let c = 0; c < maxCols; c += 1) {
      normalized[c] = srcRow?.[c] ?? ''
    }
    result[r] = normalized
  }

  return { data: result, limited: false, cellCount: totalCells }
}

/**
 * 解析 HTML 表格为二维数组（保留 <br> 换行，并按 colspan / rowspan 展开网格占位）
 */
export function parseHtmlTable(
  html: string,
  options?: { maxCells?: number },
): string[][] | null {
  return parseHtmlTableResult(html, options).data
}

/**
 * 将 HTML 表格内容转换为 TSV 格式
 */
export function htmlTableToTsv(
  html: string,
  options?: { maxCells?: number },
): string | null {
  const tableData = parseHtmlTable(html, options)
  if (!tableData || tableData.length === 0) return null
  return formatToTsv(tableData)
}
