import type { MaybeRefOrGetter, ShallowRef } from 'vue'
import { getCurrentScope, onScopeDispose, readonly, shallowRef, toValue, watch } from 'vue'

export interface AutoSizerResult {
  width: Readonly<ShallowRef<number>>
  height: Readonly<ShallowRef<number>>
}

/**
 * 监听容器尺寸变化（ResizeObserver + rAF 合并），卸载时自动断开。
 */
export function useAutoSizer(
  target: MaybeRefOrGetter<HTMLElement | null | undefined>,
): AutoSizerResult {
  const width = shallowRef(0)
  const height = shallowRef(0)

  let rafId: number | null = null
  let observer: ResizeObserver | null = null

  const cleanupObserver = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
    if (observer) {
      observer.disconnect()
      observer = null
    }
  }

  const measureElement = (el: HTMLElement) => {
    const nextW = el.clientWidth || Math.round(el.getBoundingClientRect().width)
    const nextH = el.clientHeight || Math.round(el.getBoundingClientRect().height)
    if (width.value !== nextW) width.value = nextW
    if (height.value !== nextH) height.value = nextH
  }

  const stopWatch = watch(
    () => toValue(target),
    (el, _prev, onCleanup) => {
      cleanupObserver()
      if (!el) {
        return
      }

      measureElement(el)

      if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(() => {
          if (rafId !== null) {
            cancelAnimationFrame(rafId)
          }
          rafId = requestAnimationFrame(() => {
            rafId = null
            measureElement(el)
          })
        })
        observer.observe(el)
      }

      onCleanup(cleanupObserver)
    },
    { immediate: true, flush: 'post' },
  )

  if (getCurrentScope()) {
    onScopeDispose(() => {
      stopWatch()
      cleanupObserver()
    })
  }

  return {
    width: readonly(width),
    height: readonly(height),
  }
}
