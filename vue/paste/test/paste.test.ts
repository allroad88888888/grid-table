import { describe, expect, it, vi } from 'vitest'
import { effectScope, ref } from 'vue'
import {
  convertToTsv,
  csvToTsv,
  detectSpecialFormat,
  extractAndConvertToTsv,
  formatToTsv,
  htmlTableToTsv,
  isEditableEventTarget,
  isLikelyCsv,
  isValidJson,
  isValidUrl,
  parseClipboardToMatrix,
  parseHtmlTable,
  parseTextToMatrix,
  parseTsvMatrix,
  useTablePaste,
  useTablePasteData,
  useTablePasteTsv,
  useTablePasteWithFormatter,
} from '../src'

function createMockClipboardData(entries: Record<string, string>): DataTransfer {
  return {
    getData: (type: string) => entries[type] ?? '',
    files: [] as unknown as FileList,
    items: [] as unknown as DataTransferItemList,
  } as unknown as DataTransfer
}

function createPasteEvent(entries: Record<string, string>, target?: EventTarget): ClipboardEvent {
  const preventDefault = vi.fn()
  return {
    clipboardData: createMockClipboardData(entries),
    preventDefault,
    target: target ?? null,
  } as unknown as ClipboardEvent
}

describe('@grid-table-vue/paste', () => {
  it('parses and formats TSV/CSV with RFC 4180 quoted multiline cells and escaped quotes', () => {
    const tsv = '"line1\nline2"\t"say ""hi"""\r\n100\t200\r\n'
    const matrix = parseTsvMatrix(tsv)
    expect(matrix).toEqual([
      ['line1\nline2', 'say "hi"'],
      ['100', '200'],
    ])

    const roundTrip = formatToTsv(matrix)
    expect(parseTsvMatrix(roundTrip)).toEqual(matrix)

    expect(csvToTsv('Alice, 30, "Shanghai, CN"\nBob, 25, Beijing')).toBe(
      'Alice\t30\tShanghai, CN\nBob\t25\tBeijing',
    )
  })

  it('parses HTML tables preserving <br> line breaks and converts to TSV', () => {
    const html = `
      <table>
        <thead><tr><th>Name</th><th>Note</th></tr></thead>
        <tbody>
          <tr><td>Alice</td><td>Line 1<br/>Line 2</td></tr>
          <tr><td>Bob</td><td>  Clean  </td></tr>
        </tbody>
      </table>
    `
    expect(parseHtmlTable(html)).toEqual([
      ['Name', 'Note'],
      ['Alice', 'Line 1\nLine 2'],
      ['Bob', 'Clean'],
    ])
    expect(htmlTableToTsv(html)).toBe('Name\tNote\nAlice\t"Line 1\nLine 2"\nBob\tClean')
  })

  it('converts space-aligned text, CSV, HTML, and single-cell/column plain text accurately', () => {
    const spaced = 'Name   Age   City\nAlice  30    Shanghai\nBob    25    Hangzhou'
    expect(convertToTsv(spaced)).toBe('Name\tAge\tCity\nAlice\t30\tShanghai\nBob\t25\tHangzhou')
    expect(convertToTsv('single cell')).toBeNull()

    expect(parseTextToMatrix('single cell')).toEqual([['single cell']])
    expect(parseTextToMatrix('row1\nrow2\nrow3\n')).toEqual([['row1'], ['row2'], ['row3']])
    expect(parseTextToMatrix('single cell', { allowSingleCell: false })).toBeNull()

    const clip = createMockClipboardData({
      'text/html': '<table><tr><td>A</td><td>B</td></tr></table>',
      'text/plain': 'fallback',
    })
    expect(extractAndConvertToTsv(clip)).toBe('A\tB')
    expect(parseClipboardToMatrix(clip)).toEqual([['A', 'B']])
  })

  it('handles useTablePaste, useTablePasteTsv, useTablePasteData and editable target guard', () => {
    const onPaste = vi.fn()
    const handler = useTablePaste(onPaste, { ignoreEditableTarget: true })

    // Should ignore when target is an input element
    const input = document.createElement('input')
    document.body.appendChild(input)
    const inputEvent = createPasteEvent({ 'text/plain': 'A\tB' }, input)
    handler(inputEvent)
    expect(onPaste).not.toHaveBeenCalled()
    expect(inputEvent.preventDefault).not.toHaveBeenCalled()
    expect(isEditableEventTarget(input)).toBe(true)
    input.remove()

    // Normal div target should parse & preventDefault
    const div = document.createElement('div')
    const divEvent = createPasteEvent({ 'text/plain': 'A\tB\n1\t2' }, div)
    handler(divEvent)
    expect(divEvent.preventDefault).toHaveBeenCalledTimes(1)
    expect(onPaste).toHaveBeenCalledWith({
      tsv: 'A\tB\n1\t2',
      data: [
        ['A', 'B'],
        ['1', '2'],
      ],
      rawText: 'A\tB\n1\t2',
      rawHtml: '',
    })

    const tsvCb = vi.fn()
    useTablePasteTsv(tsvCb)(createPasteEvent({ 'text/plain': 'X\tY' }))
    expect(tsvCb).toHaveBeenCalledWith('X\tY')

    const dataCb = vi.fn()
    useTablePasteData(dataCb)(createPasteEvent({ 'text/plain': 'single' }))
    expect(dataCb).toHaveBeenCalledWith([['single']])
  })

  it('supports async column formatters, reactive columns, progress, errors, and race-free cancellation', async () => {
    const completed: string[][][] = []
    const columnsRef = ref([
      { formatter: (v: string) => v.trim().toUpperCase() },
      {
        formatter: async (v: string, r: number) => {
          await Promise.resolve()
          return `${v}#${r}`
        },
      },
    ])

    const scope = effectScope()
    const composable = scope.run(() =>
      useTablePasteWithFormatter({
        columns: columnsRef,
        progressBatchSize: 1,
        onComplete: (res) => completed.push(res),
      }),
    )!

    const res = await composable.processMatrix([
      [' alice ', '10'],
      [' bob ', '20'],
    ])
    expect(res).toEqual([
      ['ALICE', '10#0'],
      ['BOB', '20#1'],
    ])
    expect(composable.isLoading.value).toBe(false)
    expect(composable.progress.value).toBe(100)
    expect(composable.processed.value).toBe(4)
    expect(composable.total.value).toBe(4)
    expect(composable.data.value).toEqual(res)
    expect(completed).toHaveLength(1)

    // Overlapping paste cancels earlier slow run cleanly
    let releaseFirst!: (v: string) => void
    columnsRef.value = [
      {
        formatter: (v: string) =>
          v === 'slow'
            ? new Promise<string>((resolve) => {
                releaseFirst = resolve
              })
            : `fast:${v}`,
      },
    ]

    const p1 = composable.processMatrix([['slow']])
    expect(composable.isLoading.value).toBe(true)

    const p2 = composable.processMatrix([['quick']])
    const res2 = await p2
    releaseFirst('stale')
    const res1 = await p1

    expect(res1).toBeNull()
    expect(res2).toEqual([['fast:quick']])
    expect(composable.data.value).toEqual([['fast:quick']])

    // Formatter error handling
    const onError = vi.fn()
    const errComposable = scope.run(() =>
      useTablePasteWithFormatter({
        columns: [
          {
            formatter: async () => {
              throw new Error('boom')
            },
          },
        ],
        onError,
      }),
    )!

    const errRes = await errComposable.processMatrix([['x']])
    expect(errRes).toBeNull()
    expect(errComposable.error.value?.message).toBe('boom')
    expect(errComposable.isLoading.value).toBe(false)
    expect(onError).toHaveBeenCalledTimes(1)

    scope.stop()
  })

  it('detects JSON, URL, and CSV special formats accurately', () => {
    expect(isValidJson('{"a":1}')).toBe(true)
    expect(isValidJson('not-json')).toBe(false)
    expect(isValidUrl('https://example.com/a')).toBe(true)
    expect(isValidUrl('ftp://example.com')).toBe(false)
    expect(isLikelyCsv('a,b,c\n1,2,3\n4,5,6')).toBe(true)
    expect(detectSpecialFormat('{"ok":true}', 1)?.type).toBe('json')
    expect(detectSpecialFormat('https://deepfos.com', 2)?.type).toBe('url')
    expect(detectSpecialFormat('k,v\n1,2', 3)?.type).toBe('csv')
  })
})
