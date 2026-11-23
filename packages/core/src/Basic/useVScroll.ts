import { useCallback, useEffect, useMemo, useRef } from 'react'
import { Options } from './option'
import { useDoRender } from '../utils/useDoRender'
import type { UseVScrollProps } from './type'
import { useTransition } from './useTransition'
import { binarySearchGte } from '../utils/binarySearch'

export function useVScrollCore(
  props: UseVScrollProps,
  useScheduleScroll: (
    triggerRender: () => void,
    direction: 'row' | 'column',
  ) => (event: Event) => void,
) {
  const { itemCount, overscanCount = 10, calcItemSize, onItemsRendered, direction = 'row' } = props

  const length = direction === 'row' ? props.height : props.width

  const [isPending, startTransition] = useTransition()

  const { stateProp } = Options[direction]

  const doRender = useDoRender()
  const stateRef = useRef({
    stateScrollTop: 0,
    stateScrollLeft: 0,
  })
  const currentScrollOffset = stateRef.current[stateProp]

  const { totalLength, sizeList } = useMemo(() => {
    const tempListSize = [0]
    let tempTotalHeight = 0
    for (let i = 0; i < itemCount; i += 1) {
      const tempCurrentHeight = calcItemSize(i)
      tempTotalHeight += tempCurrentHeight
      tempListSize.push(tempTotalHeight)
    }
    return {
      totalLength: tempTotalHeight,
      sizeList: tempListSize,
    }
  }, [itemCount, calcItemSize])

  const { startIndex, endIndex } = useMemo(() => {
    if (!itemCount || length === 0) {
      return {
        startIndex: -1,
        endIndex: -1,
      }
    }

    const visibleStartIndex = binarySearchGte(sizeList, currentScrollOffset)

    let visibleEndIndex: number
    if (currentScrollOffset + length >= totalLength) {
      visibleEndIndex = sizeList.length
    } else {
      visibleEndIndex = binarySearchGte(sizeList, currentScrollOffset + length)
    }

    return {
      startIndex: Math.max(0, visibleStartIndex - overscanCount),
      endIndex: Math.min(itemCount, visibleEndIndex + overscanCount),
    }
  }, [currentScrollOffset, itemCount, length, overscanCount, sizeList, totalLength])

  useEffect(() => {
    if (onItemsRendered && startIndex >= 0) {
      onItemsRendered({
        overscanStartIndex: startIndex,
        overscanStopIndex: endIndex,
      })
    }
  })

  const triggerRender = useCallback(() => {
    startTransition(doRender)
  }, [doRender, startTransition])

  const scheduleScroll = useScheduleScroll(triggerRender, direction)

  const onScroll = useCallback(
    (event: Event) => {
      const { scrollTop, scrollLeft } = event.currentTarget as Element
      const prevValue = stateRef.current[stateProp]
      stateRef.current.stateScrollTop = Math.max(scrollTop, 0)
      stateRef.current.stateScrollLeft = Math.max(scrollLeft, 0)

      // 仅当本方向的偏移量实际变化时才触发渲染调度
      if (stateRef.current[stateProp] !== prevValue) {
        scheduleScroll(event)
      }
    },
    [scheduleScroll, stateProp],
  )

  const showIndexList = useMemo(() => {
    if (!props.stayIndexList) {
      return Array.from({ length: endIndex - startIndex }, (_, index) => startIndex + index)
    }
    const indexList = new Set(props.stayIndexList)
    for (let index = startIndex; index < endIndex; index += 1) {
      indexList.add(index)
    }
    return Array.from(indexList)
  }, [endIndex, props.stayIndexList, startIndex])

  return {
    onScroll,
    totalLength,
    sizeList,
    startIndex,
    endIndex,
    showIndexList,
    isPending,
  }
}

function useRafSchedule(triggerRender: () => void) {
  const tickingRef = useRef(false)

  const rafCallback = useCallback(() => {
    tickingRef.current = false
    triggerRender()
  }, [triggerRender])

  return useCallback(() => {
    if (!tickingRef.current) {
      requestAnimationFrame(rafCallback)
      tickingRef.current = true
    }
  }, [rafCallback])
}

export function useVScroll(props: UseVScrollProps) {
  return useVScrollCore(props, useRafSchedule)
}
