import type { GridTreeProps, Id } from '../types'
import { countRelationIds, getIdsByLevel } from '../utils'

export function sameIdList(a?: readonly Id[], b?: readonly Id[]): boolean {
  if (a === b) return true
  if (!a || !b || a.length !== b.length) return false
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false
  }
  return true
}

export function computeIncrementalCollapsedSet(params: {
  prevCollapsed: ReadonlySet<Id>
  prevAsyncParents: ReadonlySet<Id> | null
  prevRelation: Record<Id, Id[]>
  safeRelation: Record<Id, Id[]>
  nextAsyncParents: ReadonlySet<Id>
  manualCollapsedIds: Set<Id>
  manualExpandedIds: Set<Id>
  pendingLazyExpandIds: Map<Id, number>
  root: Id
  showRoot: boolean
  isTiling: boolean
  minLengthExpandAll: number
  expandLevel: number
  prevSkipAutoCollapse: boolean
}): { nextCollapsed: Set<Id>; skipAutoCollapse: boolean } {
  const {
    prevCollapsed,
    prevAsyncParents,
    prevRelation,
    safeRelation,
    nextAsyncParents,
    manualCollapsedIds,
    manualExpandedIds,
    pendingLazyExpandIds,
    root,
    showRoot,
    isTiling,
    minLengthExpandAll,
    expandLevel,
    prevSkipAutoCollapse,
  } = params

  const nextParentIds = new Set<Id>(nextAsyncParents)
  for (const key of Object.keys(safeRelation)) {
    if ((safeRelation[key]?.length ?? 0) > 0) {
      nextParentIds.add(key)
    }
  }

  for (const id of Array.from(manualCollapsedIds)) {
    if (!nextParentIds.has(id)) manualCollapsedIds.delete(id)
  }
  for (const id of Array.from(manualExpandedIds)) {
    if (!nextParentIds.has(id)) manualExpandedIds.delete(id)
  }

  const skipAutoCollapse =
    isTiling ||
    (minLengthExpandAll > 0 &&
      nextAsyncParents.size === 0 &&
      countRelationIds(safeRelation) < minLengthExpandAll)

  const nextCollapsed = new Set<Id>()
  for (const id of prevCollapsed) {
    if (!nextParentIds.has(id)) continue
    // 树规模缩小至 minLengthExpandAll 以下或平铺模式时，释放先前自动折叠的节点，仅保留手动折叠项
    if (skipAutoCollapse && !manualCollapsedIds.has(id)) continue
    nextCollapsed.add(id)
  }

  for (const asyncId of nextAsyncParents) {
    const wasKnownAsync = prevAsyncParents?.has(asyncId) ?? false
    const hadLoadedChildren = (prevRelation[asyncId]?.length ?? 0) > 0
    const hasLoadedChildren = (safeRelation[asyncId]?.length ?? 0) > 0
    if (!wasKnownAsync && !hadLoadedChildren && !hasLoadedChildren) {
      nextCollapsed.add(asyncId)
    }
  }

  if (!skipAutoCollapse) {
    const levelIds =
      expandLevel > 0 ? new Set(getIdsByLevel(expandLevel, safeRelation, root)) : null

    for (const id of Object.keys(safeRelation)) {
      if ((safeRelation[id]?.length ?? 0) === 0) continue
      // 若之前处于小树自动全展开态且如今越过阈值，须重新对未手动展开的既有深层父节点应用默认折叠
      if (!prevSkipAutoCollapse && (prevRelation[id]?.length ?? 0) > 0) continue
      if (manualExpandedIds.has(id)) continue
      if (expandLevel <= 0) {
        if (showRoot || id !== root) nextCollapsed.add(id)
      } else if (levelIds && !levelIds.has(id)) {
        nextCollapsed.add(id)
      }
    }
  }

  for (const id of Array.from(pendingLazyExpandIds.keys())) {
    const hasChildren = (safeRelation[id]?.length ?? 0) > 0
    const removedFromAsync = (prevAsyncParents?.has(id) ?? false) && !nextAsyncParents.has(id)
    if (hasChildren) {
      nextCollapsed.delete(id)
      pendingLazyExpandIds.delete(id)
    } else if (removedFromAsync) {
      pendingLazyExpandIds.delete(id)
    }
  }

  return { nextCollapsed, skipAutoCollapse }
}

export type ResolvedGridTreeSyncProps = Required<
  Pick<
    GridTreeProps,
    | 'root'
    | 'expendLevel'
    | 'minLengthExpandAll'
    | 'isTiling'
    | 'keepTopDisabled'
    | 'showRoot'
    | 'levelSize'
    | 'itemTag'
    | 'itemClassName'
    | 'alignLeafIndent'
  >
> &
  GridTreeProps
