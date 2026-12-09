import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it } from 'vitest'
import { nextTick, ref } from 'vue'
import GridTableView, { type TableViewExpose, type ViewColumn } from '../src'
import { installMockResizeObserver, measureGrid } from './testHelpers'

beforeAll(installMockResizeObserver)

describe('@grid-table-vue/view primary key, index-fallback lineage, and edit integrity', () => {
  it('guards index-fallback rows against deleted-row shifts during edit and undo', async () => {
    const rows = ref([{ name: 'Alice', score: 10 }, { name: 'Bob', score: 20 }])
    const cols: ViewColumn<any>[] = [
      { key: 'name', title: '姓名', dataIndex: 'name', width: 120 },
      { key: 'score', title: '分数', dataIndex: 'score', width: 100 },
    ]
    const wrapper = mount(GridTableView, {
      props: {
        columns: cols,
        dataSource: rows.value,
        enableEdit: true,
        'onUpdate:dataSource': (next: any[]) => {
          rows.value = next
          void wrapper.setProps({ dataSource: next })
        },
      },
    })
    await measureGrid(wrapper)
    const expose = wrapper.vm as unknown as TableViewExpose<any>

    // 无主键正常编辑/撤销/重做
    expose.startEdit(0, 0)
    expose.commitEdit('Alice-Edited')
    await nextTick()
    expect(rows.value[0].name).toBe('Alice-Edited')
    expose.undo()
    await nextTick()
    expect(rows.value[0].name).toBe('Alice')
    expose.redo()
    await nextTick()
    expect(rows.value[0].name).toBe('Alice-Edited')

    // 编辑中删除第 0 行使 Bob 位移至 index 0：自动取消编辑且 undo 不得覆写 Bob
    expose.startEdit(0, 0)
    await nextTick()
    rows.value = [rows.value[1]]
    await wrapper.setProps({ dataSource: rows.value })
    expect(expose.getEditingCell()).toBeNull()
    expect(expose.commitEdit('WRONG')).toBe(false)
    expose.undo()
    await nextTick()
    expect(rows.value[0].name).toBe('Bob')
  })

  it('undoes the exact second row when an unkeyed dataSource contains duplicate object references', async () => {
    const shared = { name: 'Same' }
    const rows = ref([shared, shared])
    const wrapper = mount(GridTableView, {
      props: {
        columns: [{ key: 'name', title: '名称', dataIndex: 'name', width: 120 }],
        dataSource: rows.value,
        enableEdit: true,
        'onUpdate:dataSource': (next: any[]) => {
          rows.value = next
          void wrapper.setProps({ dataSource: next })
        },
      },
    })
    await measureGrid(wrapper)
    const expose = wrapper.vm as unknown as TableViewExpose<any>

    expose.startEdit(1, 0)
    expect(expose.commitEdit('Row2-Edited')).toBe(true)
    await nextTick()
    expect(rows.value[0].name).toBe('Same')
    expect(rows.value[1].name).toBe('Row2-Edited')

    expose.undo()
    await nextTick()
    expect(rows.value[1].name).toBe('Same')
  })

  it('rejects cascading batch primary-key conflicts, fallback-key collisions, and conflicting undo/redo replays', async () => {
    const rows = ref([
      { id: 1 as number | null, name: 'R1' },
      { id: 2 as number | null, name: 'R2' },
      { id: 3 as number | null, name: 'R3' },
    ])
    const cols: ViewColumn<any>[] = [
      {
        key: 'id',
        title: 'ID',
        dataIndex: 'id',
        width: 80,
        valueParser: ({ rawValue }) => (rawValue.trim() === '' ? null : Number(rawValue)),
      },
      { key: 'name', title: '名称', dataIndex: 'name', width: 120 },
    ]
    const wrapper = mount(GridTableView, {
      props: {
        columns: cols,
        dataSource: rows.value,
        rowKey: 'id',
        enableEdit: true,
        enablePaste: true,
        'onUpdate:dataSource': (next: any[]) => {
          rows.value = next
          void wrapper.setProps({ dataSource: next })
        },
      },
    })
    await measureGrid(wrapper)
    const expose = wrapper.vm as unknown as TableViewExpose<any>

    // 1. 已有 [1,2,3]，向前两行粘贴 "2\n3"：2->3 冲突导致 2 未腾出，1->2 也必须级联拒绝，杜绝 [2,2,3]
    await expose.pasteText('2\n3', { rowIndex: 0, columnIndex: 0 })
    await nextTick()
    expect(rows.value.map((r) => r.id)).toEqual([1, 2, 3])

    // 2. 合法批量互换 [1,2,3] -> [2,1,3] 允许提交，且支持单格主键编辑与撤销重做
    await expose.pasteText('2\n1', { rowIndex: 0, columnIndex: 0 })
    await nextTick()
    expect(rows.value.map((r) => r.id)).toEqual([2, 1, 3])
    expose.undo()
    await nextTick()
    expect(rows.value.map((r) => r.id)).toEqual([1, 2, 3])

    // 3. 将 id 1->99 后，外部新增 id=1 的行：此时 undo 会制造重复 id=1，应被拦截且保留撤销栈
    expose.startEdit(0, 0)
    expect(expose.commitEdit('99')).toBe(true)
    await nextTick()
    expect(rows.value[0].id).toBe(99)

    rows.value = [...rows.value, { id: 1, name: 'External-1' }]
    await wrapper.setProps({ dataSource: rows.value })
    expect(expose.undo()).toBeNull()
    expect(expose.canUndo()).toBe(true)
    expect(rows.value.map((r) => r.id)).toEqual([99, 2, 3, 1])

    // 移除外部 id=1 后，原历史记录仍可成功撤销；清空主键为 null 后也可撤销回 99
    rows.value = rows.value.slice(0, 3)
    await wrapper.setProps({ dataSource: rows.value })
    expect(expose.undo()).not.toBeNull()
    await nextTick()
    expect(rows.value[0].id).toBe(1)
    expose.redo()
    await nextTick()
    expect(rows.value[0].id).toBe(99)

    // 4. 清空主键回退为源下标 0 时，若另一行主键正是 0，必须拒绝碰撞
    rows.value = [
      { id: 2, name: 'First' },
      { id: 0, name: 'Second' },
    ]
    await wrapper.setProps({ dataSource: rows.value })
    expose.startEdit(0, 0)
    expect(expose.commitEdit('')).toBe(false)
    expect(rows.value[0].id).toBe(2)

    // 无下标碰撞时清空为 null 允许提交且可 undo 还原
    rows.value = [
      { id: 99, name: 'First' },
      { id: 2, name: 'Second' },
    ]
    await wrapper.setProps({ dataSource: rows.value })
    expose.startEdit(0, 0)
    expect(expose.commitEdit('')).toBe(true)
    await nextTick()
    expect(rows.value[0].id).toBeNull()
    expose.undo()
    await nextTick()
    expect(rows.value[0].id).toBe(99)
  })

  it('records live replaced value on concurrent edit commit, blocks dynamic lock, auto-cancels removed row, and supports key-only columns', async () => {
    const rows = ref([{ id: 1, val: 10, locked: false }])
    const cols: ViewColumn<any>[] = [
      {
        key: 'val',
        title: '数值',
        width: 120,
        editable: ({ record }) => !record.locked,
        valueParser: ({ rawValue }) => Number(rawValue),
      },
    ]
    const wrapper = mount(GridTableView, {
      props: {
        columns: cols,
        dataSource: rows.value,
        enableEdit: true,
        'onUpdate:dataSource': (next: any[]) => {
          rows.value = next
          void wrapper.setProps({ dataSource: next })
        },
      },
    })
    await measureGrid(wrapper)
    const expose = wrapper.vm as unknown as TableViewExpose<any>

    // key-only 列（无 dataIndex）能正常显示与编辑
    expect(wrapper.find('[data-row-index="0"][data-col-index="0"]').text()).toContain('10')

    // 编辑期间外部将 10 刷新为 20，用户提交 30 -> cellChange 报告 20->30，undo 恢复 20 而非丢失外部更新
    expose.startEdit(0, 0)
    rows.value = [{ id: 1, val: 20, locked: false }]
    await wrapper.setProps({ dataSource: rows.value })
    expect(expose.commitEdit('30')).toBe(true)
    await nextTick()
    const [lastChange] = wrapper.emitted('cellChange')!.slice(-1)[0] as [{ oldValue: number; newValue: number }]
    expect(lastChange.oldValue).toBe(20)
    expect(lastChange.newValue).toBe(30)
    expose.undo()
    await nextTick()
    expect(rows.value[0].val).toBe(20)

    // 编辑期间动态锁定行 -> commitEdit 拒绝写入
    expose.startEdit(0, 0)
    rows.value = [{ id: 1, val: 20, locked: true }]
    await wrapper.setProps({ dataSource: rows.value })
    expect(expose.commitEdit('99')).toBe(false)
    expect(rows.value[0].val).toBe(20)

    // 行被清空时自动退出编辑态
    rows.value = [{ id: 1, val: 20, locked: false }]
    await wrapper.setProps({ dataSource: rows.value })
    expose.startEdit(0, 0)
    await wrapper.setProps({ dataSource: [] })
    await nextTick()
    expect(expose.getEditingCell()).toBeNull()
  })
})
