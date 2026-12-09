import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import GridTree, { type GridTreeExpose, type Relation } from '../src'

beforeAll(() => {
  class MockResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver
})

describe('@grid-tree-vue/core async loadData & incremental sync', () => {
  it('preserves existing expand/collapse state across concurrent async loadData and lazy grandchildren', async () => {
    const relation = ref<Relation>({
      ROOT: ['branch-A', 'branch-B', 'lazy-C', 'lazy-D'],
      'branch-A': ['A-1'],
      'A-1': ['A-1-leaf'],
      'branch-B': ['B-1'],
      'B-1': ['B-1-leaf'],
    })
    const asyncParentIds = ref<string[]>(['lazy-C', 'lazy-D'])

    const resolvers = new Map<string, () => void>()
    const loadData = (id: string) =>
      new Promise<void>((resolve) => {
        resolvers.set(id, () => {
          resolve()
          if (id === 'lazy-C') {
            relation.value = { ...relation.value, 'lazy-C': ['C-1', 'C-2'] }
            asyncParentIds.value = asyncParentIds.value.filter((x) => x !== 'lazy-C').concat('C-1')
          } else if (id === 'lazy-D') {
            relation.value = { ...relation.value, 'lazy-D': ['D-1'] }
            asyncParentIds.value = asyncParentIds.value.filter((x) => x !== 'lazy-D')
          }
        })
      })

    const wrapper = mount(
      defineComponent({
        setup() {
          return () =>
            h(GridTree, {
              relation: relation.value,
              asyncParentIds: asyncParentIds.value,
              loadData,
              expendLevel: 1,
              minLengthExpandAll: 0,
              size: 32,
              fallbackHeight: 400,
            })
        },
      }),
    )

    await wrapper.find('[data-tree-id="A-1"] .grid-tree-arrow').trigger('click')
    await wrapper.find('[data-tree-id="branch-B"] .grid-tree-arrow').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-tree-id="A-1-leaf"]').exists()).toBe(true)
    expect(wrapper.find('[data-tree-id="B-1"]').exists()).toBe(false)

    await wrapper.find('[data-tree-id="lazy-C"] .grid-tree-arrow').trigger('click')
    await wrapper.find('[data-tree-id="lazy-D"] .grid-tree-arrow').trigger('click')

    resolvers.get('lazy-C')?.()
    await nextTick()
    await nextTick()
    expect(wrapper.find('[data-tree-id="A-1-leaf"]').exists()).toBe(true)
    expect(wrapper.find('[data-tree-id="B-1"]').exists()).toBe(false)
    expect(wrapper.find('[data-tree-id="C-1"]').attributes('aria-expanded')).toBe('false')

    resolvers.get('lazy-D')?.()
    await nextTick()
    await nextTick()
    expect(wrapper.find('[data-tree-id="D-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-tree-id="A-1-leaf"]').exists()).toBe(true)
    expect(wrapper.find('[data-tree-id="B-1"]').exists()).toBe(false)
  })

  it('cleans up lazy loading state on failure or 0 children without breaking future relation resets', async () => {
    const relation = ref<Relation>({
      ROOT: ['branch-A', 'lazy-empty', 'lazy-fail'],
      'branch-A': ['A-1'],
      'A-1': ['A-1-leaf'],
    })
    const asyncParentIds = ref<string[]>(['lazy-empty', 'lazy-fail'])

    const loadData = async (id: string) => {
      if (id === 'lazy-fail') throw new Error('network error')
      asyncParentIds.value = asyncParentIds.value.filter((x) => x !== id)
    }

    const wrapper = mount(
      defineComponent({
        setup() {
          return () =>
            h(GridTree, {
              relation: relation.value,
              asyncParentIds: asyncParentIds.value,
              loadData,
              expendLevel: 1,
              minLengthExpandAll: 0,
              size: 32,
              fallbackHeight: 360,
            })
        },
      }),
    )
    const treeVm = wrapper.findComponent(GridTree).vm as unknown as GridTreeExpose

    await wrapper.find('[data-tree-id="A-1"] .grid-tree-arrow').trigger('click')
    await nextTick()
    await wrapper.find('[data-tree-id="lazy-empty"] .grid-tree-arrow').trigger('click')
    await nextTick()
    await nextTick()
    expect(wrapper.find('[data-tree-id="lazy-empty"] .grid-tree-arrow').exists()).toBe(false)

    await expect(treeVm.toggleItem('lazy-fail')).rejects.toThrow('network error')
    await nextTick()
    expect(wrapper.find('[data-tree-id="lazy-fail"]').attributes('aria-expanded')).toBe('false')

    relation.value = { ROOT: ['new-root-1'], 'new-root-1': ['new-sub-1'], 'new-sub-1': ['new-leaf-1'] }
    asyncParentIds.value = []
    await nextTick()
    expect(wrapper.find('[data-tree-id="new-sub-1"]').exists()).toBe(true)
    expect(wrapper.find('[data-tree-id="new-leaf-1"]').exists()).toBe(false)
  })

  it('preserves manual collapse on incremental relation updates, tracks reactive push/splice, and swallows UI click reject', async () => {
    const relation = ref<Relation>({
      ROOT: ['P', 'Q', 'Q-fail'],
      P: ['p-1'],
      Q: ['q-1'],
    })
    const asyncParentIds = ref<string[]>(['Q-fail'])

    const wrapper = mount(
      defineComponent({
        setup() {
          return () =>
            h(GridTree, {
              relation: relation.value,
              asyncParentIds: asyncParentIds.value,
              loadData: async () => {
                throw new Error('ui-click-fail')
              },
              expendLevel: 2,
              minLengthExpandAll: 0,
              size: 32,
              fallbackHeight: 360,
            })
        },
      }),
    )

    await wrapper.find('[data-tree-id="P"] .grid-tree-arrow').trigger('click')
    await nextTick()
    relation.value = { ...relation.value, P: ['p-1', 'p-2'] }
    await nextTick()
    expect(wrapper.find('[data-tree-id="p-2"]').exists()).toBe(false)

    await wrapper.find('[data-tree-id="Q-fail"] .grid-tree-arrow').trigger('click')
    await new Promise((r) => setTimeout(r, 0))
    await nextTick()
    expect(wrapper.find('[data-tree-id="Q-fail"]').attributes('aria-expanded')).toBe('false')

    relation.value.Q.push('q-2')
    await nextTick()
    expect(wrapper.find('[data-tree-id="q-2"]').exists()).toBe(true)

    relation.value.Q.splice(1, 1, 'q-2-replaced')
    await nextTick()
    expect(wrapper.find('[data-tree-id="q-2"]').exists()).toBe(false)
    expect(wrapper.find('[data-tree-id="q-2-replaced"]').exists()).toBe(true)

    const emptyToParentRel = ref<Relation>({ ROOT: ['X'], X: [] })
    const zeroWrapper = mount(
      defineComponent({
        setup() {
          return () =>
            h(GridTree, {
              relation: emptyToParentRel.value,
              expendLevel: 0,
              minLengthExpandAll: 0,
              size: 32,
              fallbackHeight: 300,
            })
        },
      }),
    )
    emptyToParentRel.value = { ROOT: ['X'], X: ['L'] }
    await nextTick()
    expect(zeroWrapper.find('[data-tree-id="L"]').exists()).toBe(false)
  })

  it('auto-expands previously auto-collapsed nodes when tree shrinks below minLengthExpandAll while keeping manual collapses', async () => {
    const relation = ref<Relation>({
      ROOT: ['A', 'B', 'C', 'D'],
      A: ['A1'],
      A1: ['A1-leaf'],
      B: ['B1'],
      B1: ['B1-leaf'],
      C: ['C1', 'C2'],
      D: ['D1', 'D2'],
    })

    const wrapper = mount(
      defineComponent({
        setup() {
          return () =>
            h(GridTree, {
              relation: relation.value,
              expendLevel: 1,
              minLengthExpandAll: 8,
              size: 32,
              fallbackHeight: 400,
            })
        },
      }),
    )

    // 初始节点数 >= 8：A1、B1 按 expendLevel=1 自动折叠
    expect(wrapper.find('[data-tree-id="A1-leaf"]').exists()).toBe(false)
    expect(wrapper.find('[data-tree-id="B1-leaf"]').exists()).toBe(false)

    // 用户手动折叠 B
    await wrapper.find('[data-tree-id="B"] .grid-tree-arrow').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-tree-id="B1"]').exists()).toBe(false)

    // 树规模缩小至 5 个节点（< minLengthExpandAll=8）：自动折叠的 A1 应展开，而用户手动折叠的 B 仍保持折叠
    relation.value = {
      ROOT: ['A', 'B'],
      A: ['A1'],
      A1: ['A1-leaf'],
      B: ['B1'],
    }
    await nextTick()
    expect(wrapper.find('[data-tree-id="A1-leaf"]').exists()).toBe(true)
    expect(wrapper.find('[data-tree-id="B1"]').exists()).toBe(false)

    // 树规模重新增长越过 minLengthExpandAll=8 阈值：未手动展开的深层节点 A1 应恢复按 expendLevel=1 折叠
    relation.value = {
      ROOT: ['A', 'B', 'C', 'D'],
      A: ['A1'],
      A1: ['A1-leaf'],
      B: ['B1'],
      C: ['C1', 'C2'],
      D: ['D1', 'D2'],
    }
    await nextTick()
    expect(wrapper.find('[data-tree-id="A1-leaf"]').exists()).toBe(false)
    expect(wrapper.find('[data-tree-id="B1"]').exists()).toBe(false)
  })
})
