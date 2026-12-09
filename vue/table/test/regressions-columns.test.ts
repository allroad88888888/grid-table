import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import GridTableView, { flattenVisibleTreeRows } from '../src'
import { installMockResizeObserver, measureGrid } from './testHelpers'

beforeAll(installMockResizeObserver)

describe('@grid-table-vue/view column key & canonical row key regressions', () => {
  it('keeps auto-generated column keys aligned when rowSelection/rowNumber precede keyless custom columns', async () => {
    const col1Sorter = vi.fn((a: { a: number; b: number }, b: { a: number; b: number }) => a.a - b.a)
    const col2Sorter = vi.fn((a: { a: number; b: number }, b: { a: number; b: number }) => a.b - b.b)

    const wrapper = mount(GridTableView<{ id: number; a: number; b: number }>, {
      props: {
        rowSelection: {},
        enableRowNumber: true,
        columns: [
          { title: '无键列1', width: 120, sorter: col1Sorter, render: ({ record }) => String(record.a) },
          { title: '无键列2', width: 120, sorter: col2Sorter, render: ({ record }) => String(record.b) },
        ],
        dataSource: [{ id: 1, a: 30, b: 1 }, { id: 2, a: 10, b: 2 }],
      },
    })
    await measureGrid(wrapper)

    await wrapper.findAll('.gtv-sort-trigger')[0].trigger('click')
    await nextTick()
    expect(col1Sorter).toHaveBeenCalled()
    expect(col2Sorter).not.toHaveBeenCalled()

    col1Sorter.mockClear()
    col2Sorter.mockClear()
    const dynWrapper = mount(GridTableView<{ id: number; a: number; b: number }>, {
      props: {
        rowSelection: {},
        enableRowNumber: false,
        columns: [
          { title: '无键列A', width: 120, sorter: col1Sorter, filterType: 'text', filterFn: (r) => r.a === 10, render: ({ record }) => `A:${record.a}` },
          { title: '无键列B', width: 120, sorter: col2Sorter, filterType: 'text', filterFn: (r) => r.b === 99, render: ({ record }) => `B:${record.b}` },
        ],
        dataSource: [{ id: 1, a: 30, b: 99 }, { id: 2, a: 10, b: 1 }],
      },
    })
    await measureGrid(dynWrapper)
    await dynWrapper.findAll('.gtv-sort-trigger')[1].trigger('click')
    await nextTick()
    expect(col2Sorter).toHaveBeenCalled()
    expect(col1Sorter).not.toHaveBeenCalled()

    col1Sorter.mockClear()
    col2Sorter.mockClear()
    await dynWrapper.setProps({ enableRowNumber: true })
    await nextTick()
    await dynWrapper.setProps({ dataSource: [{ id: 1, a: 30, b: 99 }, { id: 2, a: 10, b: 1 }] })
    await nextTick()
    expect(col1Sorter).not.toHaveBeenCalled()
    expect(col2Sorter).toHaveBeenCalled()

    await dynWrapper.findAll('.gtv-filter-trigger')[1].trigger('click')
    await nextTick()
    await dynWrapper.find('.gtv-filter-input').setValue('x')
    await dynWrapper.find('.gtv-filter-btn-apply').trigger('click')
    await nextTick()
    expect(dynWrapper.text()).toContain('B:99')
    expect(dynWrapper.text()).not.toContain('B:1')

    await dynWrapper.setProps({ enableRowNumber: false })
    await nextTick()
    expect(dynWrapper.text()).toContain('B:99')
    expect(dynWrapper.text()).not.toContain('B:1')
  })

  it('preserves canonical row keys on sorted flat tables without id, duplicate tree references, and collapsed tree index keys', async () => {
    const flatWrapper = mount(GridTableView<{ name: string }>, {
      props: {
        rowSelection: {},
        columns: [{ key: 'name', title: '名', dataIndex: 'name', width: 140, sorter: true }],
        dataSource: [{ name: 'Z' }, { name: 'A' }],
      },
    })
    await measureGrid(flatWrapper)
    await flatWrapper.find('.gtv-sort-trigger').trigger('click')
    await nextTick()
    await flatWrapper.find('[data-vgrid-cell][data-row-index="0"][data-col-index="0"] input').trigger('click')
    await nextTick()
    const [flatKeys, flatRows] = flatWrapper.emitted('selectionChange')![0] as [
      Array<string | number>,
      Array<{ name: string }>,
    ]
    expect(flatKeys).toEqual([1])
    expect(flatRows.map((r) => r.name)).toEqual(['A'])

    interface DupNode {
      name: string
      children?: DupNode[]
    }
    const sharedChild: DupNode = { name: 'Shared' }
    const dupTreeWrapper = mount(GridTableView<DupNode>, {
      props: {
        rowSelection: {},
        columns: [{ key: 'name', title: '名', dataIndex: 'name', width: 140, enabledExpand: true }],
        dataSource: [{ name: 'P1', children: [sharedChild] }, { name: 'P2', children: [sharedChild] }],
        treeConfig: { getRowKey: (_rec, idx) => idx, defaultExpandLevel: 2 },
      },
    })
    await measureGrid(dupTreeWrapper)
    await dupTreeWrapper.find('[data-vgrid-cell][data-row-index="1"][data-col-index="0"] input').trigger('click')
    await nextTick()
    const cb1 = dupTreeWrapper.find('[data-vgrid-cell][data-row-index="1"][data-col-index="0"] input').element as HTMLInputElement
    const cb3 = dupTreeWrapper.find('[data-vgrid-cell][data-row-index="3"][data-col-index="0"] input').element as HTMLInputElement
    expect(cb1.checked).toBe(true)
    expect(cb3.checked).toBe(false)

    const directFlat = flattenVisibleTreeRows<DupNode>(
      [{ name: 'P', children: [{ name: 'C' }] }, { name: 'Q', children: [{ name: 'D' }] }],
      new Set([0, 2]),
      { childrenField: 'children', getRowKey: (_r, i) => i },
    )
    expect(directFlat.map((r) => ({ key: r.key, name: r.record.name }))).toEqual([
      { key: 0, name: 'P' },
      { key: 2, name: 'Q' },
    ])

    const collapsedWrapper = mount(GridTableView<DupNode>, {
      props: {
        rowSelection: {},
        columns: [{ key: 'name', title: '名称', dataIndex: 'name', width: 160, enabledExpand: true }],
        dataSource: [{ name: 'P', children: [{ name: 'C' }] }, { name: 'Q', children: [{ name: 'D' }] }],
        treeConfig: { getRowKey: (_rec, idx) => idx, defaultExpandLevel: 0 },
      },
    })
    await measureGrid(collapsedWrapper)
    expect(collapsedWrapper.text()).not.toContain('D')
    await collapsedWrapper.find('[data-vgrid-cell][data-row-index="1"][data-col-index="0"] input').trigger('click')
    await nextTick()
    const [keys, rows] = collapsedWrapper.emitted('selectionChange')![0] as [Array<string | number>, DupNode[]]
    expect(keys).toEqual([2])
    expect(rows.map((r) => r.name)).toEqual(['Q'])
  })
})
