import { atom, selectAtom } from '@einfach/core'
import { useAtomValue, useSetAtom } from '@einfach/vue'
import { computed, isRef, toValue, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import {
  collapseAllAtom,
  expandAllAtom,
  getIdByIndex,
  getIdCollapseById,
  getLevelById,
  loadingNodeSetAtom,
  onExpandOrCollapseClickAtom,
  setCollapseItemAtom,
  setExpandItemAtom,
  showIdIndexMapAtom,
  useGridTreeStore,
  viewOptionAtom,
} from '../state'
import type { Id } from '../types'

export interface TreeItemSnapshot {
  id: Id | undefined
  level: number
  isCollapse: boolean | undefined
  isLoading: boolean
}

const EMPTY_SNAPSHOT: TreeItemSnapshot = {
  id: undefined,
  level: 0,
  isCollapse: undefined,
  isLoading: false,
}

function isSnapshotEqual(a: TreeItemSnapshot, b: TreeItemSnapshot): boolean {
  return (
    a.id === b.id &&
    a.level === b.level &&
    a.isCollapse === b.isCollapse &&
    a.isLoading === b.isLoading
  )
}

function createIndexSnapshotAtom(index: number) {
  const rawAtom = atom<TreeItemSnapshot>((getter) => {
    const id = getIdByIndex(getter, index)
    if (id === undefined) {
      return EMPTY_SNAPSHOT
    }
    return {
      id,
      level: getLevelById(getter, id),
      isCollapse: getIdCollapseById(getter, id),
      isLoading: getter(loadingNodeSetAtom).has(id),
    }
  })
  return selectAtom(rawAtom, (s) => s, isSnapshotEqual)
}

export function useExpandAll() {
  const store = useGridTreeStore()
  return useSetAtom(expandAllAtom, { store })
}

export function useCollapseAll() {
  const store = useGridTreeStore()
  return useSetAtom(collapseAllAtom, { store })
}

export function useIdByIndex(index: MaybeRefOrGetter<number>) {
  const store = useGridTreeStore()
  if (typeof index === 'number') {
    return useAtomValue(
      atom((getter) => getIdByIndex(getter, index)),
      { store },
    )
  }
  return useAtomValue(
    () => {
      const idx = toValue(index)
      return atom((getter) => getIdByIndex(getter, idx))
    },
    { store },
  )
}

export function useLevel(idSource: MaybeRefOrGetter<Id>) {
  const store = useGridTreeStore()
  return useAtomValue(
    () => {
      const id = toValue(idSource)
      return atom((getter) => getLevelById(getter, id))
    },
    { store },
  )
}

export function useIsCollapse(idSource: MaybeRefOrGetter<Id>) {
  const store = useGridTreeStore()
  return useAtomValue(
    () => {
      const id = toValue(idSource)
      return atom((getter) => getIdCollapseById(getter, id))
    },
    { store },
  )
}

export function useStayIndexList(
  stayIds: MaybeRefOrGetter<readonly Id[] | undefined>,
  overrideStore?: Parameters<typeof useGridTreeStore>[0],
): ComputedRef<number[]> {
  const store = useGridTreeStore(overrideStore)
  const indexMap = useAtomValue(showIdIndexMapAtom, { store })
  return computed(() => {
    const ids = toValue(stayIds)
    if (!ids || ids.length === 0) {
      return []
    }
    const map = indexMap.value
    const indices: number[] = []
    for (let i = 0; i < ids.length; i += 1) {
      const idx = map.get(ids[i])
      if (idx !== undefined) {
        indices.push(idx)
      }
    }
    return indices
  })
}

/**
 * 单次快照合并订阅：每个挂载的 TreeItem 仅注册 1 个带浅比较过滤的静态 Atom，
 * 滚动时零临时 Atom 分配、零动态 watch 切换开销。
 */
export function useItem(index: MaybeRefOrGetter<number>) {
  const store = useGridTreeStore()

  const snapshot =
    typeof index !== 'function' && !isRef(index)
      ? useAtomValue(createIndexSnapshotAtom(index), { store })
      : useAtomValue(() => createIndexSnapshotAtom(toValue(index)), { store })

  const viewOptions = useAtomValue(viewOptionAtom, { store })
  const defaultToggle = useSetAtom(onExpandOrCollapseClickAtom, { store })
  const expandItem = useSetAtom(setExpandItemAtom, { store })
  const collapseItem = useSetAtom(setCollapseItemAtom, { store })

  const onExpandOrCollapseClick = (id: Id) => {
    if (viewOptions.value.onToggleNode) {
      return viewOptions.value.onToggleNode(id)
    }
    return defaultToggle(id)
  }

  return {
    snapshot,
    id: computed(() => snapshot.value.id),
    level: computed(() => snapshot.value.level),
    isCollapse: computed(() => snapshot.value.isCollapse),
    isLoading: computed(() => snapshot.value.isLoading),
    viewOptions,
    onExpandOrCollapseClick,
    expandItem,
    collapseItem,
  }
}

export { useGridTreeStore as useStore }
