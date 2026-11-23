import { describe, expect, it, vi } from 'vitest'
import { defineComponent, effectScope, h, nextTick, ref } from 'vue'
import { mount } from '@vue/test-utils'
import {
  atom,
  createCacheStomById,
  createStore,
  loadable,
  Provider,
  provideStore,
  selectAtom,
  useAtom,
  useAtomValue,
  useSetAtom,
} from '../src'

describe('@einfach/vue', () => {
  it('subscribes to source, derived, and command atoms and cleans up on scope dispose', () => {
    const store = createStore()
    const countAtom = atom(1)
    const doubledAtom = atom((get) => get(countAtom) * 2)
    const addCommandAtom = atom(null, (get, set, delta: number) => {
      set(countAtom, get(countAtom) + delta)
    })

    const scope = effectScope()
    let countRef!: ReturnType<typeof useAtomValue<number>>
    let doubledRef!: ReturnType<typeof useAtomValue<number>>
    let dispatchAdd!: (delta: number) => void

    scope.run(() => {
      countRef = useAtomValue(countAtom, { store })
      doubledRef = useAtomValue(doubledAtom, { store })
      dispatchAdd = useSetAtom(addCommandAtom, { store })
    })

    expect(countRef.value).toBe(1)
    expect(doubledRef.value).toBe(2)

    dispatchAdd(4)
    expect(countRef.value).toBe(5)
    expect(doubledRef.value).toBe(10)

    // 销毁作用域后不再继续更新已释放的 ref
    scope.stop()
    store.setter(countAtom, 99)
    expect(countRef.value).toBe(5)
    expect(doubledRef.value).toBe(10)
  })

  it('isolates state across multiple Provider / provideStore component trees', async () => {
    const textAtom = atom('init')

    const Child = defineComponent({
      setup() {
        const [val, setVal] = useAtom(textAtom)
        return () =>
          h(
            'button',
            {
              onClick: () => setVal(`${val.value}-clicked`),
            },
            val.value,
          )
      },
    })

    const Root = defineComponent({
      setup() {
        provideStore()
        return () => h(Child)
      },
    })

    const wrapperA = mount(Root)
    const wrapperB = mount(Provider, {
      slots: {
        default: () => h(Child),
      },
    })

    expect(wrapperA.text()).toBe('init')
    expect(wrapperB.text()).toBe('init')

    await wrapperA.find('button').trigger('click')
    expect(wrapperA.text()).toBe('init-clicked')
    expect(wrapperB.text()).toBe('init')
  })

  it('switches subscriptions dynamically when passed a reactive atom getter', () => {
    const store = createStore()
    const rowMapAtom = atom(
      new Map([
        ['r1', 'Alice'],
        ['r2', 'Bob'],
      ]),
    )
    const getRowAtom = createCacheStomById({
      debuggerKey: 'row-by-id',
      maxSize: 100,
      createAtom: (id: string) => selectAtom(rowMapAtom, (map) => map.get(id)),
    })
    const currentId = ref('r1')

    const scope = effectScope()
    let rowVal!: ReturnType<typeof useAtomValue<string | undefined>>
    scope.run(() => {
      rowVal = useAtomValue(() => getRowAtom(currentId.value), { store })
    })

    expect(rowVal.value).toBe('Alice')
    currentId.value = 'r2'
    expect(rowVal.value).toBe('Bob')

    store.setter(
      rowMapAtom,
      new Map([
        ['r1', 'Alice'],
        ['r2', 'Bobby'],
      ]),
    )
    expect(rowVal.value).toBe('Bobby')
    scope.stop()
  })

  it('adapts async derived atoms via loadable()', async () => {
    const store = createStore()
    let resolvePromise!: (val: string) => void
    const asyncAtom = atom(
      () =>
        new Promise<string>((resolve) => {
          resolvePromise = resolve
        }),
    )
    const loadableAtom = loadable(asyncAtom)

    const scope = effectScope()
    let state!: ReturnType<typeof useAtomValue<ReturnType<typeof store.getter<typeof loadableAtom>>>>
    scope.run(() => {
      state = useAtomValue(loadableAtom, { store })
    })

    expect(state.value.state).toBe('loading')
    resolvePromise('done-data')
    await new Promise((r) => setTimeout(r, 0))
    await nextTick()
    expect(state.value).toEqual({ state: 'hasData', data: 'done-data' })

    scope.stop()
  })
})
