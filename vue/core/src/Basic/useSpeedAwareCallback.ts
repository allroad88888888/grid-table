import type { MaybeRefOrGetter } from 'vue'
import { getCurrentScope, onScopeDispose, toValue } from 'vue'

export interface UseSpeedAwareCallbackOptions {
  /**
   * 速度阈值（px/s）：低于阈值在下一帧立即更新，高于阈值进入空闲防抖
   * @default 800
   */
  speedThreshold?: number
  /**
   * 高速滚动减速/停止后的等待毫秒数
   * @default 150
   */
  idleDelay?: number
  /**
   * 监听的滚动轴向
   * @default 'row'
   */
  direction?: 'row' | 'column'
}

export function useSpeedAwareCallback(
  callback: () => void,
  options: MaybeRefOrGetter<UseSpeedAwareCallbackOptions> = {},
): (event: Event) => void {
  let lastScroll: { offset: number; time: number } | null = null
  let currentSpeed = 0
  let pendingTimer: ReturnType<typeof setTimeout> | null = null
  let rafId: number | null = null

  const cancelPending = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId)
      rafId = null
    }
    if (pendingTimer !== null) {
      clearTimeout(pendingTimer)
      pendingTimer = null
    }
  }

  if (getCurrentScope()) {
    onScopeDispose(cancelPending)
  }

  return (event: Event) => {
    const target = event.currentTarget as Element | null
    if (!target) {
      return
    }
    const {
      speedThreshold = 800,
      idleDelay = 150,
      direction = 'row',
    } = toValue(options)

    const now = performance.now()
    const currentOffset = direction === 'row' ? target.scrollTop : target.scrollLeft

    if (lastScroll) {
      const deltaOffset = Math.abs(currentOffset - lastScroll.offset)
      const deltaTime = now - lastScroll.time
      if (deltaTime > 0) {
        const instantSpeed = (deltaOffset / deltaTime) * 1000
        currentSpeed = currentSpeed * 0.3 + instantSpeed * 0.7
      }
    }
    lastScroll = { offset: currentOffset, time: now }

    cancelPending()

    if (currentSpeed > speedThreshold) {
      pendingTimer = setTimeout(() => {
        pendingTimer = null
        rafId = requestAnimationFrame(() => {
          rafId = null
          callback()
        })
      }, idleDelay)
    } else {
      rafId = requestAnimationFrame(() => {
        rafId = null
        callback()
      })
    }
  }
}
