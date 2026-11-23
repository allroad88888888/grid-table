import { atom, type Getter } from '@einfach/core'
import type { Id } from '../types'
import {
  collapseNodeSetAtom,
  idParentIdMapAtom,
  isTilingAtom,
  parentIdLevelAtom,
  parentSetIdAtom,
  showIdsAtom,
} from './state'

export function getIdByIndex(getter: Getter, index: number): Id {
  return getter(showIdsAtom)[index]
}

export function getLevelById(getter: Getter, id: Id): number {
  if (getter(isTilingAtom)) {
    return 0
  }
  const idParentIdMap = getter(idParentIdMapAtom)
  const parentId = idParentIdMap[id]
  if (parentId === undefined) {
    return 0
  }
  const level = getter(parentIdLevelAtom)[parentId]
  return level === undefined ? 0 : level + 1
}

export function getIdCollapseById(getter: Getter, id: Id): boolean | undefined {
  const parentSetId = getter(parentSetIdAtom)
  if (!parentSetId.has(id)) {
    return undefined
  }
  return getter(collapseNodeSetAtom).has(id)
}

export const onExpandOrCollapseClickAtom = atom(0, (getter, setter, id: Id) => {
  const parentSet = getter(parentSetIdAtom)
  if (!parentSet.has(id)) {
    return
  }

  setter(collapseNodeSetAtom, (prev) => {
    const newSet = new Set(prev)
    if (newSet.has(id)) {
      newSet.delete(id)
    } else {
      newSet.add(id)
    }
    return newSet
  })
})

export const expandAllAtom = atom(0, (_getter, setter) => {
  setter(collapseNodeSetAtom, (prev) => (prev.size === 0 ? prev : new Set()))
})

export const collapseAllAtom = atom(0, (getter, setter) => {
  const parentSetId = getter(parentSetIdAtom)
  setter(collapseNodeSetAtom, new Set(parentSetId))
})

export const setExpandItemAtom = atom(0, (_getter, setter, id: Id) => {
  setter(collapseNodeSetAtom, (prev) => {
    if (!prev.has(id)) return prev
    const newSet = new Set(prev)
    newSet.delete(id)
    return newSet
  })
})

export const setCollapseItemAtom = atom(0, (getter, setter, id: Id) => {
  const parentSet = getter(parentSetIdAtom)
  if (!parentSet.has(id)) return
  setter(collapseNodeSetAtom, (prev) => {
    if (prev.has(id)) return prev
    const newSet = new Set(prev)
    newSet.add(id)
    return newSet
  })
})
