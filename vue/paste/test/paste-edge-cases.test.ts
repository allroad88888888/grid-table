import { describe, expect, it, vi } from 'vitest'
import {
  formatToTsv,
  GRID_TABLE_TSV_MIME,
  parseClipboardToMatrixResult,
  parseHtmlTable,
  parseHtmlTableResult,
  parseTextToMatrix,
  TSV_MIME,
  useTablePaste,
  useTablePasteData,
  useTablePasteTsv,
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

describe('@grid-table-vue/paste Codex edge cases', () => {
  it('preserves quoted multiline single-column TSV boundaries without corrupting quoted prose', () => {
    // 单格含换行的 TSV 往返粘贴必须保持为 1×1，绝不拆成两行
    const singleCellTsv = formatToTsv([['A\nB']])
    expect(singleCellTsv).toBe('"A\nB"')
    expect(parseTextToMatrix(singleCellTsv)).toEqual([['A\nB']])

    // 单列多行混合引号与转义双引号
    const multiRowSingleCol = formatToTsv([['line1\nline2'], ['plain'], ['say "hi"']])
    expect(parseTextToMatrix(multiRowSingleCol)).toEqual([
      ['line1\nline2'],
      ['plain'],
      ['say "hi"'],
    ])

    // 普通自然语言引号句不误解析为 TSV 引号字段
    expect(parseTextToMatrix('"Hello" said Bob')).toEqual([['"Hello" said Bob']])
  })

  it('derives tsv and data from the same parse result in useTablePaste', () => {
    const onPaste = vi.fn()
    useTablePaste(onPaste)(createPasteEvent({ 'text/plain': 'Hello, world!' }))
    expect(onPaste).toHaveBeenCalledWith({
      data: [['Hello, world!']],
      tsv: 'Hello, world!',
      rawText: 'Hello, world!',
      rawHtml: '',
    })

    const dataCb = vi.fn()
    const tsvCb = vi.fn()
    useTablePasteData(dataCb)(createPasteEvent({ 'text/plain': 'Hello, world!' }))
    useTablePasteTsv(tsvCb)(createPasteEvent({ 'text/plain': 'Hello, world!' }))
    expect(dataCb).toHaveBeenCalledWith([['Hello, world!']])
    expect(tsvCb).toHaveBeenCalledWith('Hello, world!')
  })

  it('expands colspan and rowspan placeholders accurately in parseHtmlTable', () => {
    const colspanHtml = `
      <table>
        <tr><td colspan="2">MergedAB</td><td>ColC</td></tr>
        <tr><td>A2</td><td>B2</td><td>C2</td></tr>
      </table>
    `
    expect(parseHtmlTable(colspanHtml)).toEqual([
      ['MergedAB', '', 'ColC'],
      ['A2', 'B2', 'C2'],
    ])

    const rowspanHtml = `
      <table>
        <tr><td rowspan="2">SpanRow</td><td>B1</td><td>C1</td></tr>
        <tr><td>B2</td><td>C2</td></tr>
      </table>
    `
    expect(parseHtmlTable(rowspanHtml)).toEqual([
      ['SpanRow', 'B1', 'C1'],
      ['', 'B2', 'C2'],
    ])
  })

  it('rejects oversized HTML rowspan/colspan before allocation when maxCells is exceeded', () => {
    const hostileHtml = '<table><tr><td rowspan="100000" colspan="50">Boom</td></tr></table>'
    const res = parseHtmlTableResult(hostileHtml, { maxCells: 1000 })
    expect(res.limited).toBe(true)
    expect(res.data).toBeNull()
    expect(res.cellCount).toBe(5_000_000)

    const clipEvent = createPasteEvent({ 'text/html': hostileHtml })
    const clipRes = parseClipboardToMatrixResult(clipEvent.clipboardData!, { maxCells: 1000 })
    expect(clipRes.limited).toBe(true)
    expect(clipRes.data).toBeNull()
    expect(clipRes.cellCount).toBe(5_000_000)
  })

  it('advances empty spanned rows and ignores nested tables in HTML parsing', () => {
    const emptySpannedRowHtml = `
      <table>
        <tr><td rowspan="2">OnlySpan</td></tr>
        <tr></tr>
        <tr><td>Row3</td></tr>
      </table>
    `
    expect(parseHtmlTable(emptySpannedRowHtml)).toEqual([['OnlySpan'], [''], ['Row3']])

    const nestedTableHtml = `
      <table>
        <tr>
          <td>OuterA</td>
          <td><table><tr><td>Inner1</td><td>Inner2</td></tr></table></td>
        </tr>
        <tr><td>OuterB</td><td>OuterC</td></tr>
      </table>
    `
    const parsed = parseHtmlTable(nestedTableHtml)
    expect(parsed).toHaveLength(2)
    expect(parsed![0][0]).toBe('OuterA')
    expect(parsed![1]).toEqual(['OuterB', 'OuterC'])
  })

  it('honors explicit TSV and CSV clipboard MIME types without splitting comma-containing TSV columns', () => {
    const singleColCommaTsv = 'New York, NY\nBoston, MA'
    const tsvClip = createPasteEvent({
      'text/plain': singleColCommaTsv,
      [GRID_TABLE_TSV_MIME]: singleColCommaTsv,
    })
    expect(parseClipboardToMatrixResult(tsvClip.clipboardData!).data).toEqual([
      ['New York, NY'],
      ['Boston, MA'],
    ])

    const stdTsvClip = createPasteEvent({
      'text/plain': singleColCommaTsv,
      [TSV_MIME]: singleColCommaTsv,
    })
    expect(parseClipboardToMatrixResult(stdTsvClip.clipboardData!).data).toEqual([
      ['New York, NY'],
      ['Boston, MA'],
    ])

    const csvClip = createPasteEvent({
      'text/csv': 'Alice,100\nBob,200',
      'text/plain': 'Alice,100\nBob,200',
    })
    expect(parseClipboardToMatrixResult(csvClip.clipboardData!).data).toEqual([
      ['Alice', '100'],
      ['Bob', '200'],
    ])

    // 显式 text/csv 含引号内制表符时，必须按逗号解析为两格而不是被制表符启发式误判
    const csvWithTab = createPasteEvent({
      'text/csv': '"A\tB",42',
    })
    expect(parseClipboardToMatrixResult(csvWithTab.clipboardData!).data).toEqual([['A\tB', '42']])
  })

  it('enforces finite default HTML limit, streaming delimited maxCells, and lossless empty trailing TSV round-trip', () => {
    // 默认有限上限拦截恶意超大 HTML（无需调用方手动传 maxCells）
    const hostileHtml = '<table><tr><td rowspan="100000" colspan="50">Boom</td></tr></table>'
    expect(parseHtmlTable(hostileHtml)).toBeNull()

    // 分隔符解析器在流式解析期间实时截断超限输入
    const bigTsv = Array.from({ length: 50 }, () => 'a\tb\tc').join('\n')
    const limited = parseClipboardToMatrixResult(
      createPasteEvent({ 'text/plain': bigTsv }).clipboardData!,
      { maxCells: 20 },
    )
    expect(limited.limited).toBe(true)
    expect(limited.data).toBeNull()

    // 单列末尾空单元格与单格空值无损往返
    const trailingEmpty = formatToTsv([['A'], ['']])
    expect(trailingEmpty).toBe('A\n""')
    expect(parseTextToMatrix(trailingEmpty)).toEqual([['A'], ['']])

    const singleEmpty = formatToTsv([['']])
    expect(singleEmpty).toBe('""')
    expect(parseTextToMatrix(singleEmpty)).toEqual([['']])
  })
})
