import { computed, shallowRef, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import type { SelectValue, TreeNode } from '../types'
import {
  computeCascadeRemove,
  computeCascadeToggle,
  computeIndeterminateSet,
} from '../utils/cascadeSelection'

export { computeCascadeRemove, computeCascadeToggle, computeIndeterminateSet }

export interface UseSelectionOptions {
  modelValue?: MaybeRefOrGetter<SelectValue | undefined>
  value?: MaybeRefOrGetter<SelectValue | undefined>
  defaultValue?: SelectValue
  multiple?: MaybeRefOrGetter<boolean>
  checkStrictly?: MaybeRefOrGetter<boolean>
  parentMap?: ComputedRef<Map<string, string>>
  onChange?: (value: SelectValue, node?: TreeNode | TreeNode[]) => void
}

export function useSelection(
  treeNodes: ComputedRef<TreeNode[]>,
  nodeMap: ComputedRef<Map<string, TreeNode>>,
  options: UseSelectionOptions = {},
) {
  const isMultiple = computed(() => Boolean(toValue(options.multiple)))
  const isCheckStrictly = computed(() => toValue(options.checkStrictly) ?? true)

  const internalValue = shallowRef<SelectValue>(
    options.defaultValue !== undefined ? options.defaultValue : isMultiple.value ? [] : '',
  )

  const isControlled = computed(
    () => toValue(options.modelValue) !== undefined || toValue(options.value) !== undefined,
  )

  const selectedValue = computed<SelectValue>(() => {
    const mv = toValue(options.modelValue)
    if (mv !== undefined) return mv
    const v = toValue(options.value)
    if (v !== undefined) return v
    return internalValue.value
  })

  const selectedSet = computed<Set<string>>(() => {
    const val = selectedValue.value
    if (Array.isArray(val)) return new Set(val)
    return val ? new Set([val]) : new Set()
  })

  const indeterminateSet = computed<Set<string>>(() => {
    if (!isMultiple.value || isCheckStrictly.value) return new Set<string>()
    return computeIndeterminateSet(treeNodes.value, selectedSet.value, options.parentMap?.value)
  })

  const selectedNodes = computed<TreeNode[]>(() => {
    const map = nodeMap.value
    const val = selectedValue.value
    if (isMultiple.value && Array.isArray(val)) {
      const nodes: TreeNode[] = []
      for (let i = 0; i < val.length; i += 1) {
        const n = map.get(val[i])
        if (n) nodes.push(n)
      }
      return nodes
    }
    if (!isMultiple.value && typeof val === 'string' && val) {
      const n = map.get(val)
      return n ? [n] : []
    }
    return []
  })

  const commitValue = (newValue: SelectValue, newNodes?: TreeNode | TreeNode[]) => {
    if (!isControlled.value) {
      internalValue.value = newValue
    }
    options.onChange?.(newValue, newNodes)
  }

  const handleSelect = (nodeId: string, node: TreeNode) => {
    if (node.disabled) return

    if (isMultiple.value) {
      let nextIds: string[]
      if (isCheckStrictly.value) {
        const currentArray = Array.isArray(selectedValue.value) ? selectedValue.value : []
        nextIds = selectedSet.value.has(nodeId)
          ? currentArray.filter((id) => id !== nodeId)
          : [...currentArray, nodeId]
      } else {
        nextIds = computeCascadeToggle(
          node,
          selectedSet.value,
          nodeMap.value,
          options.parentMap?.value,
        )
      }
      const map = nodeMap.value
      const nextNodes = nextIds.map((id) => map.get(id)).filter(Boolean) as TreeNode[]
      commitValue(nextIds, nextNodes)
    } else {
      commitValue(nodeId, node)
    }
  }

  const removeSingleId = (nodeId: string) => {
    if (!isMultiple.value) {
      commitValue('', undefined)
      return
    }
    const currentArray = Array.isArray(selectedValue.value) ? selectedValue.value : []
    const nextIds = isCheckStrictly.value
      ? currentArray.filter((id) => id !== nodeId)
      : computeCascadeRemove(nodeId, currentArray, nodeMap.value, options.parentMap?.value)
    const map = nodeMap.value
    const nextNodes = nextIds.map((id) => map.get(id)).filter(Boolean) as TreeNode[]
    commitValue(nextIds, nextNodes)
  }

  const handleClear = () => {
    const emptyVal: SelectValue = isMultiple.value ? [] : ''
    commitValue(emptyVal, isMultiple.value ? [] : undefined)
  }

  const displayLabel = computed(() => {
    if (isMultiple.value) {
      return selectedNodes.value.map((n) => n.label).join(', ')
    }
    const val = selectedValue.value
    if (typeof val === 'string' && val) {
      const n = nodeMap.value.get(val)
      return n ? n.label : val
    }
    return ''
  })

  return {
    selectedValue,
    selectedSet,
    indeterminateSet,
    selectedNodes,
    displayLabel,
    handleSelect,
    removeSingleId,
    handleClear,
    commitValue,
  }
}
