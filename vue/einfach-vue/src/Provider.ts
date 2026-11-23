import type { Store } from '@einfach/core'
import { createStore, getDefaultStore } from '@einfach/core'
import type { InjectionKey, PropType } from 'vue'
import { defineComponent, inject, provide } from 'vue'

export const defaultStore: Store = getDefaultStore()

export const STORE_CONTEXT_KEY: InjectionKey<Store> = Symbol('einfach-vue-store')

/**
 * 在当前组件树向下注入 Store（不传则自动创建一个隔离的新 Store）
 */
export function provideStore(store?: Store): Store {
  const targetStore = store ?? createStore()
  provide(STORE_CONTEXT_KEY, targetStore)
  return targetStore
}

/**
 * 获取当前上下文中的 Store（无 Provider 时回退到全局 defaultStore）
 */
export function useStoreContext(): Store {
  return inject(STORE_CONTEXT_KEY, defaultStore)
}

/**
 * 声明式 Provider 组件，用法与 @einfach/react、@einfach/solid 对齐
 */
export const Provider = defineComponent({
  name: 'EinfachProvider',
  props: {
    store: {
      type: Object as PropType<Store>,
      default: undefined,
    },
  },
  setup(props, { slots }) {
    provideStore(props.store)
    return () => slots.default?.()
  },
})
