import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it } from 'vitest'
import { nextTick, ref } from 'vue'
import { TreeList, type TreeNode } from '../src'

beforeAll(() => {
  class MockResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver
})

describe('@grid-tree-vue/select cascade indeterminate regressions', () => {
  it('keeps cascade checked and indeterminate mutually exclusive across disabled leaves and disabled intermediate parents', async () => {
    const mixedTree: TreeNode[] = [
      {
        id: 'parent-1',
        label: '父节点',
        children: [
          { id: 'c-enabled', label: '可选子' },
          { id: 'c-disabled', label: '禁用子', disabled: true },
        ],
      },
    ]
    const mixedVal = ref<string[]>([])
    const cascadeWrapper = mount(TreeList, {
      props: {
        data: mixedTree,
        multiple: true,
        checkStrictly: false,
        modelValue: mixedVal.value,
        'onUpdate:modelValue': (v) => {
          mixedVal.value = v as string[]
          void cascadeWrapper.setProps({ modelValue: v as string[] })
        },
      },
    })
    await cascadeWrapper.find('[data-tree-id="c-enabled"] .tree-select-node').trigger('click')
    await nextTick()
    expect(mixedVal.value).toEqual(['c-enabled', 'parent-1'])
    const parentCb = cascadeWrapper.find('[data-tree-id="parent-1"] .tree-select-node-checkbox').element as HTMLInputElement
    expect(parentCb.checked).toBe(true)
    expect(parentCb.indeterminate).toBe(false)

    const nestedDisabledTree: TreeNode[] = [
      {
        id: 'P',
        label: 'P',
        children: [
          { id: 'A', label: 'A' },
          {
            id: 'D',
            label: 'D',
            disabled: true,
            children: [{ id: 'X', label: 'X' }, { id: 'Y', label: 'Y' }],
          },
        ],
      },
    ]
    const nestedVal = ref<string[]>([])
    const nestedWrapper = mount(TreeList, {
      props: {
        data: nestedDisabledTree,
        multiple: true,
        checkStrictly: false,
        treeProps: { expandLevel: 3 },
        modelValue: nestedVal.value,
        'onUpdate:modelValue': (v) => {
          nestedVal.value = v as string[]
          void nestedWrapper.setProps({ modelValue: v as string[] })
        },
      },
    })
    await nestedWrapper.find('[data-tree-id="A"] .tree-select-node').trigger('click')
    await nextTick()
    await nestedWrapper.find('[data-tree-id="X"] .tree-select-node').trigger('click')
    await nextTick()
    const pCb = nestedWrapper.find('[data-tree-id="P"] .tree-select-node-checkbox').element as HTMLInputElement
    expect(pCb.checked).toBe(false)
    expect(pCb.indeterminate).toBe(true)

    await nestedWrapper.find('[data-tree-id="Y"] .tree-select-node').trigger('click')
    await nextTick()
    expect(pCb.checked).toBe(true)
    expect(pCb.indeterminate).toBe(false)

    const soleDisabledTree: TreeNode[] = [
      {
        id: 'P',
        label: 'P',
        children: [
          {
            id: 'D',
            label: 'D',
            disabled: true,
            children: [{ id: 'X', label: 'X' }, { id: 'Y', label: 'Y' }],
          },
        ],
      },
    ]
    const soleVal = ref<string[]>([])
    const soleWrapper = mount(TreeList, {
      props: {
        data: soleDisabledTree,
        multiple: true,
        checkStrictly: false,
        treeProps: { expandLevel: 3 },
        modelValue: soleVal.value,
        'onUpdate:modelValue': (v) => {
          soleVal.value = v as string[]
          void soleWrapper.setProps({ modelValue: v as string[] })
        },
      },
    })
    await soleWrapper.find('[data-tree-id="P"] .tree-select-node').trigger('click')
    await nextTick()
    expect(soleVal.value).toEqual(['P', 'X', 'Y'])
    const solePCb = soleWrapper.find('[data-tree-id="P"] .tree-select-node-checkbox').element as HTMLInputElement
    expect(solePCb.checked).toBe(true)
    expect(solePCb.indeterminate).toBe(false)

    await soleWrapper.find('[data-tree-id="X"] .tree-select-node').trigger('click')
    await nextTick()
    expect(soleVal.value).toEqual(['Y'])
    expect(solePCb.checked).toBe(false)
    expect(solePCb.indeterminate).toBe(true)
  })
})
