import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it } from 'vitest'
import { nextTick, ref } from 'vue'
import { TreeSelect, type TreeNode } from '../src'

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

describe('@grid-tree-vue/select dropdown, confirmSelect, keyboard, and cascade remove', () => {
  it('supports parent-child cascade check and confirmSelect commit/cancel in TreeSelect', async () => {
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

    await wrapper.find('.tree-select-selector').trigger('click')
    await nextTick()
    await wrapper.find('[data-tree-id="dept-fe"] .tree-select-node').trigger('click')
    await nextTick()
    expect(confirmed.value).toEqual([])
    expect(wrapper.find('.tree-select-selected-panel-count').text()).toBe('(3)')

    await wrapper.find('.tree-select-dropdown-footer-cancel').trigger('click')
    await nextTick()
    expect(confirmed.value).toEqual([])

    await wrapper.find('.tree-select-selector').trigger('click')
    await nextTick()
    await wrapper.find('[data-tree-id="dept-be"] .tree-select-node').trigger('click')
    await nextTick()
    await wrapper.find('.tree-select-dropdown-footer-confirm').trigger('click')
    await nextTick()
    expect(confirmed.value).toEqual(['dept-be', 'be-storage', 'be-compute'])
  })

  it('handles keyboard navigation from search input once in both portal and renderInline modes', async () => {
    const inlineSelected = ref<string[]>([])
    const inlineWrapper = mount(TreeSelect, {
      props: {
        data: createMockData(),
        modelValue: inlineSelected.value,
        multiple: true,
        showSearch: true,
        renderInline: true,
        defaultOpen: true,
        'onUpdate:modelValue': (v) => {
          inlineSelected.value = v as string[]
          void inlineWrapper.setProps({ modelValue: v as string[] })
        },
      },
    })
    await nextTick()

    const inlineInput = inlineWrapper.find('.tree-select-search-input')
    await inlineInput.trigger('keydown', { key: 'ArrowDown' })
    await nextTick()
    expect(inlineWrapper.find('[data-tree-id="dept-fe"] .tree-select-node-active').exists()).toBe(true)

    await inlineInput.trigger('keydown', { key: 'ArrowLeft' })
    await nextTick()
    expect(inlineWrapper.find('[data-tree-id="fe-infra"]').exists()).toBe(true)

    await inlineInput.trigger('keydown', { key: 'ArrowDown' })
    await inlineInput.trigger('keydown', { key: 'Enter' })
    await nextTick()
    expect(inlineSelected.value).toEqual(['fe-infra'])

    const portalSelected = ref<string[]>([])
    const portalWrapper = mount(TreeSelect, {
      attachTo: document.body,
      props: {
        data: createMockData(),
        modelValue: portalSelected.value,
        multiple: true,
        showSearch: true,
        renderInline: false,
        defaultOpen: true,
        'onUpdate:modelValue': (v) => {
          portalSelected.value = v as string[]
          void portalWrapper.setProps({ modelValue: v as string[] })
        },
      },
    })
    await nextTick()

    const portalInputEl = document.body.querySelector('.tree-select-search-input') as HTMLInputElement
    portalInputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))
    await nextTick()
    portalInputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))
    await nextTick()
    expect(document.body.querySelector('[data-tree-id="fe-infra"]')).not.toBeNull()
    portalInputEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    await nextTick()
    expect(portalSelected.value).toEqual(['dept-fe'])
    portalWrapper.unmount()
  })

  it('cascades uncheck on Selector tag remove and SelectedPanel remove in normal and confirmSelect modes', async () => {
    const normalVal = ref<string[]>([])
    const normalWrapper = mount(TreeSelect, {
      props: {
        data: createMockData(),
        modelValue: normalVal.value,
        multiple: true,
        checkStrictly: false,
        confirmSelect: false,
        renderInline: true,
        showSelectedPanel: true,
        defaultOpen: true,
        maxTagCount: 10,
        'onUpdate:modelValue': (v) => {
          normalVal.value = v as string[]
          void normalWrapper.setProps({ modelValue: v as string[] })
        },
      },
    })
    await nextTick()

    await normalWrapper.find('[data-tree-id="dept-be"] .tree-select-node').trigger('click')
    await nextTick()
    const storageTag = normalWrapper.findAll('.tree-select-tag').find((t) => t.text().includes('分布式存储组'))!
    await storageTag.find('.tree-select-tag-close').trigger('click')
    await nextTick()
    expect(normalVal.value).toEqual(['be-compute'])

    const deptBeCb = normalWrapper.find('[data-tree-id="dept-be"] .tree-select-node-checkbox').element as HTMLInputElement
    expect(deptBeCb.checked).toBe(false)
    expect(deptBeCb.indeterminate).toBe(true)

    await normalWrapper.find('[data-tree-id="dept-be"] .tree-select-node').trigger('click')
    await nextTick()
    const parentPanelItem = normalWrapper.findAll('.tree-select-selected-panel-item').find((i) => i.text().includes('后端平台部'))!
    await parentPanelItem.find('.tree-select-selected-panel-item-remove').trigger('click')
    await nextTick()
    expect(normalVal.value).toEqual([])

    const confirmVal = ref<string[]>([])
    const confirmWrapper = mount(TreeSelect, {
      props: {
        data: createMockData(),
        modelValue: confirmVal.value,
        multiple: true,
        checkStrictly: false,
        confirmSelect: true,
        renderInline: true,
        showSelectedPanel: true,
        defaultOpen: true,
        maxTagCount: 10,
        'onUpdate:modelValue': (v) => {
          confirmVal.value = v as string[]
          void confirmWrapper.setProps({ modelValue: v as string[] })
        },
      },
    })
    await nextTick()

    await confirmWrapper.find('[data-tree-id="dept-be"] .tree-select-node').trigger('click')
    await nextTick()
    await confirmWrapper.find('.tree-select-dropdown-footer-confirm').trigger('click')
    await nextTick()
    expect(confirmVal.value).toEqual(['dept-be', 'be-storage', 'be-compute'])

    const confirmedParentTag = confirmWrapper.findAll('.tree-select-tag').find((t) => t.text().includes('后端平台部'))!
    await confirmedParentTag.find('.tree-select-tag-close').trigger('click')
    await nextTick()
    expect(confirmVal.value).toEqual([])
  })
})
