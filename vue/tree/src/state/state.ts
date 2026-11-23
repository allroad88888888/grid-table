import { atom, selectAtom } from '@einfach/core'
import type { Component } from 'vue'
import type { DataTodoProps, Id, Relation } from '../types'
import { ROOT } from '../utils/const'
import { countRelationIds } from '../utils/countRelationIds'
import { easyMergeOptions } from '../utils/easyMergeOptions'
import { format } from '../utils/format'
import { getIdsByLevel } from '../utils/getIdsByLevel'

export const relationAtom = atom<Relation>({})

export const asyncParentSetAtom = atom<Set<Id>>(new Set<Id>())

export const loadingNodeSetAtom = atom<Set<Id>>(new Set<Id>())

export const dataOptionsAtom = atom<Required<Omit<DataTodoProps, 'expandLevel'>>>({
  root: ROOT,
  expendLevel: 2,
  minLengthExpandAll: 100,
  keepTopDisabled: false,
  isTiling: false,
  disabledIds: [],
  showRoot: false,
})

export const collapseNodeSetAtom = atom<Set<Id>>(new Set<Id>())

export const iniAtom = atom(0, (getter, setter, props: DataTodoProps) => {
  const resolvedExpandLevel = props.expandLevel ?? props.expendLevel ?? 2
  const normalized: Partial<Required<Omit<DataTodoProps, 'expandLevel'>>> = {
    root: props.root,
    expendLevel: resolvedExpandLevel,
    minLengthExpandAll: props.minLengthExpandAll,
    keepTopDisabled: props.keepTopDisabled,
    isTiling: props.isTiling,
    disabledIds: props.disabledIds,
    showRoot: props.showRoot,
  }

  setter(dataOptionsAtom, (prev) => easyMergeOptions(prev, normalized))

  const merged = getter(dataOptionsAtom)
  const { minLengthExpandAll, expendLevel, root, isTiling } = merged
  const relation = getter(relationAtom)
  const asyncParents = getter(asyncParentSetAtom)

  if (isTiling) {
    setter(collapseNodeSetAtom, new Set())
    return
  }

  if (minLengthExpandAll > 0 && asyncParents.size === 0) {
    const totalUniqueIds = countRelationIds(relation)
    if (totalUniqueIds < minLengthExpandAll) {
      setter(collapseNodeSetAtom, new Set())
      return
    }
  }

  if (expendLevel <= 0) {
    const allParents = new Set<Id>(asyncParents)
    for (const key of Object.keys(relation)) {
      if (!merged.showRoot && key === root) continue
      if ((relation[key]?.length ?? 0) > 0) {
        allParents.add(key)
      }
    }
    setter(collapseNodeSetAtom, allParents)
    return
  }

  const levelIds = new Set(getIdsByLevel(expendLevel, relation, root))
  const collapsedParents = new Set<Id>(asyncParents)
  for (const id of Object.keys(relation)) {
    if ((relation[id]?.length ?? 0) > 0 && !levelIds.has(id)) {
      collapsedParents.add(id)
    }
  }
  setter(collapseNodeSetAtom, collapsedParents)
})

export const coreAtom = atom((getter) => {
  const relation = getter(relationAtom)
  const options = getter(dataOptionsAtom)
  const { allIds, parentIdLevel, idParentIdMap } = format(relation, options)

  return {
    allIds,
    idParentIdMap,
    parentIdLevel,
  }
})

export const rootAtom = selectAtom(dataOptionsAtom, (options) => options.root)

export const isTilingAtom = selectAtom(dataOptionsAtom, (options) => options.isTiling)

export const tillingIdsAtom = selectAtom(coreAtom, (core) => core.allIds)

export const idParentIdMapAtom = selectAtom(coreAtom, (core) => core.idParentIdMap)

export const parentIdLevelAtom = selectAtom(coreAtom, (core) => core.parentIdLevel)

export const parentSetIdAtom = atom<Set<Id>>((getter) => {
  if (getter(isTilingAtom)) {
    return new Set<Id>()
  }
  const relation = getter(relationAtom)
  const asyncParents = getter(asyncParentSetAtom)
  const parents = new Set<Id>(asyncParents)
  for (const key of Object.keys(relation)) {
    if (relation[key] && relation[key].length > 0) {
      parents.add(key)
    }
  }
  return parents
})

export const showIdsAtom = atom<Id[]>((getter) => {
  const allIds = getter(tillingIdsAtom)
  if (getter(isTilingAtom)) {
    return allIds
  }

  const collapseNodeList = getter(collapseNodeSetAtom)
  if (collapseNodeList.size === 0) {
    return allIds
  }

  const idParentIdMap = getter(idParentIdMapAtom)
  const parentIdLevel = getter(parentIdLevelAtom)

  let isValid = true
  let prevLevel = -2

  return allIds.filter((tId) => {
    const pId = idParentIdMap[tId]
    const pLevel = parentIdLevel[pId] ?? -1
    if (pLevel < prevLevel) {
      isValid = true
    }
    if (collapseNodeList.has(tId) && isValid === true) {
      isValid = false
      prevLevel = pLevel + 1
      return true
    }
    return isValid
  })
})

export const showIdIndexMapAtom = atom<Map<Id, number>>((getter) => {
  const showIds = getter(showIdsAtom)
  const map = new Map<Id, number>()
  for (let i = 0; i < showIds.length; i += 1) {
    map.set(showIds[i], i)
  }
  return map
})

export interface TreeViewOptionState {
  levelSize: number
  itemTag: 'div' | 'li'
  contentComponent?: Component
  itemClassName: string
  alignLeafIndent: boolean
  onToggleNode?: (id: Id) => Promise<void> | void
}

export const viewOptionAtom = atom<TreeViewOptionState>({
  levelSize: 24,
  itemTag: 'li',
  contentComponent: undefined,
  itemClassName: '',
  alignLeafIndent: false,
  onToggleNode: undefined,
})
