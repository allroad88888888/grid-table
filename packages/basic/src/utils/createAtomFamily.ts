import type { AtomEntity, Atom, AtomState } from '@einfach/react'
import { atom } from '@einfach/react'

export interface CreateAtomFamilyOptions<Key, State> {
  debuggerKey: string
  createAtom?: <T extends AtomEntity<unknown>>(key: Key, initState?: AtomState<T>) => T
  defaultValue?: State
}

export interface AtomFamilyAtom<State> extends AtomEntity<State> {
  delete: () => void
}
export interface GetAtomById<Key, State> {
  <CurState extends State = State>(key: Key, initState?: State): AtomEntity<CurState>
  <AtomType extends Atom<unknown>>(key: Key, initState?: AtomState<AtomType>): AtomType
  remove: (key: Key) => void
  clear: () => void
  get: GetAtomById<Key, State>
  has: (key: Key) => boolean
}

function isObjectKey(key: unknown): key is object {
  return (typeof key === 'object' && key !== null) || typeof key === 'function'
}

export function createAtomFamilyEntity() {
  const primitiveCaches = new Set<Map<unknown, unknown>>()

  function createAtomFamily<AtomType extends Atom<unknown>, Key = string>(param: {
    debuggerKey: string
    createAtom: (key: Key, initState?: AtomState<AtomType>) => AtomType
  }): {
    (key: Key, initState?: AtomState<AtomType>): AtomType
    remove: (key: Key) => void
    clear: () => void
    get: GetAtomById<Key, AtomState<AtomType>>
    has: (key: Key) => boolean
  }

  function createAtomFamily<State, Key = string>(
    param: CreateAtomFamilyOptions<Key, State>,
  ): GetAtomById<Key, State>
  function createAtomFamily<State, Key = string>({
    debuggerKey,
    createAtom,
    defaultValue,
  }: CreateAtomFamilyOptions<Key, State>) {
    let cacheAtomWeakMap = new WeakMap<object, AtomEntity<State>>()
    const cacheAtomPrimitiveMap = new Map<unknown, AtomEntity<State>>()
    primitiveCaches.add(cacheAtomPrimitiveMap)

    function createNewAtom<CurState extends State = State>(
      key: Key,
      hasInitArg: boolean,
      initState?: CurState,
    ) {
      let newAtom: AtomEntity<State>
      if (createAtom) {
        newAtom = (hasInitArg ? createAtom(key, initState) : createAtom(key)) as AtomEntity<State>
      } else {
        newAtom = atom(initState ?? defaultValue) as AtomEntity<State>
      }
      if (process.env.NODE_ENV !== 'production') {
        newAtom.debugLabel = `${debuggerKey}||${String(key)}||${newAtom.debugLabel}`
      }
      return newAtom
    }

    function getAtomById<CurState extends State = State>(key: Key, initState?: CurState) {
      const hasInitArg = arguments.length > 1
      if (isObjectKey(key)) {
        if (!cacheAtomWeakMap.has(key)) {
          cacheAtomWeakMap.set(key, createNewAtom(key, hasInitArg, initState))
        }
        return cacheAtomWeakMap.get(key)! as AtomEntity<CurState>
      }

      if (!cacheAtomPrimitiveMap.has(key)) {
        cacheAtomPrimitiveMap.set(key, createNewAtom(key, hasInitArg, initState))
      }
      return cacheAtomPrimitiveMap.get(key)! as AtomEntity<CurState>
    }

    getAtomById.remove = (key: Key) => {
      if (isObjectKey(key)) {
        cacheAtomWeakMap.delete(key)
      } else {
        cacheAtomPrimitiveMap.delete(key)
      }
    }
    getAtomById.clear = () => {
      cacheAtomWeakMap = new WeakMap()
      cacheAtomPrimitiveMap.clear()
    }
    getAtomById.has = (key: Key) => {
      return isObjectKey(key) ? cacheAtomWeakMap.has(key) : cacheAtomPrimitiveMap.has(key)
    }

    getAtomById.get = getAtomById
    getAtomById.cacheAtomMap = cacheAtomWeakMap
    return getAtomById as GetAtomById<Key, State>
  }

  return {
    createAtomFamily,
    clear: () => {
      primitiveCaches.forEach((map) => map.clear())
    },
  }
}
