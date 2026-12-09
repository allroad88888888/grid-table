import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it } from 'vitest'
import { nextTick, ref } from 'vue'
import {
  buildNodeMaps,
  calculateAdaptiveTags,
  computeIndeterminateSet,
  convertNodesToRelation,
  filterTreeNodes,
  TreeList,
  TreeSelect,
  type TreeNode,
} from '../src'

beforeAll(() => {
  class MockResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver
})

const createMockData = (): TreeNode[] => [
  {
    id: 'dept-fe',
    label: '前端研发部',
    children: [
      { id: 'fe-infra', label: '基础架构组' },
      { id: 'fe-biz', label: '核心业务组' },
      { id: 'fe-legacy', label: '历史维护组（冻结）', disabled: true },
    ],
  },
  {
    id: 'dept-be',
    label: '后端平台部',
    children: [
      { id: 'be-storage', label: '分布式存储组' },
      { id: 'be-compute', label: '实时计算组' },
    ],
  },
]

describe('@grid-tree-vue/select core & TreeList', () => {
  it('converts nested nodes to relation, filters branches, and calculates adaptive tags', () => {
    const data = createMockData()
    const rel = convertNodesToRelation(data, false, '_ROOT')
    expect(rel._ROOT).toEqual(['dept-fe', 'dept-be'])
    expect(rel['dept-fe']).toEqual(['fe-infra', 'fe-biz', 'fe-legacy'])

    const filtered = filterTreeNodes(data, '存储')
    expect(filtered).toHaveLength(1)
    expect(filtered[0].children?.map((c) => c.id)).toEqual(['be-storage'])

    const adaptive = calculateAdaptiveTags(
      [
        { id: '1', label: '基础架构组' },
        { id: '2', label: '核心业务组' },
        { id: '3', label: '分布式存储组' },
        { id: '4', label: '实时计算组' },
      ],
      { containerWidth: 220, maxTagCount: 4 },
    )
    expect(adaptive.visibleTagCount).toBeGreaterThanOrEqual(1)
    expect(adaptive.showMoreTag).toBe(true)
  })

  it('transitions cleanly between empty and non-empty TreeList data and supports v-model & disabled items', async () => {
    const selected = ref<string>('')
    const wrapper = mount(TreeList, {
      props: {
        data: [],
        modelValue: selected.value,
        'onUpdate:modelValue': (v) => {
          selected.value = v as string
        },
      },
      slots: { notFound: () => '空空如也' },
    })

    expect(wrapper.find('.tree-select-empty').text()).toBe('空空如也')
    await wrapper.setProps({ data: createMockData() })
    await nextTick()
    expect(wrapper.find('.grid-tree-container').exists()).toBe(true)

    await wrapper.find('[data-tree-id="fe-legacy"] .tree-select-node').trigger('click')
    expect(selected.value).toBe('')
    await wrapper.find('[data-tree-id="fe-infra"] .tree-select-node').trigger('click')
    expect(selected.value).toBe('fe-infra')
  })

  it('supports keyboard navigation, async loadData, pruned indeterminate, and bottom auto-flip', async () => {
    const mockTree = createMockData()
    const { parentMap } = buildNodeMaps(mockTree)
    const halfSet = computeIndeterminateSet(mockTree, new Set(['fe-infra']), parentMap)
    expect(halfSet.has('dept-fe')).toBe(true)
    expect(halfSet.has('dept-be')).toBe(false)

    const kbSelected = ref<string>('')
    const kbList = mount(TreeList, {
      props: {
        data: mockTree,
        modelValue: kbSelected.value,
        'onUpdate:modelValue': (v) => {
          kbSelected.value = v as string
        },
      },
    })
    await kbList.trigger('keydown', { key: 'ArrowDown' })
    await kbList.trigger('keydown', { key: 'ArrowDown' })
    await kbList.trigger('keydown', { key: 'Enter' })
    expect(kbSelected.value).toBe('fe-infra')

    const lazyList = mount(TreeList, {
      props: {
        data: [{ id: 'region-1', label: '华东区', isLeaf: false }],
        loadData: async (node) => [{ id: `${node.id}-zone-a`, label: '可用区A', isLeaf: true }],
      },
    })
    await lazyList.find('[data-tree-id="region-1"] .grid-tree-arrow').trigger('click')
    await nextTick()
    await nextTick()
    expect(lazyList.find('[data-tree-id="region-1-zone-a"]').exists()).toBe(true)

    const selectWrapper = mount(TreeSelect, {
      attachTo: document.body,
      props: { data: mockTree, dropdownMaxHeight: 260 },
    })
    const triggerDiv = selectWrapper.find('.tree-select-dropdown-wrapper > div').element as HTMLElement
    triggerDiv.getBoundingClientRect = () =>
      ({
        top: 720,
        bottom: 752,
        left: 40,
        right: 280,
        width: 240,
        height: 32,
        x: 40,
        y: 720,
        toJSON: () => ({}),
      }) as DOMRect
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 780 })

    await selectWrapper.find('.tree-select-selector').trigger('click')
    await nextTick()
    expect(document.body.querySelector('.tree-select-dropdown[data-placement]')?.getAttribute('data-placement')).toBe('top')
    selectWrapper.unmount()
  })
})
