import { atom } from '@einfach/core'
import type { Id } from '../types'
import { collapseNodeSetAtom, idParentIdMapAtom } from './state'

export const expandParentNodesAtom = atom(null, (getter, setter, id: Id) => {
  const idParentIdMap = getter(idParentIdMapAtom)
  const parentIds: Id[] = []

  let tempId = id
  while (idParentIdMap[tempId]) {
    parentIds.push(idParentIdMap[tempId])
    tempId = idParentIdMap[tempId]
  }

  if (parentIds.length === 0) {
    return
  }

  setter(collapseNodeSetAtom, (prev) => {
    let changed = false
    const newSet = new Set(prev)
    for (const pid of parentIds) {
      if (newSet.delete(pid)) {
        changed = true
      }
    }
    return changed ? newSet : prev
  })
})
