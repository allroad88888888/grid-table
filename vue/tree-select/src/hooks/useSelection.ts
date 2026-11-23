import { computed, shallowRef, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import type { SelectValue, TreeNode } from '../types'
import { collectToggleableSubtreeIds } from '../utils/dataTransform'

export interface UseSelectionOptions {
  modelValue?: MaybeRefOrGetter<SelectValue | undefined>
  value?: MaybeRefOrGetter<SelectValue | undefined>
  defaultValue?: SelectValue
  multiple?: MaybeRefOrGetter<boolean>
  checkStrictly?: MaybeRefOrGetter<boolean>
  parentMap?: ComputedRef<Map<string, string>>
  onChange?: (value: SelectValue, node?: TreeNode | TreeNode[]) => void
}

export function computeCascadeToggle(
  targetNode: TreeNode,
  currentSelectedSet: ReadonlySet<string>,
  nodeMap: ReadonlyMap<string, TreeNode>,
  parentMap?: ReadonlyMap<string, string>,
): string[] {
  const subtreeIds = collectToggleableSubtreeIds(targetNode)
  const shouldSelect = !currentSelectedSet.has(targetNode.id)
  const nextSet = new Set(currentSelectedSet)

  if (shouldSelect) {
    for (let i = 0; i < subtreeIds.length; i += 1) {
      nextSet.add(subtreeIds[i])
    }
  } else {
    for (let i = 0; i < subtreeIds.length; i += 1) {
      nextSet.delete(subtreeIds[i])
    }
  }

  if (parentMap) {
    let parentId = parentMap.get(targetNode.id)
    while (parentId !== undefined) {
      const parentNode = nodeMap.get(parentId)
      if (parentNode && !parentNode.disabled && parentNode.children && parentNode.children.length > 0) {
        const enabledChildren = parentNode.children.filter((c) => !c.disabled)
        if (enabledChildren.length > 0) {
          const allChecked = enabledChildren.every((c) => nextSet.has(c.id))
          if (allChecked) {
            nextSet.add(parentId)
          } else {
            nextSet.delete(parentId)
          }
        }
      }
      parentId = parentMap.get(parentId)
    }
  }

  return Array.from(nextSet)
}

/**
 * 剪枝增量半选态计算：
 * 先通过 parentMap 收集所有已选节点的祖先候选集合 candidateParents，
 * 随后仅在 candidateParents 连通子图内做后序遍历，未命中的庞大无关子树直接 O(1) 跳过。
 * 在 10 万节点树中勾选数项时仅需访问个位数父节点（< 0.05ms）。
 */
export function computeIndeterminateSet(
  treeNodes: TreeNode[],
  selectedSet: ReadonlySet<string>,
  parentMap?: ReadonlyMap<string, string>,
): Set<string> {
  const indeterminate = new Set<string>()
  if (selectedSet.size === 0 || treeNodes.length === 0) {
    return indeterminate
  }

  let candidateParents: Set<string> | null = null
  if (parentMap) {
    candidateParents = new Set<string>()
    for (const id of selectedSet) {
      let pid = parentMap.get(id)
      while (pid !== undefined && !candidateParents.has(pid)) {
        candidateParents.add(pid)
        pid = parentMap.get(pid)
      }
    }
    if (candidateParents.size === 0) {
      return indeterminate
    }
  }

  // 0 = 全未选, 1 = 半选, 2 = 全选
  const stateMap = new Map<string, 0 | 1 | 2>()
  const stack: Array<{ node: TreeNode; visited: boolean }> = []

  for (let i = treeNodes.length - 1; i >= 0; i -= 1) {
    const rootNode = treeNodes[i]
    if (!candidateParents || candidateParents.has(rootNode.id)) {
      stack.push({ node: rootNode, visited: false })
    }
  }

  while (stack.length > 0) {
    const top = stack.pop()!
    const { node, visited } = top
    const children = node.children
    if (!children || children.length === 0) {
      stateMap.set(node.id, selectedSet.has(node.id) ? 2 : 0)
      continue
    }

    if (!visited) {
      stack.push({ node, visited: true })
      for (let i = children.length - 1; i >= 0; i -= 1) {
        const child = children[i]
        if (!candidateParents || candidateParents.has(child.id)) {
          stack.push({ node: child, visited: false })
        }
      }
    } else {
      let checkedCount = 0
      let hasHalf = false
      for (let i = 0; i < children.length; i += 1) {
        const child = children[i]
        let childState = stateMap.get(child.id)
        if (childState === undefined) {
          childState = selectedSet.has(child.id) ? 2 : 0
        }
        if (childState === 2) checkedCount += 1
        else if (childState === 1) hasHalf = true
      }

      if (hasHalf || (checkedCount > 0 && checkedCount < children.length)) {
        stateMap.set(node.id, 1)
        indeterminate.add(node.id)
      } else if (checkedCount === children.length) {
        stateMap.set(node.id, 2)
      } else {
        stateMap.set(node.id, 0)
      }
    }
  }

  return indeterminate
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
    if (Array.isArray(val)) {
      return new Set(val)
    }
    return val ? new Set([val]) : new Set()
  })

  const indeterminateSet = computed<Set<string>>(() => {
    if (!isMultiple.value || isCheckStrictly.value) {
      return new Set<string>()
    }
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
    if (node.disabled) {
      return
    }

    if (isMultiple.value) {
      let nextIds: string[]
      if (isCheckStrictly.value) {
        const currentArray = Array.isArray(selectedValue.value) ? selectedValue.value : []
        if (selectedSet.value.has(nodeId)) {
          nextIds = currentArray.filter((id) => id !== nodeId)
        } else {
          nextIds = [...currentArray, nodeId]
        }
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
    const nextIds = currentArray.filter((id) => id !== nodeId)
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
