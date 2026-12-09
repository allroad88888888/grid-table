import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import GridTableView, {
  type TablePasteApplyResult,
  type TableViewExpose,
  type ViewColumn,
} from '../src'
import {
  createPasteEvent,
  editableSheetColumns,
  installMockResizeObserver,
  makeSheetRows,
  measureGrid,
  type SheetRow,
} from './testHelpers'

beforeAll(installMockResizeObserver)

describe('@grid-table-vue/view paste integration, selection sync, limits, and async safety', () => {
  it('syncs selectedArea on plain keyboard navigation, pastes 2D TSV/HTML, ignores input paste, and undoes atomically', async () => {
    const rows = ref<SheetRow[]>(makeSheetRows())
    const pasteResults: TablePasteApplyResult<SheetRow>[] = []

    const Host = defineComponent({
      setup() {
        const tableRef = ref<TableViewExpose<SheetRow> | null>(null)
        return { rows, tableRef, pasteResults }
      },
      render() {
        return h(GridTableView<SheetRow>, {
          ref: 'tableRef',
          columns: editableSheetColumns,
          dataSource: this.rows,
          'onUpdate:dataSource': (next: SheetRow[]) => {
            this.rows = next
          },
          onPaste: (res: TablePasteApplyResult<SheetRow>) => this.pasteResults.push(res),
          enableEdit: true,
          enablePaste: true,
          enableSelectArea: true,
          enableCopy: true,
          enableKeyboard: true,
        })
      },
    })

    const wrapper = mount(Host)
    await measureGrid(wrapper)
    const exposed = wrapper.vm.tableRef as TableViewExpose<SheetRow>

    // P1 回归：点击 (0, 0) 后按普通右方向键移到 (0, 1)，选区必须收敛到 (0, 1) 而不是停留在 (0, 0)
    await wrapper.find('[data-vgrid-cell][data-row-index="0"][data-col-index="0"]').trigger('mousedown', { button: 0 })
    window.dispatchEvent(new MouseEvent('mouseup'))
    await wrapper.find('.gtv-wrapper').trigger('keydown', { key: 'ArrowRight' })
    await nextTick()

    expect(exposed.getFocusPosition()).toEqual({ rowIndex: 0, columnIndex: 1, region: 'tbody' })
    expect(exposed.getSelectedArea()).toEqual({
      rowStartIndex: 0,
      rowEndIndex: 0,
      columnStartIndex: 1,
      columnEndIndex: 1,
      includeHeader: false,
    })

    // 在 (0, 1) 粘贴 2×2 TSV 写入 name 与 amount
    const tsvEvent = createPasteEvent({ 'text/plain': '粘贴A\t888\n粘贴B\t999' })
    wrapper.find('.gtv-wrapper').element.dispatchEvent(tsvEvent)
    await nextTick()
    await Promise.resolve()
    await nextTick()

    expect(tsvEvent.defaultPrevented).toBe(true)
    expect(rows.value[0]).toMatchObject({ region: '华东', name: '粘贴A', amount: 888 })
    expect(rows.value[1]).toMatchObject({ region: '华北', name: '粘贴B', amount: 999 })

    // 一次 Ctrl+Z 原子撤销全部 4 格，Ctrl+Shift+Z 恢复
    await wrapper.find('.gtv-wrapper').trigger('keydown', { key: 'z', ctrlKey: true })
    await nextTick()
    expect(rows.value[0]).toMatchObject({ name: '星辰科技', amount: 100 })
    expect(rows.value[1]).toMatchObject({ name: '云海数据', amount: 200 })

    await wrapper.find('.gtv-wrapper').trigger('keydown', { key: 'z', ctrlKey: true, shiftKey: true })
    await nextTick()
    expect(rows.value[0]).toMatchObject({ name: '粘贴A', amount: 888 })

    // 行内编辑器内的原生粘贴不得被表格拦截
    const beforeCount = pasteResults.length
    exposed.startEdit(0, 1)
    await nextTick()
    const innerEvent = createPasteEvent({ 'text/plain': '内部文本' })
    wrapper.find('[data-gtv-inline-editor]').element.dispatchEvent(innerEvent)
    expect(innerEvent.defaultPrevented).toBe(false)
    expect(pasteResults.length).toBe(beforeCount)
    exposed.cancelEdit()
  })

  it('excludes enableSelectArea: false columns on single-value fill and copy->paste, and enforces maxCells limit', async () => {
    const rows = ref<SheetRow[]>(makeSheetRows().slice(0, 2))
    const cols: ViewColumn<SheetRow>[] = [
      { key: 'region', title: '区域', dataIndex: 'region', width: 100 },
      { key: 'name', title: '禁选列', dataIndex: 'name', width: 120, enableSelectArea: false },
      { key: 'amount', title: '金额', dataIndex: 'amount', width: 100, valueParser: ({ rawValue }) => Number(rawValue) },
    ]
    const pasteResults: TablePasteApplyResult<SheetRow>[] = []

    const Host = defineComponent({
      setup() {
        const tableRef = ref<TableViewExpose<SheetRow> | null>(null)
        return { rows, tableRef, cols, pasteResults }
      },
      render() {
        return h(GridTableView<SheetRow>, {
          ref: 'tableRef',
          columns: this.cols,
          dataSource: this.rows,
          'onUpdate:dataSource': (next: SheetRow[]) => {
            this.rows = next
          },
          onPaste: (res: TablePasteApplyResult<SheetRow>) => this.pasteResults.push(res),
          enableEdit: true,
          enablePaste: { maxCells: 4 },
          enableSelectArea: true,
          enableCopy: true,
        })
      },
    })

    const wrapper = mount(Host)
    await measureGrid(wrapper)
    const exposed = wrapper.vm.tableRef as TableViewExpose<SheetRow>

    // 拖选 (0,0)..(1,2) 跨越 enableSelectArea: false 的第 1 列
    await wrapper.find('[data-vgrid-cell][data-row-index="0"][data-col-index="0"]').trigger('mousedown', { button: 0 })
    await wrapper.find('[data-vgrid-cell][data-row-index="1"][data-col-index="2"]').trigger('mouseenter', { buttons: 1 })
    window.dispatchEvent(new MouseEvent('mouseup'))
    await nextTick()

    // P2 回归：单值填充仅写入可选列 A(0) 与 C(2)，绝不覆盖禁选列 B(1)
    wrapper.find('.gtv-wrapper').element.dispatchEvent(createPasteEvent({ 'text/plain': '777' }))
    await nextTick()
    await Promise.resolve()
    await nextTick()
    expect(rows.value[0]).toMatchObject({ region: '777', name: '星辰科技', amount: 777 })
    expect(rows.value[1]).toMatchObject({ region: '777', name: '云海数据', amount: 777 })

    // P2 回归：复制 A..C 产出的 2 列数据原位粘贴回 A..C 时跳过 B，不发生错列覆盖
    const copied = await exposed.copySelectedArea()
    expect(copied).toBe('777\t777\n777\t777')
    wrapper.find('.gtv-wrapper').element.dispatchEvent(createPasteEvent({ 'text/plain': '东区\t501\n北区\t502' }))
    await nextTick()
    await Promise.resolve()
    await nextTick()
    expect(rows.value[0]).toMatchObject({ region: '东区', name: '星辰科技', amount: 501 })
    expect(rows.value[1]).toMatchObject({ region: '北区', name: '云海数据', amount: 502 })

    // P1 回归：超过 maxCells (4) 限制时直接拦截，不分配大矩阵且不改数据
    const oversizedRes = await exposed.pasteText('1\t2\t3\n4\t5\t6', { rowIndex: 0, columnIndex: 0 })
    expect(oversizedRes?.limited).toBe(true)
    expect(oversizedRes?.appliedCount).toBe(0)
    expect(rows.value[0].region).toBe('东区')
  })

  it('freezes row/column key targets before async beforePaste and reports native paste rejections cleanly', async () => {
    const rows = ref<SheetRow[]>([
      { id: 1, region: '华东', name: 'Z-原始首行', amount: 100 },
      { id: 2, region: '华北', name: 'A-原始次行', amount: 200 },
    ])
    let releaseConfirm!: (ok: boolean) => void
    const onError = vi.fn()
    const pasteErrors: Error[] = []

    const Host = defineComponent({
      setup() {
        const tableRef = ref<TableViewExpose<SheetRow> | null>(null)
        return { rows, tableRef, pasteErrors }
      },
      render() {
        return h(GridTableView<SheetRow>, {
          ref: 'tableRef',
          columns: editableSheetColumns,
          dataSource: this.rows,
          'onUpdate:dataSource': (next: SheetRow[]) => {
            this.rows = next
          },
          onPasteError: (err: Error) => this.pasteErrors.push(err),
          enableEdit: true,
          enablePaste: {
            beforePaste: ({ matrix }) => {
              if (matrix[0]?.[0] === 'BOOM') {
                return Promise.reject(new Error('paste-rejected'))
              }
              return new Promise<boolean>((resolve) => {
                releaseConfirm = resolve
              })
            },
            onError,
          },
        })
      },
    })

    const wrapper = mount(Host)
    await measureGrid(wrapper)

    // 聚焦当前第 0 行 (id: 1 'Z-原始首行') 并发起异步粘贴
    await wrapper.find('[data-vgrid-cell][data-row-index="0"][data-col-index="1"]').trigger('mousedown', { button: 0 })
    window.dispatchEvent(new MouseEvent('mouseup'))
    wrapper.find('.gtv-wrapper').element.dispatchEvent(createPasteEvent({ 'text/plain': '精准写入ID1' }))
    await nextTick()

    // 在异步确认期间触发排序，使 id: 2 ('A-原始次行') 排到第 0 行
    await wrapper.find('[data-col-key="name"] .gtv-sort-trigger').trigger('click')
    await nextTick()

    // P2 回归：放行异步确认后仍必须写入原目标 id: 1，绝不误写 id: 2
    releaseConfirm(true)
    await new Promise((r) => setTimeout(r, 10))
    await nextTick()
    expect(rows.value.find((r) => r.id === 1)?.name).toBe('精准写入ID1')
    expect(rows.value.find((r) => r.id === 2)?.name).toBe('A-原始次行')

    // P2 回归：原生粘贴事件内异步拒绝通过 onError + pasteError 优雅透传，不产生 unhandledRejection
    wrapper.find('.gtv-wrapper').element.dispatchEvent(createPasteEvent({ 'text/plain': 'BOOM' }))
    await new Promise((r) => setTimeout(r, 10))
    expect(onError).toHaveBeenCalledTimes(1)
    expect(pasteErrors[0]?.message).toBe('paste-rejected')
  })
})
