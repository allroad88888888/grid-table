import type { Store } from '@einfach/core'
import { useAtomValue, useSetAtom } from '@einfach/vue'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { sortStateAtom } from '../../state/store'
import type { ViewSortConfig } from '../../types'
import { toggleSortState } from './sortUtils'
import type { SortDirection, SortState } from './types'

export function useSort(
  config: MaybeRefOrGetter<ViewSortConfig | undefined>,
  store: Store,
  emitChange?: (next: SortState, prev: SortState) => void,
) {
  const internalSort = useAtomValue(sortStateAtom, { store })
  const setInternalSort = useSetAtom(sortStateAtom, { store })

  const initialDefault = toValue(config)?.defaultState
  if (initialDefault && initialDefault.length > 0 && internalSort.value.length === 0) {
    setInternalSort(initialDefault)
  }

  const sortState = computed<SortState>(() => {
    const cfg = toValue(config)
    return cfg?.state !== undefined ? cfg.state : internalSort.value
  })

  const sortMap = computed(() => {
    const map = new Map<string, { direction: SortDirection; priority: number }>()
    const list = sortState.value
    for (let i = 0; i < list.length; i += 1) {
      map.set(list[i].columnId, {
        direction: list[i].direction,
        priority: i + 1,
      })
    }
    return map
  })

  const commitSort = (next: SortState) => {
    const prev = sortState.value
    const cfg = toValue(config)
    if (cfg?.state === undefined) {
      setInternalSort(next)
    }
    cfg?.onChange?.(next, prev)
    emitChange?.(next, prev)
  }

  const toggleColumnSort = (columnId: string, shiftKey = false) => {
    const cfg = toValue(config)
    // 与 React 版对齐：仅当 enableMultiSort 启用且按住 Shift 时才追加多列排序，避免显式 false 时 Shift 越权
    const multi = Boolean(cfg?.enableMultiSort && shiftKey)
    const next = toggleSortState(sortState.value, columnId, {
      multi,
      cycle: cfg?.cycle,
    })
    commitSort(next)
  }

  const clearSort = () => {
    commitSort([])
  }

  return {
    sortState,
    sortMap,
    toggleColumnSort,
    clearSort,
  }
}
