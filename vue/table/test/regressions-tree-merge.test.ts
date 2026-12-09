import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import GridTableView, {
  buildViewColumnLayout,
  computeEffectiveColumnWidths,
  computeVisibleMergeOverlays,
  sortTreeRows,
  type TableViewExpose,
  type ViewColumn,
} from '../src'
import { buildMergeIndex } from '../src/plugins/mergeCells/mergeUtils'
import { analyzeTreeRows, flattenVisibleTreeRows } from '../src/plugins/tree/treeAnalyze'
import { installMockResizeObserver, measureGrid } from './testHelpers'

beforeAll(installMockResizeObserver)

describe('@grid-table-vue/view tree, merge, and sizing regressions', () => {
  it('sorts deep 5,000-level trees iteratively without stack overflow and preserves manual collapse on dataSource replacement', async () => {
    interface ChainNode {
      id: number
      name: string
      children?: ChainNode[]
    }
    let head: ChainNode = { id: 5000, name: 'leaf' }
    for (let i = 4999; i >= 1; i -= 1) {
      head = { id: i, name: `n-${i}`, children: [head] }
    }
    const layout = buildViewColumnLayout<ChainNode>([{ key: 'name', title: '名', dataIndex: 'name', sorter: true }])
    const colMap = new Map(layout.leafColumns.map((c) => [c.key, c]))
    expect(() => sortTreeRows([head], [{ columnId: 'name', direction: 'asc' }], colMap, 'children')).not.toThrow()

    const rows: ChainNode[] = [{ id: 1, name: 'RootA', children: [{ id: 2, name: 'ChildA' }] }]
    const wrapper = mount(GridTableView<ChainNode>, {
      props: {
        columns: [{ key: 'name', title: '名', dataIndex: 'name', width: 160, enabledExpand: true }],
        dataSource: rows,
        treeConfig: { defaultExpandLevel: 2 },
      },
    })
    await measureGrid(wrapper)
    expect(wrapper.text()).toContain('ChildA')

    await wrapper.find('.gtv-tree-toggle-btn').trigger('click')
    await nextTick()
    expect(wrapper.text()).not.toContain('ChildA')

    await wrapper.setProps({ dataSource: [...rows] })
    await nextTick()
    expect(wrapper.text()).not.toContain('ChildA')
  })

  it('prevents invisible merge overlays between fixed edges, handles mixed unpinned groups, fractional maxWidth, and async defaultFilterValue', async () => {
    const merges = Array.from({ length: 98 }, (_, idx) => ({
      id: `m-${idx + 1}`,
      rowStart: 0,
      rowEnd: 1,
      colStart: idx + 1,
      colEnd: idx + 1,
      rowSpan: 2,
      colSpan: 1,
    }))
    const offsets = Array.from({ length: 101 }, (_, i) => i * 100)
    expect(
      computeVisibleMergeOverlays({
        normalizedMerges: merges,
        visibleRows: [0, 1],
        visibleCols: [0, 99],
        rowOffsets: [0, 40, 80],
        colOffsets: offsets,
        theadHeight: 38,
        tbodyViewportHeight: 300,
        stickyMergeCell: true,
        leftFixedOffsets: new Map([[0, 0]]),
        rightFixedOffsets: new Map([[99, 0]]),
      }),
    ).toHaveLength(0)

    const rowGapMerges = Array.from({ length: 98 }, (_, idx) => ({
      id: `rm-${idx + 1}`,
      rowStart: idx + 1,
      rowEnd: idx + 1,
      colStart: 0,
      colEnd: 1,
      rowSpan: 1,
      colSpan: 2,
    }))
    expect(
      computeVisibleMergeOverlays({
        normalizedMerges: rowGapMerges,
        visibleRows: [0, 99],
        visibleCols: [0, 1],
        rowOffsets: Array.from({ length: 101 }, (_, i) => i * 40),
        colOffsets: [0, 100, 200],
        theadHeight: 38,
        tbodyViewportHeight: 300,
        stickyMergeCell: true,
        leftFixedOffsets: new Map(),
        rightFixedOffsets: new Map(),
      }),
    ).toHaveLength(0)

    const groupLayout = buildViewColumnLayout<{ a: string; b: string; c: string }>(
      [
        {
          key: 'g',
          title: '固定组',
          fixed: 'left',
          children: [
            { key: 'c1', title: 'C1', dataIndex: 'a', width: 100 },
            { key: 'c2', title: 'C2', dataIndex: 'b', width: 100 },
            { key: 'c3', title: 'C3', dataIndex: 'c', width: 100 },
          ],
        },
      ],
      { stickyOverrides: new Map([['c3', null]]) },
    )
    expect(groupLayout.headerRows[0][0].fixed).toBeUndefined()
    expect(groupLayout.headerRows[0][0].colSpan).toBe(3)

    const fracCols = buildViewColumnLayout<{ a: string; b: string }>([
      { key: 'a', title: 'A', dataIndex: 'a', width: 100, maxWidth: 100.5, flexGrow: 1 },
      { key: 'b', title: 'B', dataIndex: 'b', width: 100, flexGrow: 1 },
    ])
    const fracWidths = computeEffectiveColumnWidths(fracCols.leafColumns, new Map(), 201)
    expect(fracWidths[0]).toBeLessThanOrEqual(100.5)
    expect(fracWidths[0] + fracWidths[1]).toBe(201)

    const cappedFracCols = buildViewColumnLayout<{ a: string; b: string }>([
      { key: 'a', title: 'A', dataIndex: 'a', width: 120, maxWidth: 100.5, flexGrow: 1 },
      { key: 'b', title: 'B', dataIndex: 'b', width: 100, flexGrow: 1 },
    ])
    expect(computeEffectiveColumnWidths(cappedFracCols.leafColumns, new Map(), 201)).toEqual([100.5, 100.5])

    const asyncWrapper = mount(GridTableView<{ id: number; tag: string }>, {
      props: {
        columns: [] as ViewColumn<{ id: number; tag: string }>[],
        dataSource: [{ id: 1, tag: 'keep' }, { id: 2, tag: 'drop' }],
      },
    })
    await measureGrid(asyncWrapper)
    await asyncWrapper.setProps({
      columns: [
        {
          key: 'tag',
          title: '标签',
          dataIndex: 'tag',
          width: 120,
          filterType: 'text',
          defaultFilterValue: { type: 'text', operator: 'equals', value: 'keep' },
        },
      ],
    })
    await nextTick()
    expect(asyncWrapper.text()).toContain('keep')
    expect(asyncWrapper.text()).not.toContain('drop')
    expect((asyncWrapper.vm as unknown as TableViewExpose).getSelectedArea()).toBeNull()
  })

  it('skips collapsed 20,000-node subtrees in O(1) via subtreeSizeMap and prunes 10,000 merges with sorted interval index', () => {
    let childReadCount = 0
    const hiddenChildren = Array.from({ length: 20_000 }, (_, i) => ({ id: `c-${i}` }))
    const rootA: Record<string, any> = { id: 'root-a', children: hiddenChildren }
    const rootB = { id: 'root-b' }
    const meta = analyzeTreeRows([rootA, rootB], {
      childrenField: 'children',
      getRowKey: (r) => r.id,
      defaultExpandLevel: 0,
      defaultExpandAll: false,
    })
    expect(meta.subtreeSizeMap.get(rootA)).toBe(20_000)

    const proxyRootA = Object.create(null)
    Object.defineProperty(proxyRootA, 'id', { value: 'root-a', enumerable: true })
    Object.defineProperty(proxyRootA, 'children', {
      get() {
        childReadCount += 1
        return hiddenChildren
      },
      enumerable: true,
    })
    meta.recordKeyMap.set(proxyRootA, 'root-a')
    meta.subtreeSizeMap.set(proxyRootA, 20_000)

    const visible = flattenVisibleTreeRows([proxyRootA, rootB], new Set(['root-a']), {
      childrenField: 'children',
      getRowKey: (r) => r.id,
      recordKeyMap: meta.recordKeyMap,
      duplicateKeyMap: meta.duplicateKeyMap,
      subtreeSizeMap: meta.subtreeSizeMap,
    })
    expect(visible.map((v) => v.key)).toEqual(['root-a', 'root-b'])
    expect(childReadCount).toBe(1)

    const merges = Array.from({ length: 10_000 }, (_, i) => ({
      rowIndex: i * 5,
      columnIndex: 0,
      rowSpan: 2,
      colSpan: 1,
    }))
    const mergeIndex = buildMergeIndex(merges, 60_000, 4)
    const rowOffsets = Array.from({ length: 60_001 }, (_, i) => i * 38)
    const overlays = computeVisibleMergeOverlays({
      normalizedMerges: mergeIndex.normalized,
      sortedByRowStart: mergeIndex.sortedByRowStart,
      prefixMaxRowEnd: mergeIndex.prefixMaxRowEnd,
      visibleRows: [25_000, 25_001, 25_002, 25_003, 25_004, 25_005],
      visibleCols: [0, 1],
      rowOffsets,
      colOffsets: [0, 100, 200, 300, 400],
      theadHeight: 38,
      tbodyViewportHeight: 300,
      stickyMergeCell: true,
      leftFixedOffsets: new Map(),
      rightFixedOffsets: new Map(),
    })
    expect(overlays.map((o) => o.rowStart)).toEqual([25_000, 25_005])
  })
})
