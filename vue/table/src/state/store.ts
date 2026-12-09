import { atom, createStore, type Store } from '@einfach/core'
import { StoreKey, useStore } from '@einfach/vue'
import { provide, toRaw } from 'vue'
import type { AreaRange, CellCoord } from '../plugins/areaSelected/types'
import type { EditHistoryEntry, EditingCell } from '../plugins/edit/types'
import type { FilterState } from '../plugins/filter/types'
import type { FocusPosition } from '../plugins/keyboard/types'
import type { SortState } from '../plugins/sort/types'
import type { ColumnFixed, RowKeyValue } from '../types'

/**
 * 共享原子状态定义（每个 TableView 通过独立的 Store 隔离，多表互不干扰）
 */
export const sortStateAtom = atom<SortState>([])
export const filterStateAtom = atom<FilterState>(new Map())
export const selectedAreaAtom = atom<AreaRange | null>(null)
export const copiedAreaAtom = atom<AreaRange | null>(null)
export const focusPositionAtom = atom<FocusPosition | null>(null)
export const selectionAnchorAtom = atom<CellCoord | null>(null)
export const hiddenColumnKeysAtom = atom<Set<string>>(new Set<string>())
export const stickyOverrideMapAtom = atom<Map<string, ColumnFixed | null>>(new Map())
export const collapsedRowKeysAtom = atom<Set<RowKeyValue>>(new Set<RowKeyValue>())
export const editingCellAtom = atom<EditingCell | null>(null)
export const editDraftAtom = atom<unknown>(undefined)
export const undoStackAtom = atom<EditHistoryEntry[]>([])
export const redoStackAtom = atom<EditHistoryEntry[]>([])

export function provideTableStore(externalStore?: Store): Store {
  const store = externalStore ? toRaw(externalStore) : createStore()
  provide(StoreKey, store)
  return store
}

export function useTableStore(externalStore?: Store): Store {
  return useStore(externalStore ? { store: externalStore } : undefined)
}
