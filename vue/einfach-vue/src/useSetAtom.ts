import type { AtomSetParameters, AtomSetResult, WritableAtom } from '@einfach/core'
import type { MaybeRefOrGetter } from 'vue'
import { toValue } from 'vue'
import type { HookOption } from './type'
import { useStore } from './useStore'

export function useSetAtom<AtomType extends WritableAtom<unknown, any, unknown>>(
  atomSource: MaybeRefOrGetter<AtomType>,
  options: HookOption = {},
): (...args: AtomSetParameters<AtomType>) => AtomSetResult<AtomType> {
  const store = useStore(options)

  return (...args: AtomSetParameters<AtomType>) => {
    const targetAtom = toValue(atomSource)
    return store.setter(targetAtom, ...args) as AtomSetResult<AtomType>
  }
}
