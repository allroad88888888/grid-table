import type { Store } from '@einfach/core'
import { useAtomValue, useSetAtom } from '@einfach/vue'
import { hiddenColumnKeysAtom, stickyOverrideMapAtom } from '../../state/store'
import type { ColumnFixed } from '../../types'

export function useColumnActions(store: Store) {
  const hiddenColumnKeys = useAtomValue(hiddenColumnKeysAtom, { store })
  const setHiddenColumnKeys = useSetAtom(hiddenColumnKeysAtom, { store })

  const stickyOverrideMap = useAtomValue(stickyOverrideMapAtom, { store })
  const setStickyOverrideMap = useSetAtom(stickyOverrideMapAtom, { store })

  const setColumnFixed = (columnKey: string, fixed: ColumnFixed | undefined) => {
    const next = new Map(stickyOverrideMap.value)
    next.set(columnKey, fixed ?? null)
    setStickyOverrideMap(next)
  }

  const setColumnHidden = (columnKey: string, hidden: boolean) => {
    const next = new Set(hiddenColumnKeys.value)
    if (hidden) {
      next.add(columnKey)
    } else {
      next.delete(columnKey)
    }
    setHiddenColumnKeys(next)
  }

  const showAllHiddenColumns = () => {
    if (hiddenColumnKeys.value.size === 0) return
    setHiddenColumnKeys(new Set())
  }

  const clearStickyOverrides = () => {
    if (stickyOverrideMap.value.size === 0) return
    setStickyOverrideMap(new Map())
  }

  return {
    hiddenColumnKeys,
    stickyOverrideMap,
    setColumnFixed,
    setColumnHidden,
    showAllHiddenColumns,
    clearStickyOverrides,
  }
}
