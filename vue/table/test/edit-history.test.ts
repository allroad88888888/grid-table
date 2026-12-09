import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import GridTableView, {
  buildNextDataSource,
  type TableViewExpose,
  type ViewColumn,
} from '../src'
import {
  editableSheetColumns,
  installMockResizeObserver,
  measureGrid,
  type SheetRow,
} from './testHelpers'

beforeAll(installMockResizeObserver)

describe('@grid-table-vue/view edit history, tree mutateRecord, and deep-tree updates', () => {
  it('skips deleted rows on undo instead of corrupting a shifted sibling row', async () => {
    const rows = ref<SheetRow[]>([
      { id: 1, region: '华东', name: 'Row-A', amount: 100 },
      { id: 2, region: '华北', name: 'Row-B', amount: 200 },
    ])

    const Host = defineComponent({
      setup() {
        const tableRef = ref<TableViewExpose<SheetRow> | null>(null)
        return { rows, tableRef }
      },
      render() {
        return h(GridTableView<SheetRow>, {
          ref: 'tableRef',
          columns: editableSheetColumns,
          dataSource: this.rows,
          enableEdit: { mutateRecord: true },
          'onUpdate:dataSource': (next: SheetRow[]) => {
            this.rows = next
          },
        })
      },
    })

    const wrapper = mount(Host)
    await measureGrid(wrapper)
    const exposed = wrapper.vm.tableRef as TableViewExpose<SheetRow>

    // 编辑 Row-A (index 0)
    exposed.startEdit(0, 1)
    await nextTick()
    await wrapper.find('[data-gtv-inline-editor]').setValue('Row-A-Edited')
    await wrapper.find('[data-gtv-inline-editor]').trigger('keydown', { key: 'Enter' })
    await nextTick()
    expect(rows.value[0].name).toBe('Row-A-Edited')

    // 外部删除 Row-A，Row-B 顶替到 index 0
    rows.value = [rows.value[1]]
    await nextTick()

    // P1 回归：撤销已消失的 Row-A 绝不能把 'Row-A' 错写进 Row-B
    exposed.undo()
    await nextTick()
    expect(rows.value[0].id).toBe(2)
    expect(rows.value[0].name).toBe('Row-B')
  })

  it('writes mutateRecord edits back to original source nodes in a sorted tree table', async () => {
    const treeRows = ref<SheetRow[]>([
      {
        id: 1,
        region: '华东',
        name: 'Z-父节点',
        amount: 500,
        children: [
          { id: 2, region: '华东', name: 'B-子节点', amount: 200 },
          { id: 3, region: '华东', name: 'A-子节点', amount: 300 },
        ],
      },
    ])
    let latestEmittedSource: SheetRow[] | null = null

    const treeCols: ViewColumn<SheetRow>[] = [
      { key: 'name', title: '名称', dataIndex: 'name', width: 180, sorter: true, enabledExpand: true },
      { key: 'amount', title: '金额', dataIndex: 'amount', width: 120 },
    ]

    const wrapper = mount(GridTableView<SheetRow>, {
      props: {
        columns: treeCols,
        dataSource: treeRows.value,
        treeConfig: { defaultExpandLevel: 2 },
        enableEdit: { mutateRecord: true },
        'onUpdate:dataSource': (next: SheetRow[]) => {
          latestEmittedSource = next
          treeRows.value = next
        },
      },
    })
    await measureGrid(wrapper)
    const exposed = wrapper.vm as unknown as TableViewExpose<SheetRow>

    // 按 name 升序排序（sortTreeRows 会克隆带 children 的父节点）
    await wrapper.find('[data-col-key="name"] .gtv-sort-trigger').trigger('click')
    await nextTick()

    // P1 回归：原地编辑排序后的父节点，原始 dataSource 源节点与 update:dataSource 均应同步新值
    exposed.startEdit(0, 0)
    await nextTick()
    await wrapper.find('[data-gtv-inline-editor]').setValue('Z-父节点-已改')
    await wrapper.find('[data-gtv-inline-editor]').trigger('keydown', { key: 'Enter' })
    await nextTick()

    expect(treeRows.value[0].name).toBe('Z-父节点-已改')
    expect(latestEmittedSource![0].name).toBe('Z-父节点-已改')

    // 撤销同样写回源节点
    exposed.undo()
    await nextTick()
    expect(treeRows.value[0].name).toBe('Z-父节点')
  })

  it('preserves row identity on sorted flat undo/redo and updates 15,000-level deep trees iteratively without stack overflow', async () => {
    // 1. 排序后的普通表撤销不漂移
    const rows = ref<SheetRow[]>([
      { id: 1, region: '华东', name: 'Z-客户', amount: 100 },
      { id: 2, region: '华北', name: 'A-客户', amount: 500 },
    ])
    const Host = defineComponent({
      setup() {
        const tableRef = ref<TableViewExpose<SheetRow> | null>(null)
        return { rows, tableRef }
      },
      render() {
        return h(GridTableView<SheetRow>, {
          ref: 'tableRef',
          columns: editableSheetColumns,
          dataSource: this.rows,
          enableEdit: true,
          'onUpdate:dataSource': (next: SheetRow[]) => {
            this.rows = next
          },
        })
      },
    })

    const wrapper = mount(Host)
    await measureGrid(wrapper)
    const exposed = wrapper.vm.tableRef as TableViewExpose<SheetRow>

    await wrapper.find('[data-col-key="name"] .gtv-sort-trigger').trigger('click')
    await nextTick()

    exposed.startEdit(0, 1)
    await nextTick()
    await wrapper.find('[data-gtv-inline-editor]').setValue('A-客户-已改')
    await wrapper.find('[data-gtv-inline-editor]').trigger('keydown', { key: 'Enter' })
    await nextTick()
    expect(rows.value.find((r) => r.id === 2)?.name).toBe('A-客户-已改')

    // 打开其他格编辑态时程序化 undo 会先取消当前编辑并正确回退
    exposed.startEdit(1, 1)
    await nextTick()
    expect(exposed.getEditingCell()).not.toBeNull()
    exposed.undo()
    await nextTick()
    expect(exposed.getEditingCell()).toBeNull()
    expect(rows.value.find((r) => r.id === 2)?.name).toBe('A-客户')

    // 2. P2 回归：15,000 层单链深树不可变更新零递归栈溢出
    interface DeepNode {
      id: number
      label: string
      children?: DeepNode[]
    }
    let tail: DeepNode = { id: 15000, label: 'leaf-old' }
    for (let i = 14999; i >= 1; i -= 1) {
      tail = { id: i, label: `node-${i}`, children: [tail] }
    }
    const nextTree = buildNextDataSource<DeepNode>({
      dataSource: [tail],
      changes: [
        {
          rowKey: 15000,
          rowIndex: 14999,
          columnKey: 'label',
          columnIndex: 0,
          dataIndex: 'label',
          oldValue: 'leaf-old',
          newValue: 'leaf-new',
          record: tail,
          column: {
            key: 'label',
            title: '标签',
            dataIndex: 'label',
            baseWidth: 100,
            effectiveMinWidth: 52,
            effectiveMaxWidth: Infinity,
            effectiveFlexGrow: 1,
          },
        },
      ],
      getSourceRowKey: (r) => r.id,
      isTreeMode: true,
      childrenField: 'children',
    })

    let cursor: DeepNode | undefined = nextTree[0]
    while (cursor?.children && cursor.children.length > 0) {
      cursor = cursor.children[0]
    }
    expect(cursor?.id).toBe(15000)
    expect(cursor?.label).toBe('leaf-new')
  })
})
