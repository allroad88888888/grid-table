import type { AtomEntity, AtomSetParameters, AtomSetResult, WritableAtom } from '@einfach/core'
import type { MaybeRefOrGetter, ShallowRef } from 'vue'
import type { HookOption } from './type'
import { useAtomValue } from './useAtomValue'
import { useSetAtom } from './useSetAtom'

export function useAtom<Value>(
  atomSource: MaybeRefOrGetter<AtomEntity<Value>>,
  options?: HookOption,
): readonly [Readonly<ShallowRef<Value>>, (...args: [Value | ((prev: Value) => Value)]) => void]
export function useAtom<State, Args extends unknown[], Result>(
  atomSource: MaybeRefOrGetter<WritableAtom<State, Args, Result>>,
  options?: HookOption,
): readonly [
  Readonly<ShallowRef<State>>,
  (...args: AtomSetParameters<WritableAtom<State, Args, Result>>) => AtomSetResult<
    WritableAtom<State, Args, Result>
  >,
]
export function useAtom<State, Args extends unknown[], Result>(
  atomSource: MaybeRefOrGetter<WritableAtom<State, Args, Result>>,
  options: HookOption = {},
) {
  const value = useAtomValue(atomSource, options)
  const setValue = useSetAtom(atomSource, options)
  return [value, setValue] as const
}
