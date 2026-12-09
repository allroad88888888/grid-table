import { describe, expect, it } from 'vitest'
import {
  AREA_CELL_IDS_MATERIALIZE_LIMIT,
  analyzeTreeRows,
  buildMergeIndex,
  buildViewColumnLayout,
  computeVisibleMergeOverlays,
  escapeTsvField,
  filterRecords,
  flattenVisibleTreeRows,
  getAreaBorderFlags,
  isAreaOverLimit,
  isCellInMerge,
  matchFilter,
  normalizeAreaRange,
  resolveMergeAnchor,
  serializeAreaToTsv,
  sortRecordsMulti,
  toggleSortState,
  type FilterState,
  type ViewColumn,
} from '../src'

interface Emp {
  id: number
  dept: string
  name: string
  salary: number
  status: string
  children?: Emp[]
}

const columns: ViewColumn<Emp>[] = [
  { key: 'dept', title: '部门', dataIndex: 'dept', width: 120, sorter: true, filterType: 'select' },
  { key: 'name', title: '姓名', dataIndex: 'name', width: 120, sorter: true, filterType: 'text' },
  { key: 'salary', title: '薪资', dataIndex: 'salary', width: 110, sorter: true, filterType: 'number' },
  { key: 'status', title: '状态', dataIndex: 'status', width: 100 },
]

const sampleRows: Emp[] = [
  { id: 1, dept: '研发', name: 'Alice', salary: 30000, status: '在职' },
  { id: 2, dept: '产品', name: 'Bob', salary: 25000, status: '在职' },
  { id: 3, dept: '研发', name: 'Charlie', salary: 38000, status: '试用' },
  { id: 4, dept: '产品', name: 'David', salary: 22000, status: '离职' },
]

