import { describe, expect, it, vi } from 'vitest'
import { effectScope } from 'vue'
import {
  csvToTsv,
  isLikelyCsv,
  parseClipboardToMatrixResult,
  parseHtmlTable,
  parseHtmlTableResult,
  parseTextToMatrixResult,
  useTablePasteWithFormatter,
} from '../src'

function createPasteEvent(entries: Record<string, string>): ClipboardEvent {
  return {
    clipboardData: {
      getData: (type: string) => entries[type] ?? '',
      files: [],
      items: [],
    },
    preventDefault: vi.fn(),
    target: null,
  } as unknown as ClipboardEvent
}

describe('@grid-table-vue/paste budgeted parsing, HTML rowspan=0, CSV quotes, and null safety', () => {
  it('enforces maxCells with budgeted scanning on huge single-column and space-aligned plain text', () => {
    const hugeLines = Array.from({ length: 50_000 }, (_, i) => `item-${i}`).join('\n')
    expect(isLikelyCsv(hugeLines)).toBe(false)

    const limitedPlain = parseTextToMatrixResult(hugeLines, { maxCells: 50 })
    expect(limitedPlain).toEqual({ data: null, limited: true, cellCount: 51 })

    const hugeSpaced = Array.from({ length: 1_000 }, (_, i) => `A${i}   B${i}`).join('\n')
    const limitedSpaced = parseTextToMatrixResult(hugeSpaced, { maxCells: 20 })
    expect(limitedSpaced.limited).toBe(true)
    expect(limitedSpaced.data).toBeNull()
    expect(limitedSpaced.cellCount).toBe(22)
  })

  it('preserves original plain text and TSV when heuristic <table probe finds no HTML table rows', () => {
    expect(parseTextToMatrixResult('请使用 <table> 标签').data).toEqual([['请使用 <table> 标签']])
    expect(parseTextToMatrixResult('Col1\t请使用 <table> 标签').data).toEqual([
      ['Col1', '请使用 <table> 标签'],
    ])
    // 显式 text/html 仍按 HTML 严格解析
    expect(parseTextToMatrixResult('请使用 <table> 标签', { mimeType: 'text/html' }).data).toBeNull()
  })

  it('preserves leading and trailing whitespace inside quoted CSV fields while trimming unquoted padding', () => {
    const csvEvent = createPasteEvent({ 'text/csv': '"  A  " ,  B  \n" C ", D ' })
    expect(parseClipboardToMatrixResult(csvEvent.clipboardData!).data).toEqual([
      ['  A  ', 'B'],
      [' C ', 'D'],
    ])
    expect(csvToTsv('"  A  ",  B  ')).toBe('  A  \tB')
  })

  it('expands HTML rowspan="0" to the end of its own row group without bleeding into tfoot', () => {
    const html = `
      <table>
        <tbody>
          <tr><td rowspan="0">SpanBody</td><td>B1</td></tr>
          <tr><td>B2</td></tr>
          <tr><td>B3</td></tr>
        </tbody>
        <tfoot>
          <tr><td>F1</td><td>F2</td></tr>
        </tfoot>
      </table>
    `
    expect(parseHtmlTable(html)).toEqual([
      ['SpanBody', 'B1'],
      ['', 'B2'],
      ['', 'B3'],
      ['F1', 'F2'],
    ])

    // rowspan="0" 同样受 maxCells 预算保护
    const manyRows = Array.from({ length: 30 }, (_, i) => `<tr><td>R${i}</td></tr>`).join('')
    const limited = parseHtmlTableResult(
      `<table><tbody><tr><td rowspan="0">Big</td><td>X</td></tr>${manyRows}</tbody></table>`,
      { maxCells: 20 },
    )
    expect(limited.limited).toBe(true)
    expect(limited.data).toBeNull()
  })

  it('ignores unrecognized or over-limit null clipboard events in useTablePasteWithFormatter without clearing prior data', async () => {
    const onComplete = vi.fn()
    const scope = effectScope()
    const paste = scope.run(() =>
      useTablePasteWithFormatter({
        columns: [{ formatter: (v) => v.toUpperCase() }],
        maxCells: 2,
        onComplete,
      }),
    )!

    await paste.processMatrix([['keep']])
    expect(paste.data.value).toEqual([['KEEP']])
    expect(onComplete).toHaveBeenCalledTimes(1)

    // 粘贴图片/空剪贴板（无文本/HTML）不应清空已有 data 或误触发 onComplete([])
    paste.handlePaste(createPasteEvent({}))
    await Promise.resolve()
    expect(paste.data.value).toEqual([['KEEP']])
    expect(onComplete).toHaveBeenCalledTimes(1)

    // 超出 maxCells（4 格 > 2）返回 null 时也不应清空已有 data
    paste.handlePaste(createPasteEvent({ 'text/plain': 'A\tB\nC\tD' }))
    await Promise.resolve()
    expect(paste.data.value).toEqual([['KEEP']])
    expect(onComplete).toHaveBeenCalledTimes(1)

    // 显式 processMatrix(null) 同样保留原状态，不视为成功空矩阵
    expect(await paste.processMatrix(null)).toBeNull()
    expect(paste.data.value).toEqual([['KEEP']])
    expect(onComplete).toHaveBeenCalledTimes(1)

    scope.stop()
  })
})
