import type { Store } from '@einfach/core'
import { useAtomValue, useSetAtom } from '@einfach/vue'
import { computed, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { filterStateAtom } from '../../state/store'
import type { ResolvedViewLeafColumn, ViewFilterConfig } from '../../types'
import type { FilterState, FilterValue } from './types'

export function useFilter<RecordType = Record<string, any>>(
  config: MaybeRefOrGetter<ViewFilterConfig | undefined>,
  store: Store,
  emitChange?: (next: FilterState) => void,
  allColumns?: MaybeRefOrGetter<readonly ResolvedViewLeafColumn<RecordType>[]>,
) {
  const internalFilter = useAtomValue(filterStateAtom, { store })
  const setInternalFilter = useSetAtom(filterStateAtom, { store })
  const seededColumnKeys = new Set<string>()
  let tableDefaultApplied = false

  const applyPendingDefaults = (cols: readonly ResolvedViewLeafColumn<RecordType>[]) => {
    const cfg = toValue(config)
    const next = new Map(internalFilter.value)
    let changed = false

    for (let i = 0; i < cols.length; i += 1) {
      const col = cols[i]
      if (col.defaultFilterValue && !seededColumnKeys.has(col.key)) {
        seededColumnKeys.add(col.key)
        if (!next.has(col.key)) {
          next.set(col.key, col.defaultFilterValue)
          changed = true
        }
      }
    }

    if (!tableDefaultApplied) {
      tableDefaultApplied = true
      if (cfg?.defaultState && cfg.defaultState.size > 0) {
        cfg.defaultState.forEach((v, k) => {
          seededColumnKeys.add(k)
          next.set(k, v)
          changed = true
        })
      }
    }

    if (changed) {
      setInternalFilter(next)
    }
  }

  applyPendingDefaults(allColumns ? toValue(allColumns) : [])

  if (allColumns) {
    watch(
      () => toValue(allColumns),
      (cols) => applyPendingDefaults(cols),
    )
  }

  const filterState = computed<FilterState>(() => {
    const cfg = toValue(config)
    return cfg?.state !== undefined ? cfg.state : internalFilter.value
  })

  const commitFilter = (next: FilterState) => {
    const cfg = toValue(config)
    if (cfg?.state === undefined) {
      setInternalFilter(next)
    }
    cfg?.onChange?.(next)
    emitChange?.(next)
  }

  const setColumnFilter = (columnKey: string, value: FilterValue | null) => {
    seededColumnKeys.add(columnKey)
    const next = new Map(filterState.value)
    if (value === null) {
      next.delete(columnKey)
    } else {
      next.set(columnKey, value)
    }
    commitFilter(next)
  }

  const clearFilter = () => {
    commitFilter(new Map())
  }

  const hasColumnFilter = (columnKey: string): boolean => filterState.value.has(columnKey)

  return {
    filterState,
    setColumnFilter,
    clearFilter,
    hasColumnFilter,
  }
}