describe('@grid-table-vue/view plugin utilities', () => {
  it('supports multi-column sort cycling and O(N) Schwartzian sorting', () => {
    const layout = buildViewColumnLayout(columns)
    const colMap = new Map(layout.leafColumns.map((c) => [c.key, c]))

    let state = toggleSortState([], 'dept', { multi: true })
    state = toggleSortState(state, 'salary', { multi: true })
    state = toggleSortState(state, 'salary', { multi: true }) // desc
    expect(state).toEqual([
      { columnId: 'dept', direction: 'asc' },
      { columnId: 'salary', direction: 'desc' },
    ])

    const sorted = sortRecordsMulti(sampleRows, state, colMap)
    // 产品 (Bob 25000, David 22000) -> 研发 (Charlie 38000, Alice 30000)
    expect(sorted.map((r) => r.id)).toEqual([2, 4, 3, 1])
  })

  it('filters text, number (including between), and select operators accurately', () => {
    const layout = buildViewColumnLayout(columns)
    const colMap = new Map(layout.leafColumns.map((c) => [c.key, c]))

    expect(matchFilter('Alice', { type: 'text', operator: 'startsWith', value: 'ali' })).toBe(true)
    expect(matchFilter(30000, { type: 'number', operator: 'between', value: [25000, 35000] })).toBe(true)
    expect(matchFilter('试用', { type: 'select', operator: 'include', value: ['在职', '试用'] })).toBe(true)

    const filters: FilterState = new Map([
      ['dept', { type: 'select', operator: 'include', value: ['研发'] }],
      ['salary', { type: 'number', operator: 'gte', value: 35000 }],
    ])
    const filtered = filterRecords(sampleRows, filters, colMap)
    expect(filtered.map((r) => r.name)).toEqual(['Charlie'])
  })

  it('computes normalized area bounds, O(1) border flags, TSV serialization, and memory limit guard', () => {
    const area = normalizeAreaRange({ rowIndex: 2, columnIndex: 2 }, { rowIndex: 0, columnIndex: 1 })
    expect(area).toEqual({
      rowStartIndex: 0,
      rowEndIndex: 2,
      columnStartIndex: 1,
      columnEndIndex: 2,
      includeHeader: false,
    })

    expect(getAreaBorderFlags(area, 0, 1)).toEqual({
      inArea: true,
      top: true,
      bottom: false,
      left: true,
      right: false,
    })
    expect(getAreaBorderFlags(area, 3, 1).inArea).toBe(false)

    // 超大选区防内存溢出保护
    const hugeArea = {
      rowStartIndex: 0,
      rowEndIndex: 99_999,
      columnStartIndex: 0,
      columnEndIndex: 9,
    }
    expect(isAreaOverLimit(hugeArea, AREA_CELL_IDS_MATERIALIZE_LIMIT)).toBe(true)

    const layout = buildViewColumnLayout(columns)
    const limitedRes = serializeAreaToTsv({
      area: hugeArea,
      rows: sampleRows,
      columns: layout.leafColumns,
    })
    expect(limitedRes.limited).toBe(true)
    expect(limitedRes.text).toBe('')

    // 正常选区 TSV 序列化与转义
    expect(escapeTsvField('a\tb')).toBe('"a\tb"')
    expect(escapeTsvField('say "hi"')).toBe('"say ""hi"""')

    const tsvRes = serializeAreaToTsv({
      area: { ...area, includeHeader: true },
      rows: sampleRows,
      columns: layout.leafColumns,
    })
    expect(tsvRes.limited).toBe(false)
    expect(tsvRes.text).toBe('姓名\t薪资\nAlice\t30000\nBob\t25000\nCharlie\t38000')
  })

  it('builds merge cell index and computes visible sticky overlay rectangles accurately', () => {
    const index = buildMergeIndex(
      [
        { rowIndex: 0, columnIndex: 0, rowSpan: 20, colSpan: 1 },
        { rowIndex: 2, columnIndex: 1, rowSpan: 2, cloSpan: 2 }, // 兼容 cloSpan 拼写
      ],
      100,
      5,
    )

    expect(index.normalized).toHaveLength(2)
    expect(isCellInMerge(index, 0, 0)).toBe(true)
    expect(isCellInMerge(index, 15, 0)).toBe(true)
    expect(isCellInMerge(index, 3, 2)).toBe(true)
    expect(isCellInMerge(index, 4, 2)).toBe(false)
    expect(resolveMergeAnchor(index, 3, 2)).toEqual({ rowIndex: 2, columnIndex: 1 })
    expect(resolveMergeAnchor(index, 4, 2)).toEqual({ rowIndex: 4, columnIndex: 2 })

    // 十万行 × 50 列超大合并区不物化百万级字符串索引
    const hugeIndex = buildMergeIndex(
      [{ rowIndex: 0, columnIndex: 0, rowSpan: 100_000, colSpan: 50 }],
      100_000,
      50,
    )
    expect(hugeIndex.normalized).toHaveLength(1)
    expect(isCellInMerge(hugeIndex, 99_999, 49)).toBe(true)
    expect(resolveMergeAnchor(hugeIndex, 54_321, 25)).toEqual({ rowIndex: 0, columnIndex: 0 })

    const rowOffsets = Array.from({ length: 101 }, (_, i) => i * 40)
    const colOffsets = [0, 120, 240, 360, 480, 600]

    // 虚拟滚动到中段（可见行 8..16），rowStart=0 虽已滚出，仍必须渲染该 merge overlay 并启用 sticky
    const overlays = computeVisibleMergeOverlays({
      normalizedMerges: index.normalized,
      visibleRows: [8, 9, 10, 11, 12, 13, 14, 15, 16],
      visibleCols: [0, 1, 2],
      rowOffsets,
      colOffsets,
      theadHeight: 38,
      tbodyViewportHeight: 300,
      stickyMergeCell: true,
      leftFixedOffsets: new Map([[0, 0]]),
      rightFixedOffsets: new Map(),
    })

    expect(overlays).toHaveLength(1)
    expect(overlays[0].top).toBe(0)
    expect(overlays[0].height).toBe(800)
    expect(overlays[0].isStickyTall).toBe(true)
    expect(overlays[0].stickyTop).toBe(38)
    expect(overlays[0].fixed).toBe('left')
  })

  it('flattens tree table rows with expand/collapse and applies dynamic column hide & sticky overrides', () => {
    const treeData: Emp[] = [
      {
        id: 10,
        dept: '总公司',
        name: 'CEO',
        salary: 100000,
        status: '在职',
        children: [
          {
            id: 11,
            dept: '技术部',
            name: 'CTO',
            salary: 80000,
            status: '在职',
            children: [{ id: 12, dept: '前端组', name: 'Lead', salary: 50000, status: '在职' }],
          },
        ],
      },
    ]

    const meta = analyzeTreeRows(treeData, {
      childrenField: 'children',
      getRowKey: (r) => r.id,
      defaultExpandLevel: 1,
      defaultExpandAll: false,
    })
    expect(meta.initialCollapsed.has(10)).toBe(false)
    expect(meta.initialCollapsed.has(11)).toBe(true)

    const visible = flattenVisibleTreeRows(treeData, meta.initialCollapsed, {
      childrenField: 'children',
      getRowKey: (r) => r.id,
    })
    expect(visible.map((v) => [v.key, v.level])).toEqual([
      [10, 0],
      [11, 1],
    ])

    // 动态隐藏 status 列并将 salary 动态固定到左侧
    const layout = buildViewColumnLayout(columns, {
      hiddenKeys: new Set(['status']),
      stickyOverrides: new Map([['salary', 'left']]),
    })
    expect(layout.leafColumns.map((c) => c.key)).toEqual(['salary', 'dept', 'name'])
    expect(layout.leafColumns[0].fixed).toBe('left')
  })
})
