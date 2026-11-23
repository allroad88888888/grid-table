import type { Id, Relation } from '../types'

export function format(
  relation: Relation,
  props: {
    root: Id
    showRoot: boolean
    isTiling?: boolean
  },
) {
  const { root, showRoot, isTiling = false } = props

  if (!relation[root] && !showRoot) {
    return {
      root,
      allIds: [] as Id[],
      idParentIdMap: {} as Record<Id, Id>,
      parentIdLevel: {} as Record<Id, number>,
    }
  }

  const stack: { id: Id; level: number }[] = [
    {
      id: root,
      level: showRoot ? 0 : -1,
    },
  ]
  const allIds: Id[] = []
  const idParentIdMap: Record<Id, Id> = {}
  const parentIdLevel: Record<Id, number> = {}
  const visited = new Set<Id>()

  while (stack.length > 0) {
    const next = stack.pop()!
    if (visited.has(next.id)) {
      continue
    }
    visited.add(next.id)

    allIds.push(next.id)
    const children = relation[next.id]

    if (children && children.length > 0) {
      if (!isTiling) {
        parentIdLevel[next.id] = next.level
      }
      const nextLevel = isTiling ? 0 : next.level + 1
      for (let i = children.length - 1; i >= 0; i -= 1) {
        const cId = children[i]
        if (!isTiling) {
          idParentIdMap[cId] = next.id
        }
        stack.push({
          id: cId,
          level: nextLevel,
        })
      }
    }
  }

  if (!showRoot) {
    allIds.shift()
  }

  return {
    root,
    allIds,
    idParentIdMap,
    parentIdLevel,
  }
}
