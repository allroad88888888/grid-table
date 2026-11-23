import { useCallback } from 'react'
import type { UseVScrollProps } from './type'
import { useSpeedAwareCallback, type UseSpeedAwareCallbackOptions } from './useSpeedAwareCallback'
import { useVScrollCore } from './useVScroll'

export type UseVDelayScrollOptions = UseSpeedAwareCallbackOptions

export function useVDelayScroll(props: UseVScrollProps, options: UseVDelayScrollOptions = {}) {
  const useDelaySchedule = useCallback(
    (triggerRender: () => void, direction: 'row' | 'column') =>
      // eslint-disable-next-line react-hooks/rules-of-hooks
      useSpeedAwareCallback(triggerRender, { ...options, direction }),
    [options],
  )

  return useVScrollCore(props, useDelaySchedule)
}
