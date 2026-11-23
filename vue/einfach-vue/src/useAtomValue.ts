import type { Atom, AtomState } from '@einfach/core'
import type { MaybeRefOrGetter, ShallowRef } from 'vue'
import { getCurrentScope, isRef, onScopeDispose, readonly, shallowRef, toValue, watch } from 'vue'
import type { HookOption } from './type'
import { useStore } from './useStore'

function isStaticAtom<T extends Atom<unknown>>(
  source: MaybeRefOrGetter<T>,
): source is T {
  return typeof source !== 'function' && !isRef(source)
}

/**
 * 订阅并返回 Atom 的只读浅层响应式引用（ShallowRef）。
 *
 * - 静态 Atom 走零 watch 快速路径，仅注册一次 store.sub 并随当前 EffectScope 自动解绑。
 * - 动态 Ref<Atom> 或 () => Atom 自动切换订阅目标并清理旧订阅。
 * - 使用 shallowRef 避免对大对象/表格行数据做深度 Proxy 包装。
 */
export function useAtomValue<State>(
  atomSource: MaybeRefOrGetter<Atom<State>>,
  options?: HookOption,
): Readonly<ShallowRef<State>>
export function useAtomValue<AtomType extends Atom<unknown>>(
  atomSource: MaybeRefOrGetter<AtomType>,
  options?: HookOption,
): Readonly<ShallowRef<AtomState<AtomType>>>
export function useAtomValue<State>(
  atomSource: MaybeRefOrGetter<Atom<State>>,
  options: HookOption = {},
): Readonly<ShallowRef<State>> {
  const store = useStore(options)

  if (isStaticAtom(atomSource)) {
    const state = shallowRef<State>(store.getter(atomSource) as State)
    const unsubscribe = store.sub(atomSource, () => {
      state.value = store.getter(atomSource) as State
    })
    if (getCurrentScope()) {
      onScopeDispose(unsubscribe)
    }
    return readonly(state) as Readonly<ShallowRef<State>>
  }

  const initialAtom = toValue(atomSource)
  const state = shallowRef<State>(store.getter(initialAtom) as State)

  const stopWatch = watch(
    () => toValue(atomSource),
    (currentAtom, _prevAtom, onCleanup) => {
      state.value = store.getter(currentAtom) as State
      const unsubscribe = store.sub(currentAtom, () => {
        state.value = store.getter(currentAtom) as State
      })
      onCleanup(unsubscribe)
    },
    { immediate: true, flush: 'sync' },
  )

  if (getCurrentScope()) {
    onScopeDispose(stopWatch)
  }

  return readonly(state) as Readonly<ShallowRef<State>>
}
