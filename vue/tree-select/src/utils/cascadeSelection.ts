import type { TreeNode } from '../types'
import { collectToggleableSubtreeIds } from './dataTransform'

/**
 * 收集父节点下所有“有效可选单元”（直接未禁用子节点，或穿透禁用中间父节点找到的未禁用后代），
 * 与 collectToggleableSubtreeIds 的向下级联语义严格对齐。
 */
function collectEffectiveToggleableChildren(parentNode: TreeNode): TreeNode[] {
  const units: TreeNode[] = []
  const children = parentNode.children
  if (!children || children.length === 0) return units

  const stack: TreeNode[] = []
  for (let i = children.length - 1; i >= 0; i -= 1) {
    stack.push(children[i])
  }
  while (stack.length > 0) {
    const curr = stack.pop()!
    if (!curr.disabled) {
      units.push(curr)
    } else if (curr.children && curr.children.length > 0) {
      for (let i = curr.children.length - 1; i >= 0; i -= 1) {
        stack.push(curr.children[i])
      }
    }
  }
  return units
}

function hasEnabledDescendant(node: TreeNode): boolean {
  const children = node.children
  if (!children || children.length === 0) return false
  const stack: TreeNode[] = []
  for (let i = children.length - 1; i >= 0; i -= 1) {
    stack.push(children[i])
  }
  while (stack.length > 0) {
    const curr = stack.pop()!
    if (!curr.disabled) return true
    if (curr.children && curr.children.length > 0) {
      for (let i = curr.children.length - 1; i >= 0; i -= 1) {
        stack.push(curr.children[i])
      }
    }
  }
  return false
}

export function computeCascadeToggle(
  targetNode: TreeNode,
  currentSelectedSet: ReadonlySet<string>,
  nodeMap: ReadonlyMap<string, TreeNode>,
  parentMap?: ReadonlyMap<string, string>,
  forceSelect?: boolean,
): string[] {
  const subtreeIds = collectToggleableSubtreeIds(targetNode)
  const shouldSelect = forceSelect ?? !currentSelectedSet.has(targetNode.id)
  const nextSet = new Set(currentSelectedSet)

  if (shouldSelect) {
    for (let i = 0; i < subtreeIds.length; i += 1) {
      nextSet.add(subtreeIds[i])
    }
  } else {
    nextSet.delete(targetNode.id)
    for (let i = 0; i < subtreeIds.length; i += 1) {
      nextSet.delete(subtreeIds[i])
    }
  }

  if (parentMap) {
    let parentId = parentMap.get(targetNode.id)
    while (parentId !== undefined) {
      const parentNode = nodeMap.get(parentId)
      if (parentNode && !parentNode.disabled && parentNode.children && parentNode.children.length > 0) {
        const toggleableUnits = collectEffectiveToggleableChildren(parentNode)
        if (toggleableUnits.length > 0) {
          const allChecked = toggleableUnits.every((c) => nextSet.has(c.id))
          if (allChecked) nextSet.add(parentId)
          else nextSet.delete(parentId)
        }
      }
      parentId = parentMap.get(parentId)
    }
  }

  return Array.from(nextSet)
}

export function computeCascadeRemove(
  nodeId: string,
  currentSelectedIds: readonly string[],
  nodeMap: ReadonlyMap<string, TreeNode>,
  parentMap?: ReadonlyMap<string, string>,
): string[] {
  const targetNode = nodeMap.get(nodeId)
  if (!targetNode) {
    return currentSelectedIds.filter((id) => id !== nodeId)
  }
  return computeCascadeToggle(targetNode, new Set(currentSelectedIds), nodeMap, parentMap, false)
}

/**
 * 剪枝增量半选态计算：先通过 parentMap 收集祖先候选集合，仅遍历命中分支。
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

  const stateMap = new Map<string, -1 | 0 | 1 | 2>()
  const stack: Array<{ node: TreeNode; visited: boolean }> = []

  for (let i = treeNodes.length - 1; i >= 0; i -= 1) {
    const rootNode = treeNodes[i]
    if (!candidateParents || candidateParents.has(rootNode.id)) {
      stack.push({ node: rootNode, visited: false })
    }
  }

  while (stack.length > 0) {
    const { node, visited } = stack.pop()!
    const children = node.children
    if (!children || children.length === 0) {
      stateMap.set(node.id, node.disabled ? -1 : selectedSet.has(node.id) ? 2 : 0)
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
      let activeTotal = 0
      let activeFull = 0
      let hasHalf = false

      for (let i = 0; i < children.length; i += 1) {
        const child = children[i]
        let childState = stateMap.get(child.id)
        if (childState === undefined) {
          if (!child.disabled) {
            childState = selectedSet.has(child.id) ? 2 : 0
          } else {
            childState = hasEnabledDescendant(child) ? 0 : -1
          }
        }
        if (childState === -1) continue
        activeTotal += 1
        if (childState === 1) hasHalf = true
        else if (childState === 2) activeFull += 1
      }

      if (activeTotal === 0) {
        stateMap.set(node.id, node.disabled ? -1 : selectedSet.has(node.id) ? 2 : 0)
      } else if (hasHalf || (activeFull > 0 && activeFull < activeTotal)) {
        stateMap.set(node.id, 1)
        if (!selectedSet.has(node.id)) indeterminate.add(node.id)
      } else if (activeFull === activeTotal) {
        stateMap.set(node.id, 2)
      } else {
        stateMap.set(node.id, 0)
      }
    }
  }

  return indeterminate
}
