import { createStore } from '@einfach/core'
import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import GridTableView, { type TableViewExpose, type ViewColumn } from '../src'
import { useCopy } from '../src/plugins/copy/useCopy'
import { selectedAreaAtom } from '../src/state/store'
import { createPasteEvent, installMockResizeObserver, measureGrid } from './testHelpers'

beforeAll(installMockResizeObserver)

describe('@grid-table-vue/view paste safety, async snapshots, copy MIME, and nesting isolation', () => {
  it('locks target rows and expected old values before awaiting beforePaste against in-place reverse() and concurrent edits', async () => {
    const rawRows = [
      { id: 1, name: 'Row1' },
      { id: 2, name: 'Row2' },
    ]
    const rows = ref(rawRows)
    let releaseBeforePaste!: () => void
    const wrapper = mount(GridTableView, {
      props: {
        columns: [{ key: 'name', title: '名称', dataIndex: 'name', width: 140 }],
        dataSource: rows.value,
        enablePaste: {
          beforePaste: ({ matrix }) =>
            new Promise<string[][]>((resolve) => {
              releaseBeforePaste = () => resolve(matrix)
            }),
        },
        'onUpdate:dataSource': (next: any[]) => {
          rows.value = next
          void wrapper.setProps({ dataSource: next })
        },
      },
    })
    await measureGrid(wrapper)
    const expose = wrapper.vm as unknown as TableViewExpose<any>

    // 粘贴到第 0 行（id=1），等待 beforePaste 期间原地 reverse()：确认后仍应写入 id=1 而非位移到 0 号位的 id=2
    const p1 = expose.pasteText('Updated-1', { rowIndex: 0, columnIndex: 0 })
    await nextTick()
    rows.value.reverse()
    releaseBeforePaste()
    await p1
    await nextTick()
    expect(rows.value.find((r) => r.id === 1)?.name).toBe('Updated-1')
    expect(rows.value.find((r) => r.id === 2)?.name).toBe('Row2')

    // 等待 beforePaste 期间目标格被外部并发修改：确认后应检测旧值冲突并跳过，不覆盖外部新值
    const p2 = expose.pasteText('Stale-Paste', { rowIndex: 0, columnIndex: 0 })
    await nextTick()
    const targetId = rows.value[0].id
    rows.value = rows.value.map((r) => (r.id === targetId ? { ...r, name: 'CONCURRENT' } : r))
    await wrapper.setProps({ dataSource: rows.value })
    releaseBeforePaste()
    await p2
    await nextTick()
    expect(rows.value.find((r) => r.id === targetId)?.name).toBe('CONCURRENT')
  })

  it('snapshots all target oldValues before async formatters, aligns merge anchors, enforces HTML maxCells, and cancels on disable', async () => {
    const rows = ref([
      { id: 1, name: 'A1', note: 'N1', locked: false },
      { id: 2, name: 'A2', note: 'N2', locked: false },
    ])
    const cols: ViewColumn<any>[] = [
      { key: 'name', title: '名称', dataIndex: 'name', width: 120, editable: ({ record }) => !record.locked },
      { key: 'note', title: '备注', dataIndex: 'note', width: 120 },
    ]
    const resolvers: Array<() => void> = []
    const onPaste = vi.fn()
    const wrapper = mount(GridTableView, {
      props: {
        columns: cols,
        dataSource: rows.value,
        enableEdit: true,
        enablePaste: {
          maxCells: 100,
          pasteFormatter: ({ rawValue }) =>
            new Promise<string>((resolve) => {
              resolvers.push(() => resolve(`${rawValue}!`))
            }),
        },
        mergeCells: [{ rowIndex: 0, columnIndex: 0, rowSpan: 2, colSpan: 1 }],
        onPaste,
        'onUpdate:dataSource': (next: any[]) => {
          rows.value = next
          void wrapper.setProps({ dataSource: next })
        },
      },
    })
    await measureGrid(wrapper)
    const expose = wrapper.vm as unknown as TableViewExpose<any>

    // 恶意超大 HTML rowspan/colspan 在展开前直接拦截
    await wrapper.find('[data-row-index="0"][data-col-index="1"]').trigger('mousedown', { button: 0 })
    wrapper.element.dispatchEvent(
      createPasteEvent({ 'text/html': '<table><tr><td rowspan="100000" colspan="50">X</td></tr></table>' }),
    )
    await nextTick()
    expect(onPaste).toHaveBeenLastCalledWith(expect.objectContaining({ limited: true, cellCount: 5_000_000 }))

    // 单格粘贴到被合并覆盖的子格 (1,0) -> 自动对齐锚点 (0,0)
    const mergePaste = expose.pasteText('MergedVal', { rowIndex: 1, columnIndex: 0 })
    await nextTick()
    resolvers.shift()?.()
    await mergePaste
    await nextTick()
    expect(rows.value[0].name).toBe('MergedVal!')
    expect(rows.value[1].name).toBe('A2')

    // 多行异步粘贴期间外部更新第 2 行：第 2 行因旧值变化被跳过，仅提交第 1 行
    const multiPaste = expose.pasteText('P0\nP1', { rowIndex: 0, columnIndex: 1 })
    await nextTick()
    rows.value = [rows.value[0], { ...rows.value[1], note: 'EXTERNAL_N2' }]
    await wrapper.setProps({ dataSource: rows.value })
    resolvers.shift()?.()
    await nextTick()
    resolvers.shift()?.()
    await multiPaste
    await nextTick()
    expect(rows.value[0].note).toBe('P0!')
    expect(rows.value[1].note).toBe('EXTERNAL_N2')

    // 关闭 enablePaste 立即取消在途异步粘贴
    const cancelPaste = expose.pasteText('Canceled', { rowIndex: 0, columnIndex: 1 })
    await nextTick()
    await wrapper.setProps({ enablePaste: false })
    resolvers.shift()?.()
    expect(await cancelPaste).toBeNull()
    expect(rows.value[0].note).toBe('P0!')
  })

  it('round-trips comma-containing single-column TSV MIME, isolates nested grid paste, and supports direct copyTbodyCellInfo callback', async () => {
    const outerRows = ref([
      { id: 1, city: 'New York, NY', note: 'Outer-Keep' },
      { id: 2, city: 'Boston, MA', note: 'Outer-Keep2' },
    ])
    const innerRows = ref([{ id: 10, val: 'Inner-Init' }])

    const Host = defineComponent({
      setup() {
        return () =>
          h(
            GridTableView,
            {
              columns: [
                { key: 'city', title: '城市', dataIndex: 'city', width: 180 },
                { key: 'note', title: '备注', dataIndex: 'note', width: 220 },
              ],
              dataSource: outerRows.value,
              enableSelectArea: true,
              enableCopy: true,
              enablePaste: true,
              'onUpdate:dataSource': (next: any[]) => {
                outerRows.value = next
              },
            },
            {
              bodyCell: ({ column, rowIndex, value }: any) =>
                column.key === 'note' && rowIndex === 0
                  ? h(GridTableView, {
                      className: 'nested-inner-grid',
                      columns: [{ key: 'val', title: '内表', dataIndex: 'val', width: 120 }],
                      dataSource: innerRows.value,
                      enablePaste: true,
                      'onUpdate:dataSource': (next: any[]) => {
                        innerRows.value = next
                      },
                    })
                  : h('span', String(value ?? '')),
            },
          )
      },
    })

    const wrapper = mount(Host)
    await measureGrid(wrapper)
    await new Promise((r) => setTimeout(r, 25))
    await nextTick()
    const innerGrid = wrapper.find('.nested-inner-grid')
    await measureGrid(innerGrid as unknown as ReturnType<typeof mount>, 200, 120)
    await new Promise((r) => setTimeout(r, 25))
    await nextTick()

    // 1. 外表复制单列含逗号文本后直接粘贴回外表，保持单列不覆写备注列
    await wrapper.find('[data-row-index="0"][data-col-index="0"]').trigger('mousedown', { button: 0 })
    await wrapper.find('[data-row-index="1"][data-col-index="0"]').trigger('mouseenter', { buttons: 1 })
    window.dispatchEvent(new MouseEvent('mouseup'))
    await nextTick()
    const clipBag: Record<string, string> = {}
    const copyEv = new Event('copy', { bubbles: true, cancelable: true }) as ClipboardEvent
    Object.defineProperty(copyEv, 'clipboardData', { value: { setData: (k: string, v: string) => (clipBag[k] = v) } })
    wrapper.element.dispatchEvent(copyEv)
    wrapper.element.dispatchEvent(createPasteEvent(clipBag))
    await nextTick()
    expect(outerRows.value[0].city).toBe('New York, NY')
    expect(outerRows.value[1].city).toBe('Boston, MA')
    expect(outerRows.value[0].note).toBe('Outer-Keep')

    // 2. 在内层表格触发原生粘贴：事件不得冒泡修改已存在锚点的外层表格
    const innerCell = innerGrid.find('[data-row-index="0"][data-col-index="0"]')
    expect(innerCell.exists()).toBe(true)
    await innerCell.trigger('mousedown', { button: 0 })
    innerGrid.element.dispatchEvent(createPasteEvent({ 'text/plain': 'Inner-Pasted' }))
    await nextTick()
    expect(innerRows.value[0].val).toBe('Inner-Pasted')
    expect(outerRows.value[0].city).toBe('New York, NY')

    // 3. 独立调用 useCopy 直接传 copyTbodyCellInfo 回调时，绝不将其当作无参 getter 调用
    const store = createStore()
    store.setter(selectedAreaAtom, {
      rowStartIndex: 0,
      rowEndIndex: 0,
      columnStartIndex: 0,
      columnEndIndex: 0,
      includeHeader: false,
    })
    const formatter = vi.fn(({ value }: { value: unknown }) => `FMT:${String(value)}`)
    const copyApi = useCopy(store, {
      enabled: true,
      rows: [{ id: 1, name: 'Alpha' }],
      columns: [{ key: 'name', title: '名', dataIndex: 'name', baseWidth: 100, effectiveMinWidth: 50, effectiveMaxWidth: 200, effectiveFlexGrow: 1 }],
      copyTbodyCellInfo: formatter,
    })
    expect(await copyApi.copySelectedArea()).toBe('FMT:Alpha')
    expect(formatter).toHaveBeenCalledTimes(1)
  })
})
