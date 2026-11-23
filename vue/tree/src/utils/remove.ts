import { ROOT } from './const'

export interface RemoveNodeParams {
  nodeId: string
  relation: Record<string, string[]>
  parentMap: Record<string, string>
  root?: string
  cascade?: boolean
}

export function removeNodeFromTree(params: RemoveNodeParams): {
  relation: Record<string, string[]>
  parentMap: Record<string, string>
} {
  const { nodeId, relation, parentMap, root = ROOT, cascade = true } = params

  const newRelation = { ...relation }
  const newParentMap = { ...parentMap }

  const children = newRelation[nodeId] || []
  const parentId = newParentMap[nodeId] || (newRelation[root]?.includes(nodeId) ? root : undefined)

  if (!parentId && !newRelation[nodeId]) {
    return { relation: newRelation, parentMap: newParentMap }
  }

  if (cascade) {
    const stack = [...children]
    const nodesToDelete = [nodeId]
    while (stack.length > 0) {
      const id = stack.pop()!
      nodesToDelete.push(id)
      const sub = newRelation[id]
      if (sub && sub.length > 0) {
        for (let i = 0; i < sub.length; i += 1) {
          stack.push(sub[i])
        }
      }
    }

    for (const id of nodesToDelete) {
      delete newRelation[id]
      delete newParentMap[id]
    }

    if (parentId) {
      newRelation[parentId] = (newRelation[parentId] || []).filter((id) => id !== nodeId)
    }
  } else {
    if (parentId) {
      const parentChildren = [...(newRelation[parentId] || [])]
      const nodeIndex = parentChildren.indexOf(nodeId)

      if (nodeIndex !== -1) {
        parentChildren.splice(nodeIndex, 1, ...children)
      } else {
        parentChildren.push(...children)
      }

      newRelation[parentId] = parentChildren

      for (const childId of children) {
        if (parentId !== root) {
          newParentMap[childId] = parentId
        } else {
          delete newParentMap[childId]
        }
      }
    }

    delete newRelation[nodeId]
    delete newParentMap[nodeId]
  }

  return { relation: newRelation, parentMap: newParentMap }
}

export interface BatchRemoveParams {
  nodeIds: string[]
  relation: Record<string, string[]>
  parentMap: Record<string, string>
  root?: string
  cascade?: boolean
}

export function batchRemoveNodes(params: BatchRemoveParams): {
  relation: Record<string, string[]>
  parentMap: Record<string, string>
} {
  const { nodeIds, relation, parentMap, root = ROOT, cascade = true } = params

  let currentRelation = { ...relation }
  let currentParentMap = { ...parentMap }

  for (const nodeId of nodeIds) {
    const result = removeNodeFromTree({
      nodeId,
      relation: currentRelation,
      parentMap: currentParentMap,
      root,
      cascade,
    })
    currentRelation = result.relation
    currentParentMap = result.parentMap
  }

  return {
    relation: currentRelation,
    parentMap: currentParentMap,
  }
}
