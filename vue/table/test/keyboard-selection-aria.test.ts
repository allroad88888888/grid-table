import { createStore } from '@einfach/core'
import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import GridTableView, { type TableViewExpose, type ViewColumn } from '../src'
import { useAreaSelected } from '../src/plugins/areaSelected/useAreaSelected'
import { useKeyboard } from '../src/plugins/keyboard/useKeyboard'
import { createPasteEvent, installMockResizeObserver, measureGrid } from './testHelpers'

beforeAll(installMockResizeObserver)

describe('@grid-table-vue/view keyboard navigation, area selection, ARIA, and overlays', () => {
  it('clamps focus and selection when rows/columns shrink and preserves scrollLeft when navigating vertically in fixed columns', async () => {
    const rows = ref(Array.from({ length: 20 }, (_, i) => ({ id: i + 1, l: `L${i}`, c1: `C1-${i}`, c2: `C2-${i}`, r: `R${i}` })))
    const cols: ViewColumn<any>[] = [
      { key: 'l', title: '左固定', dataIndex: 'l', width: 100, fixed: 'left' },
      { key: 'c1', title: '列1', dataIndex: 'c1', width: 140 },
      { key: 'c2', title: '列2', dataIndex: 'c2', width: 140 },
      { key: 'r', title: '右固定', dataIndex: 'r', width: 100, fixed: 'right' },
    ]
    const wrapper = mount(GridTableView, {
      props: {
        columns: cols,
        dataSource: rows.value,
        enableKeyboard: true,
        enableSelectArea: true,
      },
    })
    await measureGrid(wrapper, 300, 240)
    const expose = wrapper.vm as unknown as TableViewExpose<any>
    const tableEl = wrapper.find('[data-vgrid-table]').element as HTMLDivElement
    Object.defineProperty(tableEl, 'scrollWidth', { configurable: true, value: 480 })

    // 1. 横向滚动后，在左固定列按 ArrowDown 不应把 scrollLeft 重置回 0
    await wrapper.find('[data-row-index="0"][data-col-index="0"]').trigger('mousedown', { button: 0 })
    window.dispatchEvent(new MouseEvent('mouseup'))
    tableEl.scrollLeft = 120
    await wrapper.trigger('keydown', { key: 'ArrowDown' })
    expect(tableEl.scrollLeft).toBe(120)

    // 非固定列 scrollToColumn 仍正确避让左固定列宽度
    expose.scrollToColumn('c1')
    expect(tableEl.scrollLeft).toBe(0)

    // 2. 选区跨 0..5 行，缩减至 2 行时应钳制到 0..1；焦点在尾行时缩减则清掉越界选区并钳制焦点到有效行
    await wrapper.find('[data-row-index="0"][data-col-index="1"]').trigger('mousedown', { button: 0 })
    await wrapper.find('[data-row-index="5"][data-col-index="1"]').trigger('mouseenter', { buttons: 1 })
    window.dispatchEvent(new MouseEvent('mouseup'))
    rows.value = rows.value.slice(0, 4)
    await wrapper.setProps({ dataSource: rows.value })
    await nextTick()
    expect(expose.getSelectedArea()?.rowEndIndex).toBe(3)

    await wrapper.trigger('keydown', { key: 'End', ctrlKey: true })
    expect(expose.getFocusPosition()?.rowIndex).toBe(3)
    rows.value = rows.value.slice(0, 2)
    await wrapper.setProps({ dataSource: rows.value })
    await nextTick()
    expect(expose.getFocusPosition()?.rowIndex).toBe(1)
    expect(expose.getSelectedArea()).toBeNull()
    await wrapper.trigger('keydown', { key: 'ArrowLeft' })
    expect(expose.getFocusPosition()?.rowIndex).toBe(1)
    expect(expose.getSelectedArea()?.rowStartIndex).toBe(1)
  })

  it('clamps upward auto-scroll drag hit-test below sticky header height', async () => {
    const store = createStore()
    const container = document.createElement('div')
    const hitCell = document.createElement('div')
    hitCell.setAttribute('data-vgrid-cell', '')
    hitCell.dataset.rowIndex = '0'
    hitCell.dataset.colIndex = '1'
    container.appendChild(hitCell)
    document.body.appendChild(container)
    vi.spyOn(container, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 100, right: 400, bottom: 300, width: 400, height: 200, x: 0, y: 100, toJSON: () => {},
    } as DOMRect)

    let rafCb: FrameRequestCallback | null = null
    const rafSpy = vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((cb) => {
      rafCb = cb
      return 1
    })
    const cancelSpy = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation(() => {})
    const hitSpy = vi.fn(() => hitCell)
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: hitSpy })

    const area = useAreaSelected(store, {
      enabled: true,
      rowCount: 10,
      columnCount: 4,
      getScrollContainer: () => container,
      getHeaderHeight: () => 40,
    })

    area.startCellSelection(5, 1, new MouseEvent('mousedown', { button: 0, clientX: 80, clientY: 220 }))
    window.dispatchEvent(new MouseEvent('mousemove', { clientX: 80, clientY: 60 }))
    ;(rafCb as FrameRequestCallback | null)?.(16)

    // tbodyTop = 100 + 40 = 140，命中点 Y 必须 >= 142（避开 sticky 表头）
    expect(hitSpy).toHaveBeenCalled()
    const calledY = (hitSpy.mock.calls[0] as unknown as [number, number])[1]
    expect(calledY).toBeGreaterThanOrEqual(142)
    expect(area.selectedArea.value?.rowStartIndex).toBe(0)

    window.dispatchEvent(new MouseEvent('mouseup'))
    rafSpy.mockRestore()
    cancelSpy.mockRestore()
    container.remove()
  })

  it('syncs ARIA role=row & activedescendant, ignores Enter on header buttons, clamps FilterPopover in short tables, and clears selection on non-selectable click or disable', async () => {
    const rows = ref([
      { id: 1, code: 'L1', a: 'A1', b: 'B1' },
      { id: 2, code: 'L2', a: 'A2', b: 'B2' },
    ])
    const cols: ViewColumn<any>[] = [
      { key: 'code', title: '编号', dataIndex: 'code', width: 90, enableSelectArea: false, sorter: true },
      { key: 'a', title: 'A', dataIndex: 'a', width: 120, filterType: 'select' },
      { key: 'b', title: 'B', dataIndex: 'b', width: 120 },
    ]
    const wrapper = mount(GridTableView, {
      props: {
        columns: cols,
        dataSource: rows.value,
        enableEdit: true,
        enablePaste: true,
        enableSelectArea: true,
        enableKeyboard: true,
        enableAria: true,
        'onUpdate:dataSource': (next: any[]) => {
          rows.value = next
          void wrapper.setProps({ dataSource: next })
        },
      },
    })
    await measureGrid(wrapper, 340, 140)
    const expose = wrapper.vm as unknown as TableViewExpose<any>

    // ARIA role="grid"、role="row" 与 aria-activedescendant
    expect(wrapper.find('[data-vgrid-table]').attributes('role')).toBe('grid')
    expect(wrapper.find('[role="row"] [role="columnheader"]').exists()).toBe(true)
    expect(wrapper.find('[role="row"] [role="gridcell"]').exists()).toBe(true)

    // Tab 提交移动到 B 列后，aria-activedescendant 指向 B 列，Shift+ArrowLeft 选区锚点同步更新
    await wrapper.find('[data-row-index="0"][data-col-index="1"]').trigger('mousedown', { button: 0 })
    window.dispatchEvent(new MouseEvent('mouseup'))
    expose.startEdit(0, 1)
    expose.commitEdit('A1-next', 'right')
    await nextTick()
    const activeId = wrapper.find('[data-vgrid-table]').attributes('aria-activedescendant')
    expect(activeId).toBeTruthy()
    expect(wrapper.find(`#${activeId}`).attributes('data-col-index')).toBe('2')

    // 排序按钮上按 Enter 不得劫持为单元格编辑
    await wrapper.find('.gtv-sort-trigger').trigger('keydown', { key: 'Enter' })
    expect(expose.getEditingCell()).toBeNull()

    // 点击禁选列清空旧选区；停用 enableSelectArea 也清空旧选区并支持无键盘点击粘贴
    await wrapper.find('[data-row-index="0"][data-col-index="0"]').trigger('mousedown', { button: 0 })
    expect(expose.getSelectedArea()).toBeNull()
    await wrapper.find('[data-row-index="0"][data-col-index="1"]').trigger('mousedown', { button: 0 })
    window.dispatchEvent(new MouseEvent('mouseup'))
    await wrapper.setProps({ enableSelectArea: false, enableKeyboard: false })
    expect(expose.getSelectedArea()).toBeNull()
    await wrapper.find('[data-row-index="1"][data-col-index="2"]').trigger('mousedown', { button: 0 })
    wrapper.element.dispatchEvent(createPasteEvent({ 'text/plain': 'NO_KB_PASTE' }))
    await nextTick()
    expect(rows.value[1].b).toBe('NO_KB_PASTE')

    // 矮表格筛选弹层钳位在容器内部
    vi.spyOn(wrapper.element, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, right: 340, bottom: 140, width: 340, height: 140, x: 0, y: 0, toJSON: () => {},
    } as DOMRect)
    const filterBtn = wrapper.find('.gtv-filter-trigger')
    vi.spyOn(filterBtn.element, 'getBoundingClientRect').mockReturnValue({
      left: 140, top: 8, right: 160, bottom: 30, width: 20, height: 22, x: 140, y: 8, toJSON: () => {},
    } as DOMRect)
    await filterBtn.trigger('click')
    await nextTick()
    const popEl = wrapper.find('.gtv-filter-popover').element as HTMLElement
    expect(Number.parseFloat(popEl.style.top) + Number.parseFloat(popEl.style.maxHeight)).toBeLessThanOrEqual(140)

    // 独立 useKeyboard 直接传回调不会被无参执行
    const kbStore = createStore()
    const handler = vi.fn((ev: KeyboardEvent) => (ev.key === 'x' ? ({ type: 'navigate', direction: 'right' } as const) : null))
    const kb = useKeyboard(kbStore, { enabled: true, rowCount: 2, columnCount: 2, theadRowCount: 1, keyboardHandler: handler })
    kb.handleKeyDown(new KeyboardEvent('keydown', { key: 'x' }))
    expect(handler).toHaveBeenCalledTimes(1)
    expect(handler.mock.calls[0][0]).toBeInstanceOf(KeyboardEvent)
  })
})
