import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import GridTableView, {
  buildViewColumnLayout,
  computeEffectiveColumnWidths,
  type TableViewExpose,
  type ViewColumn,
} from '../src'
import { installMockResizeObserver, measureGrid } from './testHelpers'

beforeAll(installMockResizeObserver)

interface RowItem {
  id: number
  region: string
  name: string
  amount: number
}

const sampleData: RowItem[] = [
  { id: 101, region: '华东', name: '星辰科技', amount: 180 },
  { id: 102, region: '华东', name: '云海数据', amount: 320 },
  { id: 103, region: '华北', name: '极光智能', amount: 260 },
  { id: 104, region: '华南', name: '深蓝软件', amount: 95 },
]

describe('@grid-table-vue/view advanced features & layout regressions', () => {
  it('redistributes capped flex width, preserves grouped virtualization, and keeps hidden column filters active', async () => {
    const cappedLayout = buildViewColumnLayout<RowItem>([
      { key: 'a', title: 'A', dataIndex: 'name', width: 100, flexGrow: 1 },
      { key: 'b', title: 'B', dataIndex: 'region', width: 100, maxWidth: 100, flexGrow: 1 },
    ])
    expect(computeEffectiveColumnWidths(cappedLayout.leafColumns, new Map(), 400)).toEqual([300, 100])

    const groupedFixedLayout = buildViewColumnLayout<RowItem>(
      [
        {
          key: 'grp',
          title: '固定分组',
          fixed: 'left',
          children: [
            { key: 'c1', title: '子列1', dataIndex: 'region', width: 100 },
            { key: 'c2', title: '子列2', dataIndex: 'name', width: 100 },
          ],
        },
      ],
      { stickyOverrides: new Map([['c2', null]]) },
    )
    expect(groupedFixedLayout.leafColumns.find((c) => c.key === 'c1')?.fixed).toBe('left')
    expect(groupedFixedLayout.leafColumns.find((c) => c.key === 'c2')?.fixed).toBeUndefined()

    const wideGroups: ViewColumn<Record<string, any>>[] = Array.from({ length: 100 }, (_, g) => ({
      key: `g-${g}`,
      title: `分组-${g}`,
      children: [
        { key: `c-${g}-1`, title: `列${g}-1`, dataIndex: `f_${g}_1`, width: 90 },
        { key: `c-${g}-2`, title: `列${g}-2`, dataIndex: `f_${g}_2`, width: 90 },
      ],
    }))
    const wideWrapper = mount(GridTableView<Record<string, any>>, {
      props: { columns: wideGroups, dataSource: [{ id: 1, f_0_1: 'v1' }], overColumnCount: 2 },
    })
    await measureGrid(wideWrapper, 600, 200)
    const row0Cells = wideWrapper.findAll('[data-vgrid-cell][data-row-index="0"]')
    expect(row0Cells.length).toBeGreaterThan(0)
    expect(row0Cells.length).toBeLessThan(25)

    const hideFilterWrapper = mount(GridTableView<RowItem>, {
      props: {
        columns: [
          {
            key: 'region',
            title: '区域',
            dataIndex: 'region',
            width: 110,
            sorter: true,
            filterType: 'text',
            defaultFilterValue: { type: 'text', operator: 'equals', value: '华东' },
          },
          { key: 'name', title: '客户', dataIndex: 'name', width: 140, sorter: true },
          { key: 'amount', title: '金额', dataIndex: 'amount', width: 120, sorter: true },
        ],
        dataSource: sampleData,
        sort: { enableMultiSort: false },
      },
    })
    await measureGrid(hideFilterWrapper)
    expect(hideFilterWrapper.text()).toContain('星辰科技')
    expect(hideFilterWrapper.text()).not.toContain('极光智能')

    ;(hideFilterWrapper.vm as unknown as TableViewExpose).setColumnHidden('region', true)
    await nextTick()
    expect(hideFilterWrapper.text()).toContain('星辰科技')
    expect(hideFilterWrapper.text()).not.toContain('极光智能')

    await hideFilterWrapper.find('[data-col-key="name"] .gtv-sort-trigger').trigger('click')
    await hideFilterWrapper.find('[data-col-key="amount"] .gtv-sort-trigger').trigger('click', { shiftKey: true })
    await nextTick()
    expect(hideFilterWrapper.findAll('.gtv-sort-priority')).toHaveLength(0)
  })

  it('skips non-selectable columns on copy, preserves native input copy, supports tree uid sort, merge custom renderer, and axis isolation', async () => {
    const copyCols: ViewColumn<RowItem>[] = [
      { key: 'region', title: '区域', dataIndex: 'region', width: 100, filterType: 'text' },
      { key: 'name', title: '客户', dataIndex: 'name', width: 120, enableSelectArea: false },
      { key: 'amount', title: '金额', dataIndex: 'amount', width: 100 },
    ]
    const copyWrapper = mount(GridTableView<RowItem>, {
      props: { columns: copyCols, dataSource: sampleData.slice(0, 2), enableSelectArea: true, enableCopy: true },
    })
    await measureGrid(copyWrapper)

    await copyWrapper.find('[data-vgrid-cell][data-row-index="0"][data-col-index="0"]').trigger('mousedown', { button: 0 })
    await copyWrapper.find('[data-vgrid-cell][data-row-index="1"][data-col-index="2"]').trigger('mouseenter', { buttons: 1 })
    window.dispatchEvent(new MouseEvent('mouseup'))
    await nextTick()

    expect(copyWrapper.find('[data-vgrid-cell][data-row-index="0"][data-col-index="1"]').classes()).not.toContain('gtv-area-selected')
    expect(await (copyWrapper.vm as unknown as TableViewExpose).copySelectedArea()).toBe('华东\t180\n华东\t320')

    await copyWrapper.find('[data-col-key="region"] .gtv-filter-trigger').trigger('click')
    await nextTick()
    const filterInputEl = copyWrapper.find('.gtv-filter-input').element as HTMLInputElement
    const setDataSpy = vi.fn()
    const copyEvent = new Event('copy', { bubbles: true, cancelable: true }) as ClipboardEvent
    Object.defineProperty(copyEvent, 'clipboardData', { value: { setData: setDataSpy } })
    filterInputEl.dispatchEvent(copyEvent)
    expect(setDataSpy).not.toHaveBeenCalled()
    expect(copyEvent.defaultPrevented).toBe(false)

    interface UidTreeRow {
      uid: string
      label: string
      children?: UidTreeRow[]
    }
    const uidTreeWrapper = mount(GridTableView<UidTreeRow>, {
      props: {
        columns: [{ key: 'label', title: '名称', dataIndex: 'label', width: 200, sorter: true, enabledExpand: true }],
        dataSource: [{ uid: 'p-z', label: 'Z-父节点', children: [{ uid: 'c-b', label: 'B-子节点' }, { uid: 'c-a', label: 'A-子节点' }] }],
        treeConfig: { getRowKey: (r) => r.uid, defaultExpandLevel: 0 },
      },
    })
    await measureGrid(uidTreeWrapper)
    await uidTreeWrapper.find('.gtv-tree-toggle-btn').trigger('click')
    await nextTick()
    await uidTreeWrapper.find('[data-col-key="label"] .gtv-sort-trigger').trigger('click')
    await nextTick()
    expect(
      [0, 1, 2].map((r) => uidTreeWrapper.find(`[data-vgrid-cell][data-row-index="${r}"][data-col-index="0"]`).text()),
    ).toEqual([expect.stringContaining('Z-父节点'), expect.stringContaining('A-子节点'), expect.stringContaining('B-子节点')])

    const CustomCell = defineComponent({
      props: { value: { type: [String, Number], default: '' } },
      setup(p) {
        return () => h('strong', { class: 'custom-comp-cell' }, `formatted(${p.value})`)
      },
    })
    const mergeCustomWrapper = mount(GridTableView<RowItem>, {
      props: {
        columns: [
          { key: 'region', title: '区域', dataIndex: 'region', width: 120, renderComponent: CustomCell },
          { key: 'name', title: '客户', dataIndex: 'name', width: 140 },
        ],
        dataSource: sampleData.slice(0, 3),
        mergeCells: [
          { rowIndex: 0, columnIndex: 0, rowSpan: 2, colSpan: 1 },
          { rowIndex: 0, columnIndex: 1, rowSpan: 2, colSpan: 1 },
        ],
      },
      slots: {
        bodyCell: ({ value }: { value: unknown }) => h('em', { class: 'slot-body-cell' }, `slot:${String(value)}`),
      },
    })
    await measureGrid(mergeCustomWrapper)
    const overlays = mergeCustomWrapper.findAll('[data-merge-overlay]')
    expect(overlays[0].find('.custom-comp-cell').text()).toBe('formatted(华东)')
    expect(overlays[1].find('.slot-body-cell').text()).toBe('slot:星辰科技')

    const rowHeightSpy = vi.fn(() => 38)
    const axisWrapper = mount(GridTableView<RowItem>, {
      props: {
        columns: [{ key: 'name', title: '客户', dataIndex: 'name', width: 140 }],
        dataSource: sampleData,
        rowHeight: rowHeightSpy,
      },
    })
    await measureGrid(axisWrapper)
    const callsBeforeFit = rowHeightSpy.mock.calls.length
    ;(axisWrapper.vm as unknown as TableViewExpose).autoColumnsSize()
    await nextTick()
    expect(rowHeightSpy.mock.calls.length).toBe(callsBeforeFit)
  })
})
