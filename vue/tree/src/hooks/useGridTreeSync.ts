import type { Store } from '@einfach/core'
import { useSetAtom } from '@einfach/vue'
import { isProxy, markRaw, nextTick, toRaw, watch } from 'vue'
import {
  asyncParentSetAtom,
  collapseAllAtom,
  collapseNodeSetAtom,
  expandAllAtom,
  iniAtom,
  loadingNodeSetAtom,
  onExpandOrCollapseClickAtom,
  relationAtom,
  setCollapseItemAtom,
  setExpandItemAtom,
  viewOptionAtom,
} from '../state'
import type { GridTreeProps, Id } from '../types'
import { countRelationIds } from '../utils'
import {
  computeIncrementalCollapsedSet,
  sameIdList,
  type ResolvedGridTreeSyncProps,
} from './treeSyncUtils'

function cloneSafeRelation(relation: GridTreeProps['relation']): GridTreeProps['relation'] {
  if (!isProxy(relation)) return relation
  const raw = toRaw(relation)
  const copy: Record<Id, Id[]> = {}
  for (const key of Object.keys(raw)) {
    const children = raw[key]
    copy[key] = Array.isArray(children) ? [...children] : []
  }
  return copy
}

/**
 * 同步 GridTree 的关系快照、增量折叠态保留（区分手动折叠与自动折叠）与异步懒加载调度
 */
