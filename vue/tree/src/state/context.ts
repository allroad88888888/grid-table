import { createStore, type Store } from '@einfach/core'
import { inject, provide, type InjectionKey } from 'vue'

export const GRID_TREE_STORE_KEY: InjectionKey<Store> = Symbol('grid-tree-store')

export function provideGridTreeStore(externalStore?: Store): Store {
  const store = externalStore ?? createStore()
  provide(GRID_TREE_STORE_KEY, store)
  return store
}

export function useGridTreeStore(overrideStore?: Store): Store {
  if (overrideStore) {
    return overrideStore
  }
  const injected = inject(GRID_TREE_STORE_KEY, null)
  if (!injected) {
    throw new Error('useGridTreeStore must be called inside a <GridTree> component or provided store')
  }
  return injected
}
