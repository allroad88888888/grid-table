import { ROOT } from './const'

export type InsertPosition = 'before' | 'after' | 'child-first' | 'child-last'

export interface InsertNodeParams {
  currentId: string
  newId: string
  position: InsertPosition
  relation: Record<string, string[]>
  parentMap: Record<string, string>
  root?: string
}

export function insertNodeInTree(params: InsertNodeParams): {
  relation: Record<string, string[]>
  parentMap: Record<string, string>
} {
  const { currentId, newId, position, relation, parentMap, root = ROOT } = params

  const newRelation = { ...relation }
  const newParentMap = { ...parentMap }

  if (position === 'before' || position === 'after') {
    const parentId = parentMap[currentId]

    if (parentId !== undefined) {
      const siblings = newRelation[parentId] || []
      const currentIndex = siblings.indexOf(currentId)

      if (currentIndex !== -1) {
        const insertIndex = position === 'before' ? currentIndex : currentIndex + 1
        newRelation[parentId] = [
          ...siblings.slice(0, insertIndex),
          newId,
          ...siblings.slice(insertIndex),
        ]
        newParentMap[newId] = parentId
      }
    } else if (currentId === root) {
      throw new Error(`无法在根节点 ${currentId} 的同级插入新节点，因为没有父节点`)
    } else {
      const rootChildren = newRelation[root] || []
      const currentIndex = rootChildren.indexOf(currentId)

      if (currentIndex !== -1) {
        const insertIndex = position === 'before' ? currentIndex : currentIndex + 1
        newRelation[root] = [
          ...rootChildren.slice(0, insertIndex),
          newId,
          ...rootChildren.slice(insertIndex),
        ]
      }
    }
  } else if (position === 'child-first' || position === 'child-last') {
    const children = newRelation[currentId] || []

    if (position === 'child-first') {
      newRelation[currentId] = Array.from(new Set([newId, ...children]))
    } else {
      newRelation[currentId] = Array.from(new Set([...children, newId]))
    }

    if (currentId !== root) {
      newParentMap[newId] = currentId
    }
  }

  return {
    relation: newRelation,
    parentMap: newParentMap,
  }
}

export interface BatchInsertParams {
  insertions: Array<{
    currentId: string
    newId: string
    position: InsertPosition
  }>
  relation: Record<string, string[]>
  parentMap: Record<string, string>
  root?: string
}

export function batchInsertNodes(params: BatchInsertParams): {
  relation: Record<string, string[]>
  parentMap: Record<string, string>
} {
  const { insertions, relation, parentMap, root = ROOT } = params

  let currentRelation = relation
  let currentParentMap = parentMap

  for (const insertion of insertions) {
    const result = insertNodeInTree({
      currentId: insertion.currentId,
      newId: insertion.newId,
      position: insertion.position,
      relation: currentRelation,
      parentMap: currentParentMap,
      root,
    })
    currentRelation = result.relation
    currentParentMap = result.parentMap
  }

  return {
    relation: currentRelation,
    parentMap: currentParentMap,
  }
}
