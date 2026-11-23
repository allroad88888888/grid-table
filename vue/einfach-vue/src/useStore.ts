import type { Store } from '@einfach/core'
import { useStoreContext } from './Provider'
import type { HookOption } from './type'

export function useStore(options?: HookOption): Store {
  if (options?.store) {
    return options.store
  }
  return useStoreContext()
}
