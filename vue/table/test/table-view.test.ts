import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it } from 'vitest'
import { nextTick } from 'vue'
import GridTableView, {
  type MergeCellsItem,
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
  children?: RowItem[]
}

const baseColumns: ViewColumn<RowItem>[] = [
  {
    key: 'region',
    title: '区域',
    dataIndex: 'region',
    width: 110,
    fixed: 'left',
    sorter: true,
    filterType: 'select',
    enabledExpand: true,
  },
  {
    key: 'name',
    title: '客户名称',
    dataIndex: 'name',
    width: 140,
    sorter: true,
    filterType: 'text',
  },
  {
    key: 'amount',
    title: '合同额',
    dataIndex: 'amount',
    width: 120,
    align: 'right',
    sorter: true,
    filterType: 'number',
  },
]

const sampleData: RowItem[] = [
  { id: 101, region: '华东', name: '星辰科技', amount: 180 },
  { id: 102, region: '华东', name: '云海数据', amount: 320 },
  { id: 103, region: '华北', name: '极光智能', amount: 260 },
  { id: 104, region: '华南', name: '深蓝软件', amount: 95 },
]

describe('@grid-table-vue/view core interactions', () => {
  it('supports area selection drag, whole-column click, TSV copy, and keyboard Shift+Arrow navigation', async () => {
    const wrapper = mount(GridTableView<RowItem>, {
      props: {
        columns: baseColumns,
        dataSource: sampleData,
        enableSelectArea: true,
        enableCopy: true,
        enableKeyboard: true,
        rowSelection: {},
      },
    })

    await measureGrid(wrapper)

    const firstRowCheck = wrapper.find('[data-row-index="0"][data-col-index="0"] input')
    await firstRowCheck.trigger('click')
    await nextTick()
    expect(wrapper.emitted('selectionChange')?.[0]?.[0]).toEqual([101])

    const startCell = wrapper.find('[data-vgrid-cell][data-row-index="0"][data-col-index="2"]')
    const endCell = wrapper.find('[data-vgrid-cell][data-row-index="1"][data-col-index="3"]')
    await startCell.trigger('mousedown', { button: 0 })
    await endCell.trigger('mouseenter', { buttons: 1 })
    window.dispatchEvent(new MouseEvent('mouseup'))
    await nextTick()

    const exposed = wrapper.vm as unknown as TableViewExpose
    expect(exposed.getSelectedArea()).toEqual({
      rowStartIndex: 0,
      rowEndIndex: 1,
      columnStartIndex: 2,
      columnEndIndex: 3,
      includeHeader: false,
    })

    const copiedText = await exposed.copySelectedArea()
    expect(copiedText).toBe('星辰科技\t180\n云海数据\t320')
    expect(wrapper.find('.gtv-copy-top').exists()).toBe(true)

    await wrapper.find('.gtv-wrapper').trigger('keydown', { key: 'ArrowDown', shiftKey: true })
    await nextTick()
    expect(exposed.getFocusPosition()).toEqual({ rowIndex: 1, columnIndex: 2, region: 'tbody' })
    expect(exposed.getSelectedArea()?.rowEndIndex).toBe(1)

    await wrapper.find('.gtv-wrapper').trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(exposed.getSelectedArea()).toBeNull()
    expect(exposed.getFocusPosition()).toBeNull()

    await wrapper.find('[data-col-key="amount"]').trigger('click')
    await nextTick()
    expect(exposed.getSelectedArea()).toEqual({
      rowStartIndex: 0,
      rowEndIndex: 3,
      columnStartIndex: 3,
      columnEndIndex: 3,
      includeHeader: true,
    })
  })

  it('supports multi-column sorting, filter popover, context menu hide, and prevents hiding the last business column', async () => {
    const wrapper = mount(GridTableView<RowItem>, {
      props: {
        columns: baseColumns,
        dataSource: sampleData,
        enableHeadContextMenu: true,
        sort: { enableMultiSort: true },
      },
    })

    await measureGrid(wrapper)

    await wrapper.find('[data-col-key="region"] .gtv-sort-trigger').trigger('click')
    await wrapper.find('[data-col-key="amount"] .gtv-sort-trigger').trigger('click', { shiftKey: true })
    await wrapper.find('[data-col-key="amount"] .gtv-sort-trigger').trigger('click', { shiftKey: true })
    await nextTick()
    expect(wrapper.findAll('.gtv-sort-priority').map((el) => el.text())).toEqual(['1', '2'])

    await wrapper.find('[data-col-key="name"] .gtv-filter-trigger').trigger('click')
    await nextTick()
    await wrapper.find('.gtv-filter-input').setValue('云海')
    await wrapper.find('.gtv-filter-btn-apply').trigger('click')
    await nextTick()
    expect(wrapper.text()).toContain('云海数据')
    expect(wrapper.text()).not.toContain('极光智能')

    // 隐藏 amount 和 name，仅剩最后 1 个业务列 region
    await wrapper.find('[data-col-key="amount"]').trigger('contextmenu', { clientX: 200, clientY: 20 })
    await nextTick()
    await wrapper.findAll('.gtv-context-menu-item').find((i) => i.text().includes('隐藏当前列'))!.trigger('click')
    await nextTick()
    expect(wrapper.find('[data-col-key="amount"]').exists()).toBe(false)

    await wrapper.find('[data-col-key="name"]').trigger('contextmenu', { clientX: 120, clientY: 20 })
    await nextTick()
    await wrapper.findAll('.gtv-context-menu-item').find((i) => i.text().includes('隐藏当前列'))!.trigger('click')
    await nextTick()

    // P2 回归：只剩最后一个业务列时右键菜单禁用“隐藏当前列”，避免用户丢失恢复入口
    await wrapper.find('[data-col-key="region"]').trigger('contextmenu', { clientX: 80, clientY: 20 })
    await nextTick()
    const lastHideItem = wrapper
      .findAll('.gtv-context-menu-item')
      .find((i) => i.text().includes('隐藏当前列'))!
    expect(lastHideItem.attributes('aria-disabled')).toBe('true')
    await lastHideItem.trigger('click')
    await nextTick()
    expect(wrapper.find('[data-col-key="region"]').exists()).toBe(true)

    const exposed = wrapper.vm as unknown as TableViewExpose
    exposed.showAllHiddenColumns()
    await nextTick()
    expect(wrapper.find('[data-col-key="amount"]').exists()).toBe(true)
  })

  it('renders merge cells as dedicated overlay layer and supports tree table expand/collapse', async () => {
    const merges: MergeCellsItem[] = [{ rowIndex: 0, columnIndex: 0, rowSpan: 2, colSpan: 1 }]
    const mergeWrapper = mount(GridTableView<RowItem>, {
      props: { columns: baseColumns, dataSource: sampleData, mergeCells: merges, rowHeight: 40 },
    })
    await measureGrid(mergeWrapper)

    const overlays = mergeWrapper.findAll('[data-merge-overlay]')
    expect(overlays).toHaveLength(1)
    expect(overlays[0].attributes('style')).toContain('height: 80px')
    expect(
      mergeWrapper.findAll('[data-vgrid-cell]:not([data-merge-overlay])[data-row-index="1"][data-col-index="0"]'),
    ).toHaveLength(0)

    const treeWrapper = mount(GridTableView<RowItem>, {
      props: {
        columns: baseColumns,
        dataSource: [
          {
            id: 1,
            region: '中国区',
            name: '总集团',
            amount: 1000,
            children: [{ id: 2, region: '华东分部', name: '上海中心', amount: 600 }],
          },
        ],
        treeConfig: { defaultExpandLevel: 0 },
      },
    })
    await measureGrid(treeWrapper)
    expect(treeWrapper.text()).toContain('中国区')
    expect(treeWrapper.text()).not.toContain('华东分部')

    await treeWrapper.find('.gtv-tree-toggle-btn').trigger('click')
    await nextTick()
    expect(treeWrapper.text()).toContain('华东分部')
  })
})
