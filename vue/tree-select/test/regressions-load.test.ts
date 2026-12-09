import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { nextTick, ref } from 'vue'
import * as dataTransform from '../src/utils/dataTransform'
import { TreeList, TreeSelect, type TreeNode } from '../src'

beforeAll(() => {
  class MockResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver
})

describe('@grid-tree-vue/select loadData & keyboard regressions', () => {
  it('preserves existing expanded sibling branches after async loadData in TreeList', async () => {
    const data: TreeNode[] = [
      {
        id: 'branch-a',
        label: '分支A',
        children: [{ id: 'a-sub', label: '分支A-子组', children: [{ id: 'a-leaf', label: '分支A-叶子' }] }],
      },
      { id: 'branch-b', label: '分支B', children: [{ id: 'b-sub', label: '分支B-子组' }] },
      { id: 'branch-lazy', label: '异步分支C', isLeaf: false },
    ]

    const wrapper = mount(TreeList, {
      props: {
        data,
        treeProps: { minLengthExpandAll: 0, expendLevel: 1 },
        loadData: async (node) => {
          await Promise.resolve()
          return [{ id: `${node.id}-child-1`, label: '异步子节点1', isLeaf: true }]
        },
      },
    })

    await wrapper.find('[data-tree-id="a-sub"] .grid-tree-arrow').trigger('click')
    await wrapper.find('[data-tree-id="branch-b"] .grid-tree-arrow').trigger('click')
    await nextTick()
    await wrapper.find('[data-tree-id="branch-lazy"] .grid-tree-arrow').trigger('click')
    await nextTick()
    await nextTick()
    await nextTick()

    expect(wrapper.find('[data-tree-id="branch-lazy-child-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-tree-id="a-leaf"]').exists()).toBe(true)
    expect(wrapper.find('[data-tree-id="b-sub"]').exists()).toBe(false)
  })

  it('reuses precomputedMaps from TreeSelect without duplicate buildNodeMaps traversal and supports TreeSelect loadData', async () => {
    const spy = vi.spyOn(dataTransform, 'buildNodeMaps')
    try {
      const data: TreeNode[] = [
        {
          id: 'branch-a',
          label: '分支A',
          children: [{ id: 'a-sub', label: '分支A-子组', children: [{ id: 'a-leaf', label: '分支A-叶子' }] }],
        },
        { id: 'branch-lazy', label: '异步分支', isLeaf: false },
      ]
      const selected = ref<string>('')
      const wrapper = mount(TreeSelect, {
        props: {
          data,
          modelValue: selected.value,
          renderInline: true,
          defaultOpen: true,
          treeProps: { minLengthExpandAll: 0, expendLevel: 1 },
          loadData: async (node) => [
            { id: `${node.id}-c1`, label: '懒加载子节点1', isLeaf: true },
            { id: `${node.id}-c2`, label: '懒加载孙父节点', isLeaf: false },
          ],
          'onUpdate:modelValue': (v) => {
            selected.value = v as string
            void wrapper.setProps({ modelValue: v as string })
          },
        },
      })
      await nextTick()
      expect(spy).toHaveBeenCalledTimes(1)

      await wrapper.find('[data-tree-id="a-sub"] .grid-tree-arrow').trigger('click')
      await nextTick()
      await wrapper.find('[data-tree-id="branch-lazy"] .grid-tree-arrow').trigger('click')
      await nextTick()
      await nextTick()
      await nextTick()

      expect(spy).toHaveBeenCalledTimes(2)
      expect(wrapper.find('[data-tree-id="a-leaf"]').exists()).toBe(true)
      expect(wrapper.find('[data-tree-id="branch-lazy-c2"]').attributes('aria-expanded')).toBe('false')

      await wrapper.find('[data-tree-id="branch-lazy-c1"] .tree-select-node').trigger('click')
      await nextTick()
      expect(selected.value).toBe('branch-lazy-c1')
    } finally {
      spy.mockRestore()
    }
  })

  it('prevents Enter from selecting filtered-out active node after search and forwards treeProps with safe ArrowRight reject', async () => {
    const selected = ref<string>('')
    const searchList = mount(TreeList, {
      props: {
        data: [{ id: 'alpha', label: 'Alpha' }, { id: 'bravo', label: 'Bravo' }],
        showSearch: true,
        searchDebounce: 0,
        modelValue: selected.value,
        'onUpdate:modelValue': (v) => {
          selected.value = v as string
        },
      },
    })

    const searchInput = searchList.find('.tree-select-search-input')
    await searchInput.trigger('keydown', { key: 'ArrowDown' })
    await searchInput.setValue('Bravo')
    await nextTick()
    await nextTick()
    await searchInput.trigger('keydown', { key: 'Enter' })
    await nextTick()
    expect(selected.value).toBe('')

    let treePropsLoadCalled = 0
    const propPassWrapper = mount(TreeList, {
      props: {
        data: [{ id: 'N', label: 'N' }],
        treeProps: {
          asyncParentIds: ['N'],
          fallbackHeight: 91,
          loadData: async () => {
            treePropsLoadCalled += 1
            throw new Error('kb-load-fail')
          },
        },
      },
    })
    await propPassWrapper.trigger('keydown', { key: 'ArrowDown' })
    await propPassWrapper.trigger('keydown', { key: 'ArrowRight' })
    await new Promise((r) => setTimeout(r, 0))
    expect(treePropsLoadCalled).toBe(1)
  })
})
