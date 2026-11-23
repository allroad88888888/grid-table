import type {
  Atom,
  AtomSetParameters,
  AtomSetResult,
  AtomState,
  StatesWithPromise,
  WritableAtom,
} from '@einfach/core'
import { atom, memo } from '@einfach/core'

export type LoadableResult<Value> =
  | { state: 'loading'; data?: undefined; error?: undefined }
  | { state: 'hasData'; data: Value; error?: undefined }
  | { state: 'hasError'; data?: undefined; error: unknown }

const LOADING: LoadableResult<never> = {
  state: 'loading',
}

function isPromiseLikeValue<T>(val: unknown): val is StatesWithPromise<T> {
  return typeof (val as PromiseLike<T> | null)?.then === 'function'
}

function isWritableAtomEntity<State, Args extends unknown[], Result>(
  entity: Atom<State>,
): entity is WritableAtom<State, Args, Result> {
  return 'write' in entity
}

/**
 * 将异步派生 Atom 映射为同步 { state: 'loading' | 'hasData' | 'hasError', data?, error? } 视图状态
 */
export function loadable<AtomType extends Atom<unknown>>(
  anAtom: AtomType,
): WritableAtom<
  LoadableResult<AtomState<AtomType> extends Promise<infer Resolved> ? Resolved : AtomState<AtomType>>,
  AtomSetParameters<AtomType> | [],
  AtomSetResult<AtomType>
> {
  type ResolvedValue = AtomState<AtomType> extends Promise<infer Resolved>
    ? Resolved
    : AtomState<AtomType>

  return memo(() => {
    const loadableCache = new WeakMap<
      StatesWithPromise<ResolvedValue>,
      LoadableResult<ResolvedValue>
    >()
    const refreshAtom = atom(0)
    refreshAtom.debugLabel = 'loadable-refresh'

    const derivedAtom = atom<LoadableResult<ResolvedValue>>((getter, options) => {
      getter(refreshAtom)

      let value: unknown
      try {
        value = getter(anAtom)
      } catch (error) {
        return {
          state: 'hasError',
          error,
        }
      }

      if (!isPromiseLikeValue<ResolvedValue>(value)) {
        return {
          state: 'hasData',
          data: value as ResolvedValue,
        }
      }

      const cached = loadableCache.get(value)
      if (cached) {
        return cached
      }

      if (value.status === 'fulfilled') {
        const res: LoadableResult<ResolvedValue> = {
          state: 'hasData',
          data: value.value as ResolvedValue,
        }
        loadableCache.set(value, res)
        return res
      }

      if (value.status === 'rejected') {
        const res: LoadableResult<ResolvedValue> = {
          state: 'hasError',
          error: value.reason,
        }
        loadableCache.set(value, res)
        return res
      }

      value
        .then(
          (data) => {
            loadableCache.set(value, {
              state: 'hasData',
              data,
            })
          },
          (error) => {
            loadableCache.set(value, {
              state: 'hasError',
              error,
            })
          },
        )
        .finally(() => {
          options.setter(refreshAtom, (prev) => prev + 1)
        })

      const immediateResolved = loadableCache.get(value)
      if (immediateResolved) {
        return immediateResolved
      }
      loadableCache.set(value, LOADING)
      return LOADING
    })

    return atom(
      (getter) => getter(derivedAtom),
      (_getter, setter, ...args: AtomSetParameters<AtomType> | []) => {
        setter(refreshAtom, (c) => c + 1)
        if (isWritableAtomEntity(anAtom)) {
          return setter(
            anAtom as WritableAtom<unknown, AtomSetParameters<AtomType>, AtomSetResult<AtomType>>,
            ...(args as AtomSetParameters<AtomType>),
          )
        }
        return undefined as AtomSetResult<AtomType>
      },
    )
  }, anAtom)
}
