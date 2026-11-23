import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it } from 'vitest'
import { h, nextTick, ref } from 'vue'
import GridTable, {
  buildColumnLayout,
  computeEffectiveColumnWidths,
  computeStickyColumnsMeta,
  createAtomFamilyEntity,
  sortRecords,
  type GridColumn,
} from '../src'

beforeAll(() => {
  class MockResizeObserver {
    private cb: ResizeObserverCallback
    constructor(cb: ResizeObserverCallback) {
      this.cb = cb
    }
    observe() {
      this.cb([], this as unknown as ResizeObserver)
    }
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver
})

interface DemoRow {
  id: number
  name: string
  metrics: { q1: number; q2: number }
  status: string
}

const sampleColumns: GridColumn<DemoRow>[] = [
  { key: 'name', title: '姓名', dataIndex: 'name', width: 120, fixed: 'left' },
  {
    key: 'perf',
    title: '季度业绩汇总',
    children: [
      { key: 'q1', title: 'Q1 营收', dataIndex: ['metrics', 'q1'], width: 110, sorter: true },
      { key: 'q2', title: 'Q2 营收', dataIndex: ['metrics', 'q2'], width: 110, sorter: true },
    ],
  },
  { key: 'status', title: '状态', dataIndex: 'status', width: 100, slotName: 'status', fixed: 'right' },
]

describe('@grid-table-vue/basic', () => {
  it('builds multi-level header spans, sticky offsets, flex widths, and O(N) sorting', () => {
    const layout = buildColumnLayout(sampleColumns)
    expect(layout.maxDepth).toBe(2)
    expect(layout.leafColumns.map((c) => c.key)).toEqual(['name', 'q1', 'q2', 'status'])

    // 第一层表头：name (rowSpan=2, colSpan=1), perf (rowSpan=1, colSpan=2), status (rowSpan=2, colSpan=1)
    expect(layout.headerRows[0].map((h) => [h.key, h.rowSpan, h.colSpan])).toEqual([
      ['name', 2, 1],
      ['group_0_perf_1', 1, 2],
      ['status', 2, 1],
    ])
    // 第二层表头：q1, q2
    expect(layout.headerRows[1].map((h) => [h.key, h.rowSpan, h.colSpan])).toEqual([
      ['q1', 1, 1],
      ['q2', 1, 1],
    ])

    // 验证剩余宽度按 flexGrow 精确填满容器且无像素缝隙
    const widths = computeEffectiveColumnWidths(layout.leafColumns, new Map(), 600)
    expect(widths.reduce((a, b) => a + b, 0)).toBe(600)

    const sticky = computeStickyColumnsMeta(layout.leafColumns, [120, 140, 140, 100])
    expect(sticky.leftOffsets.get(0)).toBe(0)
    expect(sticky.rightOffsets.get(3)).toBe(0)
    expect(sticky.stayIndices).toEqual([0, 3])

    // 验证嵌套路径排序
    const rows: DemoRow[] = [
      { id: 1, name: 'A', metrics: { q1: 300, q2: 100 }, status: 'active' },
      { id: 2, name: 'B', metrics: { q1: 100, q2: 200 }, status: 'pending' },
      { id: 3, name: 'C', metrics: { q1: 200, q2: 150 }, status: 'active' },
    ]
    const asc = sortRecords(rows, layout.leafColumns[1], 'asc')
    expect(asc.map((r) => r.id)).toEqual([2, 3, 1])

    // 验证 createAtomFamilyEntity 缓存与清理
    const entity = createAtomFamilyEntity()
    const fam = entity.createAtomFamily<number>({ debuggerKey: 'test', defaultValue: 42 })
    expect(fam('k1')).toBe(fam('k1'))
    entity.clear()
    expect(fam.has('k1')).toBe(false)
  })

  it('renders declarative GridTable with multi-headers, rowSelection, sorting, named slots, and column drag resize', async () => {
    const rows: DemoRow[] = Array.from({ length: 200 }, (_, i) => ({
      id: i + 1,
      name: `员工-${i + 1}`,
      metrics: { q1: (200 - i) * 10, q2: i * 15 },
      status: i % 2 === 0 ? '正常' : '预警',
    }))

    const selectedKeys = ref<(string | number)[]>([])

    const wrapper = mount(GridTable<DemoRow>, {
      props: {
        columns: sampleColumns,
        dataSource: rows,
        rowNumber: true,
        rowSelection: {},
        selectedRowKeys: selectedKeys.value,
        'onUpdate:selectedRowKeys': (keys) => {
          selectedKeys.value = keys
          void wrapper.setProps({ selectedRowKeys: keys })
        },
      },
      slots: {
        status: ({ value }: { value: string }) => h('span', { class: 'custom-status-tag' }, `【${value}】`),
      },
    })

    const tableEl = wrapper.find('[role="table"]').element as HTMLDivElement
    Object.defineProperty(tableEl, 'clientWidth', { configurable: true, value: 800 })
    Object.defineProperty(tableEl, 'clientHeight', { configurable: true, value: 320 })
    window.dispatchEvent(new Event('resize'))
    // 触发一次 resize 测量
    await wrapper.setProps({ striped: true })
    await nextTick()

    // 验证多级分组表头渲染
    expect(wrapper.text()).toContain('季度业绩汇总')
    expect(wrapper.text()).toContain('Q1 营收')

    // 点击 Q1 营收表头触发升序排序（最小的是 id=200，q1=10）
    await wrapper.find('[data-col-key="q1"]').trigger('click')
    await nextTick()
    expect(wrapper.text()).toContain('员工-200')
    expect(wrapper.find('.custom-status-tag').exists()).toBe(true)

    // 点击表头全选复选框选中全部 200 行
    await wrapper.find('.gt-head-cell .gt-checkbox').trigger('click')
    await nextTick()
    expect(selectedKeys.value).toHaveLength(200)

    // 模拟拖拽调整 name 列宽
    const nameHeader = wrapper.find('[data-col-key="name"]')
    const resizeHandle = nameHeader.find('.gt-resize-handle')
    expect(resizeHandle.exists()).toBe(true)
    await resizeHandle.trigger('mousedown', { clientX: 150 })
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 230 }))
    window.dispatchEvent(new MouseEvent('mouseup', { clientX: 230 }))
    await nextTick()
    expect(wrapper.emitted('columnResize')?.[0]?.[0]).toBe('name')
  })
})
