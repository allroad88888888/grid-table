import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import GridTableView, {
  type BatchCellChangePayload,
  type TableViewExpose,
  type ViewColumn,
} from '../src'
import {
  editableSheetColumns,
  installMockResizeObserver,
  makeSheetRows,
  measureGrid,
  type SheetRow,
} from './testHelpers'

beforeAll(installMockResizeObserver)

describe('@grid-table-vue/view inline editing & IME safety', () => {
  it('supports dblclick/F2/Enter/Tab/Escape/blur lifecycle, validation, and immutable updates', async () => {
    const rows = ref<SheetRow[]>(makeSheetRows())
    const originalFirstRow = rows.value[0]
    const batchEvents: BatchCellChangePayload<SheetRow>[] = []

    const Host = defineComponent({
      setup() {
        const tableRef = ref<TableViewExpose<SheetRow> | null>(null)
        return { rows, tableRef, batchEvents }
      },
      render() {
        return h(GridTableView<SheetRow>, {
          ref: 'tableRef',
          columns: editableSheetColumns,
          dataSource: this.rows,
          'onUpdate:dataSource': (next: SheetRow[]) => {
            this.rows = next
          },
          onBatchCellChange: (p: BatchCellChangePayload<SheetRow>) => this.batchEvents.push(p),
          enableEdit: true,
          enableKeyboard: true,
          enableRowNumber: true,
        })
      },
    })

    const wrapper = mount(Host)
    await measureGrid(wrapper)
    const exposed = wrapper.vm.tableRef as TableViewExpose<SheetRow>

    // 系统序号列 / 只读列 / 动态锁定行不可进入编辑
    await wrapper.find('[data-vgrid-cell][data-row-index="0"][data-col-index="0"]').trigger('dblclick')
    await wrapper.find('[data-vgrid-cell][data-row-index="0"][data-col-index="1"]').trigger('dblclick')
    await wrapper.find('[data-vgrid-cell][data-row-index="2"][data-col-index="2"]').trigger('dblclick')
    expect(wrapper.find('[data-gtv-inline-editor]').exists()).toBe(false)

    // 双击编辑 + Enter 提交并下移焦点
    await wrapper.find('[data-vgrid-cell][data-row-index="0"][data-col-index="2"]').trigger('dblclick')
    await nextTick()
    const input = wrapper.find('[data-gtv-inline-editor]')
    await input.setValue('未来科技')
    await input.trigger('keydown', { key: 'Enter' })
    await nextTick()

    expect(rows.value[0].name).toBe('未来科技')
    expect(originalFirstRow.name).toBe('星辰科技')
    expect(exposed.getFocusPosition()).toEqual({ rowIndex: 1, columnIndex: 2, region: 'tbody' })
    expect(batchEvents[0]?.source).toBe('edit')

    // F2 进入编辑 + Escape 取消
    await wrapper.find('.gtv-wrapper').trigger('keydown', { key: 'F2' })
    await nextTick()
    await wrapper.find('[data-gtv-inline-editor]').setValue('被取消')
    await wrapper.find('[data-gtv-inline-editor]').trigger('keydown', { key: 'Escape' })
    await nextTick()
    expect(rows.value[1].name).toBe('云海数据')

    // 校验拦截负数后修正并以 Shift+Tab 左移
    exposed.startEdit(0, 3)
    await nextTick()
    const amtInput = wrapper.find('[data-gtv-inline-editor]')
    await amtInput.setValue('-50')
    await amtInput.trigger('keydown', { key: 'Enter' })
    await nextTick()
    expect(wrapper.find('[data-gtv-inline-editor]').attributes('aria-invalid')).toBe('true')
    expect(rows.value[0].amount).toBe(100)

    await amtInput.setValue('450')
    await amtInput.trigger('keydown', { key: 'Tab', shiftKey: true })
    await nextTick()
    expect(rows.value[0].amount).toBe(450)
    expect(exposed.getFocusPosition()).toEqual({ rowIndex: 0, columnIndex: 2, region: 'tbody' })

    // 失焦提交
    exposed.startEdit(1, 2)
    await nextTick()
    await wrapper.find('[data-gtv-inline-editor]').setValue('云海集团')
    await wrapper.find('[data-gtv-inline-editor]').trigger('blur')
    await nextTick()
    expect(rows.value[1].name).toBe('云海集团')
  })

  it('guards against premature Enter during IME composition and preserves unmodified numeric type on commit', async () => {
    const rows = ref<SheetRow[]>([
      { id: 1, region: '华东', name: '星辰科技', amount: 23 },
    ])
    const onCellChange = vi.fn()
    const numericNoParserCols: ViewColumn<SheetRow>[] = [
      { key: 'name', title: '客户', dataIndex: 'name', width: 150 },
      { key: 'amount', title: '数量', dataIndex: 'amount', width: 120 },
      { key: 'actions', title: '操作', width: 90, render: () => '详情' },
    ]

    const wrapper = mount(GridTableView<SheetRow>, {
      props: {
        columns: numericNoParserCols,
        dataSource: rows.value,
        enableEdit: true,
        onCellChange,
        'onUpdate:dataSource': (next: SheetRow[]) => {
          rows.value = next
        },
      },
    })
    await measureGrid(wrapper)
    const exposed = wrapper.vm as unknown as TableViewExpose<SheetRow>

    // 无 dataIndex 的纯操作列默认不可编辑
    expect(exposed.startEdit(0, 2)).toBe(false)

    // P1 回归：数值 23 进入编辑后未改动直接 Enter 或 blur，必须保留 number 23 且不产生变更/撤销记录
    exposed.startEdit(0, 1)
    await nextTick()
    await wrapper.find('[data-gtv-inline-editor]').trigger('keydown', { key: 'Enter' })
    await nextTick()
    expect(rows.value[0].amount).toBe(23)
    expect(typeof rows.value[0].amount).toBe('number')
    expect(onCellChange).not.toHaveBeenCalled()
    expect(exposed.canUndo()).toBe(false)

    exposed.startEdit(0, 1)
    await nextTick()
    await wrapper.find('[data-gtv-inline-editor]').trigger('blur')
    await nextTick()
    expect(rows.value[0].amount).toBe(23)
    expect(onCellChange).not.toHaveBeenCalled()

    // IME 组合态防护：拼音选词回车不提交，compositionend 后再回车提交
    exposed.startEdit(0, 0)
    await nextTick()
    const input = wrapper.find('[data-gtv-inline-editor]')
    await input.trigger('compositionstart')
    await input.setValue('shang')
    await input.trigger('keydown', { key: 'Enter', isComposing: true })
    await nextTick()
    expect(wrapper.find('[data-gtv-inline-editor]').exists()).toBe(true)
    expect(rows.value[0].name).toBe('星辰科技')

    ;(input.element as HTMLInputElement).value = '上海总部'
    await input.trigger('compositionend')
    await input.trigger('keydown', { key: 'Enter', isComposing: false })
    await nextTick()
    expect(wrapper.find('[data-gtv-inline-editor]').exists()).toBe(false)
    expect(rows.value[0].name).toBe('上海总部')
  })

  it('resolves F2 keyboard edit on merged cells to the rendered anchor and supports custom #editor slot', async () => {
    const rows = ref<SheetRow[]>(makeSheetRows())
    const mergeCols: ViewColumn<SheetRow>[] = [
      { key: 'region', title: '区域', dataIndex: 'region', width: 120 },
      { key: 'name', title: '客户', dataIndex: 'name', width: 150 },
    ]
    const wrapper = mount(GridTableView<SheetRow>, {
      props: {
        columns: mergeCols,
        dataSource: rows.value,
        mergeCells: [{ rowIndex: 0, columnIndex: 0, rowSpan: 1, colSpan: 2 }],
        enableEdit: true,
        enableKeyboard: true,
        'onUpdate:dataSource': (next: SheetRow[]) => {
          rows.value = next
        },
      },
      slots: {
        editor: ({ draft, commit, cancel }: { draft: string; commit: (v: unknown) => boolean; cancel: () => void }) =>
          h('div', { class: 'custom-slot-editor' }, [
            h('button', { class: 'commit-btn', onClick: () => commit(`${draft}-已改`) }),
            h('button', { class: 'cancel-btn', onClick: cancel }),
          ]),
      },
    })
    await measureGrid(wrapper)
    const exposed = wrapper.vm as unknown as TableViewExpose<SheetRow>

    // 点击锚点 (0,0) -> 按右方向键焦点移到被合并覆盖的 (0,1) -> 按 F2 必须解析到锚点 (0,0) 并渲染可见编辑器
    await wrapper.find('[data-merge-overlay][data-row-index="0"][data-col-index="0"]').trigger('mousedown', { button: 0 })
    window.dispatchEvent(new MouseEvent('mouseup'))
    await wrapper.find('.gtv-wrapper').trigger('keydown', { key: 'ArrowRight' })
    await wrapper.find('.gtv-wrapper').trigger('keydown', { key: 'F2' })
    await nextTick()

    expect(exposed.getEditingCell()?.columnIndex).toBe(0)
    expect(wrapper.find('.custom-slot-editor').exists()).toBe(true)

    await wrapper.find('.commit-btn').trigger('click')
    await nextTick()
    expect(rows.value[0].region).toBe('华东-已改')
  })
})
