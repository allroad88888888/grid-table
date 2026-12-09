import type { ComputedRef, MaybeRefOrGetter, ShallowRef } from 'vue'
import { computed, getCurrentScope, onScopeDispose, readonly, shallowRef, toValue, watch } from 'vue'
import { binarySearchGt, binarySearchGte } from '../utils/binarySearch'
import { useSpeedAwareCallback } from './useSpeedAwareCallback'

export interface ItemsRenderedInfo {
  overscanStartIndex: number
  overscanStopIndex: number
}

export interface UseVScrollProps {
  itemCount: MaybeRefOrGetter<number>
  viewportLength: MaybeRefOrGetter<number>
  calcItemSize: (index: number) => number
  /**
   * 尺寸变化版本号（可变行高/列宽更新时递增以触发 sizeList 重算）
   */
  sizeVersion?: MaybeRefOrGetter<number>
  overscanCount?: MaybeRefOrGetter<number | undefined>
  direction?: 'row' | 'column'
  stayIndexList?: MaybeRefOrGetter<readonly number[] | undefined>
  speedThreshold?: MaybeRefOrGetter<number | undefined>
  idleDelay?: MaybeRefOrGetter<number | undefined>
  enableSpeedDelay?: boolean
  onItemsRendered?: (info: ItemsRenderedInfo) => void
}

export interface UseVScrollReturn {
  onScroll: (event: Event) => void
  scrollOffset: Readonly<ShallowRef<number>>
  totalLength: ComputedRef<number>
  sizeList: ComputedRef<number[]>
  startIndex: ComputedRef<number>
  endIndex: ComputedRef<number>
  showIndexList: ComputedRef<number[]>
}

export function buildCumulativeSizeList(
  itemCount: number,
  calcItemSize: (index: number) => number,
): { sizeList: number[]; totalLength: number } {
  const sizeList = new Array<number>(itemCount + 1)
  sizeList[0] = 0
  let totalLength = 0
  for (let i = 0; i < itemCount; i += 1) {
    totalLength += calcItemSize(i)
    sizeList[i + 1] = totalLength
  }
  return { sizeList, totalLength }
}

export function computeVisibleRange(
  sizeList: readonly number[],
  totalLength: number,
  scrollPos: number,
  viewportLength: number,
  overscanCount: number,
  itemCount: number,
): { startIndex: number; endIndex: number } {
  if (itemCount <= 0 || viewportLength <= 0 || totalLength <= 0) {
    return { startIndex: -1, endIndex: -1 }
  }

  const clampedScroll = Math.max(0, scrollPos)
  // 第一个包含 clampedScroll 像素的项：结束边界 sizeList[i + 1] > clampedScroll
  const firstAfterStart = binarySearchGt(sizeList, clampedScroll)
  const visibleStartIndex = Math.min(itemCount, Math.max(0, firstAfterStart - 1))

  const viewEnd = clampedScroll + viewportLength
  const visibleEndIndex =
    viewEnd >= totalLength
      ? itemCount
      : Math.min(itemCount, binarySearchGte(sizeList, viewEnd))

  return {
    startIndex: Math.max(0, visibleStartIndex - overscanCount),
    endIndex: Math.min(itemCount, Math.max(visibleStartIndex, visibleEndIndex) + overscanCount),
  }
}

export function useVScroll(props: UseVScrollProps): UseVScrollReturn {
  const direction = props.direction ?? 'row'
  const scrollOffset = shallowRef(0)
  let pendingOffset = 0
  let rafId: number | null = null

  const flushScrollOffset = () => {
    if (scrollOffset.value !== pendingOffset) {
      scrollOffset.value = pendingOffset
    }
  }

  const speedAwareFlush = useSpeedAwareCallback(flushScrollOffset, () => ({
    direction,
    speedThreshold: toValue(props.speedThreshold),
    idleDelay: toValue(props.idleDelay),
  }))

  if (getCurrentScope()) {
    onScopeDispose(() => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId)
        rafId = null
      }
    })
  }

  const onScroll = (event: Event) => {
    const el = event.currentTarget as Element | null
    if (!el) {
      return
    }
    const rawOffset = direction === 'row' ? el.scrollTop : el.scrollLeft
    const nextOffset = Math.max(0, rawOffset)
    if (nextOffset === pendingOffset) {
      return
    }
    pendingOffset = nextOffset

    if (props.enableSpeedDelay) {
      speedAwareFlush(event)
      return
    }

    if (rafId === null) {
      rafId = requestAnimationFrame(() => {
        rafId = null
        flushScrollOffset()
      })
    }
  }

  const sizeInfo = computed(() => {
    if (props.sizeVersion !== undefined) {
      toValue(props.sizeVersion)
    }
    const count = toValue(props.itemCount)
    return buildCumulativeSizeList(count, props.calcItemSize)
  })

  const totalLength = computed(() => sizeInfo.value.totalLength)
  const sizeList = computed(() => sizeInfo.value.sizeList)

  const range = computed(() => {
    const count = toValue(props.itemCount)
    const viewport = toValue(props.viewportLength)
    const overscan = toValue(props.overscanCount) ?? 10
    return computeVisibleRange(
      sizeList.value,
      totalLength.value,
      scrollOffset.value,
      viewport,
      overscan,
      count,
    )
  })

  const startIndex = computed(() => range.value.startIndex)
  const endIndex = computed(() => range.value.endIndex)

  if (props.onItemsRendered) {
    const stopRenderedWatch = watch(
      range,
      ({ startIndex: s, endIndex: e }) => {
        if (s >= 0) {
          props.onItemsRendered?.({
            overscanStartIndex: s,
            overscanStopIndex: e,
          })
        }
      },
      { immediate: true },
    )
    if (getCurrentScope()) {
      onScopeDispose(stopRenderedWatch)
    }
  }

  const showIndexList = computed(() => {
    const start = startIndex.value
    const end = endIndex.value
    if (start < 0 || end <= start) {
      const stayOnly = toValue(props.stayIndexList)
      const count = toValue(props.itemCount)
      if (!stayOnly || stayOnly.length === 0 || count <= 0) {
        return []
      }
      return Array.from(new Set(stayOnly.filter((idx) => idx >= 0 && idx < count))).sort(
        (a, b) => a - b,
      )
    }

    const stay = toValue(props.stayIndexList)
    if (!stay || stay.length === 0) {
      const list = new Array<number>(end - start)
      for (let i = start; i < end; i += 1) {
        list[i - start] = i
      }
      return list
    }

    const count = toValue(props.itemCount)
    const indexSet = new Set<number>()
    for (let i = 0; i < stay.length; i += 1) {
      const idx = stay[i]
      if (idx >= 0 && idx < count) {
        indexSet.add(idx)
      }
    }
    for (let i = start; i < end; i += 1) {
      indexSet.add(i)
    }
    return Array.from(indexSet).sort((a, b) => a - b)
  })

  return {
    onScroll,
    scrollOffset: readonly(scrollOffset),
    totalLength,
    sizeList,
    startIndex,
    endIndex,
    showIndexList,
  }
}
