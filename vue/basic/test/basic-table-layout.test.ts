import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { h, nextTick, ref } from 'vue'
import GridTable, {
  buildColumnLayout,
  computeEffectiveColumnWidths,
  type GridColumn,
  type GridTableExpose,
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

describe('@grid-table-vue/basic scroll, dynamic rowHeight, hover, and virtualization', () => {
  it('resolves numeric rowKey in scrollToRow to sorted index and updates dynamic rowHeight after sort', async () => {
    const rows: DemoRow[] = Array.from({ length: 20 }, (_, i) => ({
      id: i + 1,
      name: `R-${i + 1}`,
      metrics: { q1: i + 1 === 2 ? 9999 : i * 10, q2: i },
      status: 'ok',
    }))
    const wrapper = mount(GridTable<DemoRow>, {
      props: { columns: sampleColumns, dataSource: rows, rowHeight: 40, headerRowHeight: 40 },
    })

    const tableEl = wrapper.find('[role="table"]').element as HTMLDivElement
    Object.defineProperty(tableEl, 'clientWidth', { configurable: true, value: 800 })
    Object.defineProperty(tableEl, 'clientHeight', { configurable: true, value: 200 })
    const scrollSpy = vi.fn()
    tableEl.scrollTo = scrollSpy
    window.dispatchEvent(new Event('resize'))
    await wrapper.setProps({ bordered: true })
    await nextTick()

    await wrapper.find('[data-col-key="q1"]').trigger('click')
    await nextTick()

    const vm = wrapper.vm as unknown as GridTableExpose
    vm.scrollToRow(2, { logicalPosition: 'start' })
    expect(scrollSpy).toHaveBeenLastCalledWith(expect.objectContaining({ top: 19 * 40 }))

    tableEl.scrollTop = 500
    vm.scrollToRow(0, { logicalPosition: 'start' })
    expect(scrollSpy).toHaveBeenLastCalledWith(expect.objectContaining({ top: 0 }))

    const dynRows: DemoRow[] = [
      { id: 1, name: 'Tall', metrics: { q1: 300, q2: 1 }, status: 'ok' },
      { id: 2, name: 'Small', metrics: { q1: 100, q2: 2 }, status: 'ok' },
      { id: 3, name: 'Medium', metrics: { q1: 200, q2: 3 }, status: 'ok' },
    ]
    const dynWrapper = mount(GridTable<DemoRow>, {
      props: {
        columns: sampleColumns,
        dataSource: dynRows,
        rowHeight: (rec: DemoRow) => (rec.id === 1 ? 80 : rec.id === 2 ? 32 : 56),
      },
    })
    const dynEl = dynWrapper.find('[role="table"]').element as HTMLDivElement
    Object.defineProperty(dynEl, 'clientWidth', { configurable: true, value: 800 })
    Object.defineProperty(dynEl, 'clientHeight', { configurable: true, value: 400 })
    window.dispatchEvent(new Event('resize'))
    await dynWrapper.setProps({ striped: false })
    await nextTick()

    const tbody = dynWrapper.find('[data-vgrid-tbody]').element as HTMLDivElement
    expect(tbody.style.gridTemplateRows).toBe('80px 32px 56px')
    await dynWrapper.find('[data-col-key="q1"]').trigger('click')
    await nextTick()
    expect(tbody.style.gridTemplateRows).toBe('32px 56px 80px')
  })

  it('toggles .gt-row-hovered via DOM without re-rendering slots', async () => {
    const rows: DemoRow[] = [
      { id: 1, name: 'A', metrics: { q1: 10, q2: 20 }, status: 'ok' },
      { id: 2, name: 'B', metrics: { q1: 30, q2: 40 }, status: 'warn' },
    ]
    const statusRenderSpy = vi.fn(({ value }: { value: string }) => h('span', value))
    const wrapper = mount(GridTable<DemoRow>, {
      props: { columns: sampleColumns, dataSource: rows, hoverHighlight: true },
      slots: { status: statusRenderSpy },
    })

    const tableEl = wrapper.find('[role="table"]').element as HTMLDivElement
    Object.defineProperty(tableEl, 'clientWidth', { configurable: true, value: 800 })
    Object.defineProperty(tableEl, 'clientHeight', { configurable: true, value: 300 })
    window.dispatchEvent(new Event('resize'))
    await wrapper.setProps({ bordered: true })
    await nextTick()

    const initialRenderCount = statusRenderSpy.mock.calls.length
    const row0Cells = wrapper.findAll('[data-vgrid-cell][data-row-index="0"]')
    const row1Cells = wrapper.findAll('[data-vgrid-cell][data-row-index="1"]')

    await row0Cells[0].trigger('mousemove')
    expect(row0Cells.every((c) => c.element.classList.contains('gt-row-hovered'))).toBe(true)
    expect(statusRenderSpy.mock.calls.length).toBe(initialRenderCount)

    await row1Cells[0].trigger('mousemove')
    expect(row0Cells.every((c) => !c.element.classList.contains('gt-row-hovered'))).toBe(true)
    expect(row1Cells.every((c) => c.element.classList.contains('gt-row-hovered'))).toBe(true)

    await wrapper.find('.gt-basic-wrapper').trigger('mouseleave')
    expect(row1Cells.every((c) => !c.element.classList.contains('gt-row-hovered'))).toBe(true)
  })

  it('keeps horizontal virtualization effective with 100 grouped headers, redistributes capped flex space, and updates checkbox disabled/type state', async () => {
    const flexLayout = buildColumnLayout<DemoRow>([
      { key: 'a', title: 'A', dataIndex: 'name', width: 100, flexGrow: 1 },
      { key: 'b', title: 'B', dataIndex: 'status', width: 100, maxWidth: 100, flexGrow: 1 },
    ])
    expect(computeEffectiveColumnWidths(flexLayout.leafColumns, new Map(), 400)).toEqual([300, 100])

    const cappedFracLayout = buildColumnLayout<DemoRow>([
      { key: 'a', title: 'A', dataIndex: 'name', width: 120, maxWidth: 100.5, flexGrow: 1 },
      { key: 'b', title: 'B', dataIndex: 'status', width: 100, flexGrow: 1 },
    ])
    expect(computeEffectiveColumnWidths(cappedFracLayout.leafColumns, new Map(), 201)).toEqual([100.5, 100.5])

    const wideGroups: GridColumn<Record<string, any>>[] = Array.from({ length: 100 }, (_, g) => ({
      key: `g-${g}`,
      title: `分组-${g}`,
      children: [
        { key: `c-${g}-1`, title: `列${g}-1`, dataIndex: `f_${g}_1`, width: 90 },
        { key: `c-${g}-2`, title: `列${g}-2`, dataIndex: `f_${g}_2`, width: 90 },
      ],
    }))
    const wideWrapper = mount(GridTable<Record<string, any>>, {
      props: { columns: wideGroups, dataSource: [{ id: 1, f_0_1: 'v1' }], overColumnCount: 2 },
    })
    const wideTableEl = wideWrapper.find('[role="table"]').element as HTMLDivElement
    Object.defineProperty(wideTableEl, 'clientWidth', { configurable: true, value: 600 })
    Object.defineProperty(wideTableEl, 'clientHeight', { configurable: true, value: 200 })
    window.dispatchEvent(new Event('resize'))
    await wideWrapper.setProps({ striped: true })
    await nextTick()
    expect(wideWrapper.findAll('[data-vgrid-cell][data-row-index="0"]').length).toBeLessThan(25)

    const disabledId = ref<number>(-1)
    const cbWrapper = mount(GridTable<DemoRow>, {
      props: {
        columns: sampleColumns,
        dataSource: [
          { id: 1, name: 'A', metrics: { q1: 1, q2: 1 }, status: 'ok' },
          { id: 2, name: 'B', metrics: { q1: 2, q2: 2 }, status: 'ok' },
        ],
        rowSelection: { getCheckboxProps: (r) => ({ disabled: r.id === disabledId.value }) },
      },
    })
    const cbTableEl = cbWrapper.find('[role="table"]').element as HTMLDivElement
    Object.defineProperty(cbTableEl, 'clientWidth', { configurable: true, value: 800 })
    Object.defineProperty(cbTableEl, 'clientHeight', { configurable: true, value: 200 })
    window.dispatchEvent(new Event('resize'))
    await cbWrapper.setProps({ bordered: true })
    await nextTick()

    const getRow0Cb = () =>
      cbWrapper.find('[data-vgrid-cell][data-row-index="0"][data-col-index="0"] input').element as HTMLInputElement
    expect(getRow0Cb().disabled).toBe(false)

    disabledId.value = 1
    await cbWrapper.setProps({ rowSelection: { getCheckboxProps: (r) => ({ disabled: r.id === disabledId.value }) } })
    await nextTick()
    expect(getRow0Cb().disabled).toBe(true)

    await cbWrapper.setProps({ rowSelection: { type: 'radio', getCheckboxProps: (r) => ({ disabled: r.id === disabledId.value }) } })
    await nextTick()
    expect(getRow0Cb().type).toBe('radio')
  })
})