export function useGridTreeSync(store: Store, props: ResolvedGridTreeSyncProps) {
  const setRelation = useSetAtom(relationAtom, { store })
  const setAsyncParents = useSetAtom(asyncParentSetAtom, { store })
  const setLoadingNodes = useSetAtom(loadingNodeSetAtom, { store })
  const initTree = useSetAtom(iniAtom, { store })
  const setViewOptions = useSetAtom(viewOptionAtom, { store })
  const expandItemAtomFn = useSetAtom(setExpandItemAtom, { store })
  const collapseItemAtomFn = useSetAtom(setCollapseItemAtom, { store })
  const expandAllAtomFn = useSetAtom(expandAllAtom, { store })
  const collapseAllAtomFn = useSetAtom(collapseAllAtom, { store })
  const toggleItemSync = useSetAtom(onExpandOrCollapseClickAtom, { store })

  let initializedOnce = false
  let lastSkipAutoCollapse = false
  let lazyTokenSeq = 0
  const pendingLazyExpandIds = new Map<Id, number>()
  const manualCollapsedIds = new Set<Id>()
  const manualExpandedIds = new Set<Id>()

  const expandItem = (id: Id) => {
    manualCollapsedIds.delete(id)
    manualExpandedIds.add(id)
    expandItemAtomFn(id)
  }

  const collapseItem = (id: Id) => {
    manualExpandedIds.delete(id)
    manualCollapsedIds.add(id)
    collapseItemAtomFn(id)
  }

  const expandAll = () => {
    manualCollapsedIds.clear()
    const rel = store.getter(relationAtom)
    for (const key of Object.keys(rel)) {
      if ((rel[key]?.length ?? 0) > 0) manualExpandedIds.add(key)
    }
    expandAllAtomFn()
  }

  const collapseAll = () => {
    manualExpandedIds.clear()
    collapseAllAtomFn()
    for (const id of store.getter(collapseNodeSetAtom)) {
      manualCollapsedIds.add(id)
    }
  }

  const syncDataAndInit = (resetAll = true) => {
    const prevCollapsed = resetAll ? null : store.getter(collapseNodeSetAtom)
    const prevAsyncParents = resetAll ? null : store.getter(asyncParentSetAtom)
    const prevRelation = resetAll ? null : store.getter(relationAtom)
    const nextAsyncParents = new Set(props.asyncParentIds ?? [])
    const safeRelation = cloneSafeRelation(props.relation)

    setAsyncParents(nextAsyncParents)
    setRelation(safeRelation)

    if (!resetAll && prevCollapsed && prevRelation) {
      const { nextCollapsed, skipAutoCollapse } = computeIncrementalCollapsedSet({
        prevCollapsed,
        prevAsyncParents,
        prevRelation,
        safeRelation,
        nextAsyncParents,
        manualCollapsedIds,
        manualExpandedIds,
        pendingLazyExpandIds,
        root: props.root,
        showRoot: props.showRoot,
        isTiling: props.isTiling,
        minLengthExpandAll: props.minLengthExpandAll,
        expandLevel: props.expandLevel ?? props.expendLevel ?? 2,
        prevSkipAutoCollapse: lastSkipAutoCollapse,
      })
      lastSkipAutoCollapse = skipAutoCollapse
      store.setter(collapseNodeSetAtom, nextCollapsed)
    } else {
      pendingLazyExpandIds.clear()
      manualCollapsedIds.clear()
      manualExpandedIds.clear()
      lastSkipAutoCollapse =
        props.isTiling ||
        (props.minLengthExpandAll > 0 &&
          nextAsyncParents.size === 0 &&
          countRelationIds(safeRelation) < props.minLengthExpandAll)
      initTree({
        root: props.root,
        expendLevel: props.expendLevel,
        expandLevel: props.expandLevel,
        minLengthExpandAll: props.minLengthExpandAll,
        isTiling: props.isTiling,
        keepTopDisabled: props.keepTopDisabled,
        disabledIds: props.disabledIds,
        showRoot: props.showRoot,
      })
    }
    initializedOnce = true
  }

  syncDataAndInit(true)

  watch(
    () => {
      const rel = props.relation
      if (isProxy(rel)) {
        const keys = Object.keys(rel)
        for (let i = 0; i < keys.length; i += 1) {
          const list = rel[keys[i]]
          if (list) {
            for (let j = 0; j < list.length; j += 1) void list[j]
          }
        }
      }
      return [
        rel,
        props.asyncParentIds,
        props.root,
        props.expendLevel,
        props.expandLevel,
        props.minLengthExpandAll,
        props.isTiling,
        props.keepTopDisabled,
        props.disabledIds,
        props.showRoot,
      ] as const
    },
    (next, prev) => {
      const optionsChanged =
        !prev ||
        next[2] !== prev[2] ||
        next[3] !== prev[3] ||
        next[4] !== prev[4] ||
        next[5] !== prev[5] ||
        next[6] !== prev[6] ||
        next[7] !== prev[7] ||
        !sameIdList(next[8], prev[8]) ||
        next[9] !== prev[9]

      syncDataAndInit(!initializedOnce || optionsChanged)
    },
  )

  const handleNodeToggle = async (id: Id) => {
    const currentRel = store.getter(relationAtom)
    const asyncParents = store.getter(asyncParentSetAtom)
    const hasLoadedChildren = (currentRel[id]?.length ?? 0) > 0

    if (props.loadData && !hasLoadedChildren && asyncParents.has(id)) {
      const loadingSet = store.getter(loadingNodeSetAtom)
      if (loadingSet.has(id)) return

      setLoadingNodes((prev) => new Set(prev).add(id))
      const token = ++lazyTokenSeq
      pendingLazyExpandIds.set(id, token)
      let loadSucceeded = false
      try {
        await props.loadData(id)
        loadSucceeded = true
      } finally {
        setLoadingNodes((prev) => {
          const next = new Set(prev)
          next.delete(id)
          return next
        })
        if (!loadSucceeded) {
          if (pendingLazyExpandIds.get(id) === token) pendingLazyExpandIds.delete(id)
        } else if (pendingLazyExpandIds.get(id) === token) {
          if ((store.getter(relationAtom)[id]?.length ?? 0) > 0) {
            pendingLazyExpandIds.delete(id)
            expandItem(id)
          } else {
            void nextTick(() => {
              if (pendingLazyExpandIds.get(id) === token) pendingLazyExpandIds.delete(id)
            })
          }
        }
      }
      return
    }

    const wasCollapsed = store.getter(collapseNodeSetAtom).has(id)
    if (wasCollapsed) {
      manualCollapsedIds.delete(id)
      manualExpandedIds.add(id)
    } else {
      manualExpandedIds.delete(id)
      manualCollapsedIds.add(id)
    }
    toggleItemSync(id)
  }

  watch(
    () => [
      props.levelSize,
      props.itemTag,
      props.contentComponent,
      props.ContentComponent,
      props.itemClassName,
      props.alignLeafIndent,
      props.loadData,
    ],
    () => {
      const rawComp = props.contentComponent ?? props.ContentComponent
      setViewOptions({
        levelSize: props.levelSize,
        itemTag: props.itemTag,
        contentComponent: rawComp ? markRaw(rawComp) : undefined,
        itemClassName: props.itemClassName,
        alignLeafIndent: props.alignLeafIndent,
        onToggleNode: handleNodeToggle,
      })
    },
    { immediate: true },
  )

  return {
    handleNodeToggle,
    expandItem,
    collapseItem,
    expandAll,
    collapseAll,
  }
}
