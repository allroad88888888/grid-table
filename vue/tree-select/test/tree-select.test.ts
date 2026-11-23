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

describe('@grid-tree-vue/select', () => {
  it('converts nested nodes to relation, filters branches, and calculates adaptive tags', () => {
    const data = createMockData()
    const rel = convertNodesToRelation(data, false, '_ROOT')
    expect(rel._ROOT).toEqual(['dept-fe', 'dept-be'])
    expect(rel['dept-fe']).toEqual(['fe-infra', 'fe-biz', 'fe-legacy'])

    const filtered = filterTreeNodes(data, '存储')
    expect(filtered).toHaveLength(1)
    expect(filtered[0].id).toBe('dept-be')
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
      slots: {
        notFound: () => '空空如也',
      },
    })

    expect(wrapper.find('.tree-select-empty').text()).toBe('空空如也')

    await wrapper.setProps({ data: createMockData() })
    await nextTick()
    expect(wrapper.find('.tree-select-empty').exists()).toBe(false)
    expect(wrapper.find('.grid-tree-container').exists()).toBe(true)

    // 点击禁用项不应生效
    await wrapper.find('[data-tree-id="fe-legacy"] .tree-select-node').trigger('click')
    expect(selected.value).toBe('')

    // 点击正常节点触发单选更新
    await wrapper.find('[data-tree-id="fe-infra"] .tree-select-node').trigger('click')
    expect(selected.value).toBe('fe-infra')
  })

  it('supports parent-child cascade check (checkStrictly: false) and confirmSelect mode in TreeSelect', async () => {
    const confirmed = ref<string[]>([])
    const wrapper = mount(TreeSelect, {
      props: {
        data: createMockData(),
        modelValue: confirmed.value,
        multiple: true,
        checkStrictly: false,
        confirmSelect: true,
        renderInline: true,
        showSelectedPanel: true,
        'onUpdate:modelValue': (v) => {
          confirmed.value = v as string[]
          void wrapper.setProps({ modelValue: v as string[] })
        },
      },
    })

    // 打开下拉框
    await wrapper.find('.tree-select-selector').trigger('click')
    await nextTick()
    expect(wrapper.find('.tree-select-dropdown-inline').exists()).toBe(true)

    // 勾选父节点“前端研发部”，级联选中两个未禁用子节点 + 父节点本身（共 3 项），此时未点确定外部暂不提交
    await wrapper.find('[data-tree-id="dept-fe"] .tree-select-node').trigger('click')
    await nextTick()
    expect(confirmed.value).toEqual([])
    expect(wrapper.find('.tree-select-selected-panel-count').text()).toBe('(3)')

    // 点击取消按钮应回滚临时勾选
    await wrapper.find('.tree-select-dropdown-footer-cancel').trigger('click')
    await nextTick()
    expect(confirmed.value).toEqual([])
    expect(wrapper.find('.tree-select-dropdown-inline').exists()).toBe(false)

    // 再次打开并勾选后点击确定按钮提交
    await wrapper.find('.tree-select-selector').trigger('click')
    await nextTick()
    await wrapper.find('[data-tree-id="dept-be"] .tree-select-node').trigger('click')
    await nextTick()
    await wrapper.find('.tree-select-dropdown-footer-confirm').trigger('click')
    await nextTick()

    expect(confirmed.value).toEqual(['dept-be', 'be-storage', 'be-compute'])
    expect(wrapper.findAll('.tree-select-tag').length).toBeGreaterThan(0)
  })

  it('supports keyboard navigation (ArrowDown/ArrowLeft/ArrowRight/Enter), async loadData, pruned indeterminate, and bottom auto-flip', async () => {
    // 1. 验证剪枝版 computeIndeterminateSet 在多层父子节点上的准确性
    const mockTree = createMockData()
    const { parentMap } = buildNodeMaps(mockTree)
    const halfSet = computeIndeterminateSet(mockTree, new Set(['fe-infra']), parentMap)
    expect(halfSet.has('dept-fe')).toBe(true)
    expect(halfSet.has('dept-be')).toBe(false)

    // 2. 验证全键盘导航（自动跳过 disabled 节点并用 Enter 选中）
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
    await kbList.trigger('keydown', { key: 'ArrowDown' }) // dept-fe
    await kbList.trigger('keydown', { key: 'ArrowDown' }) // fe-infra
    await kbList.trigger('keydown', { key: 'Enter' })
    expect(kbSelected.value).toBe('fe-infra')

    // 3. 验证异步懒加载 loadData
    const lazyData = ref<TreeNode[]>([{ id: 'region-1', label: '华东区', isLeaf: false }])
    const lazyList = mount(TreeList, {
      props: {
        data: lazyData.value,
        loadData: async (node) => [{ id: `${node.id}-zone-a`, label: '可用区A', isLeaf: true }],
      },
    })
    expect(lazyList.find('[data-tree-id="region-1"] .grid-tree-arrow').exists()).toBe(true)
    await lazyList.find('[data-tree-id="region-1"] .grid-tree-arrow').trigger('click')
    await nextTick()
    await nextTick()
    expect(lazyList.find('[data-tree-id="region-1-zone-a"]').exists()).toBe(true)

    // 4. 验证靠近视口底部时 Dropdown 自动向上翻转（data-placement="top"）
    const selectWrapper = mount(TreeSelect, {
      attachTo: document.body,
      props: {
        data: mockTree,
        dropdownMaxHeight: 260,
      },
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
    const portalDropdown = document.body.querySelector('.tree-select-dropdown[data-placement]')
    expect(portalDropdown?.getAttribute('data-placement')).toBe('top')
    selectWrapper.unmount()
  })
})
