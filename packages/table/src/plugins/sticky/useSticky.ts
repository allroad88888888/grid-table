import type { CSSProperties } from 'react'
import { useCallback, useEffect, useMemo } from 'react'
import type { Getter, Store } from '@einfach/react'
import { atom, useAtomValue, useStore } from '@einfach/react'
import type { ColumnItemState, RowId, RowItemState } from '@grid-table/basic'
import {
  columnIdShowListAtom,
  columnSizeMapAtom,
  rowIdShowListAtom,
  rowSizeMapAtom,
  useBasic,
} from '@grid-table/basic'
import './sticky.css'
import type { StickyType, UseStickyProps } from './type'
import {
  stickyBottomAtom,
  StickyConfig,
  stickyLeftAtom,
  stickyRightAtom,
  stickyTopAtom,
} from './state'

/** 空数组常量，避免重复创建 */
const EmptyArray: string[] = []
const EmptyNumberArray: number[] = []

type StickyItemState = ColumnItemState | RowItemState

/**
 * 计算固定元素的位置信息
 * 若存在尚未写入 sizeMap 的元素则返回 null，等待下次 sizeMap 更新后再应用
 */
const calculatePositions = (
  ids: string[],
  sizeMap: Map<string, number>,
  startPosition: number,
  isReverse: boolean = false,
): number[] | null => {
  if (!isReverse) {
    const positions: number[] = []
    let currentPosition = startPosition

    for (let i = 0; i < ids.length; i += 1) {
      const size = sizeMap.get(ids[i])
      if (size === undefined) {
        return null
      }
      positions.push(currentPosition)
      currentPosition += size
    }

    return positions
  }

  // 反向顺序（右侧/底部固定）：从末尾往前累加偏移量
  const positions: number[] = new Array(ids.length)
  let currentPosition = startPosition

  for (let i = ids.length - 1; i >= 0; i -= 1) {
    const size = sizeMap.get(ids[i])
    if (size === undefined) {
      return null
    }
    positions[i] = currentPosition
    currentPosition += size
  }

  return positions
}

/**
 * 创建 sticky 样式更新函数
 */
const createStyleUpdater =
  <T extends StickyItemState>(
    position: string,
    positionValue: number,
    shadowType?: 'left' | 'right',
  ) =>
  (_getter: Getter, prevState: T): T => {
    const newStyle: CSSProperties = {
      ...prevState.style,
      [position]: positionValue,
    }

    const newClass = [...Array.from(prevState.className), `sticky-${position}`]

    if (shadowType === 'left') {
      newClass.push('sticky-shadow-left')
    } else if (shadowType === 'right') {
      newClass.push('sticky-shadow-right')
    }

    return {
      ...prevState,
      style: newStyle,
      className: new Set(newClass),
    }
  }

/**
 * 固定列/行功能的主要逻辑 hook
 *
 * @param props 固定功能配置参数
 * @param options 可选的外部 Store
 * @returns 返回固定元素的索引列表
 */
export function useSticky(
  props: UseStickyProps = {},
  {
    store: paramStore,
  }: {
    store?: Store
  } = {},
) {
  const {
    /** 底部/右侧固定的 ID 列表 */
    bottomIdList = EmptyArray,
    /** 顶部/左侧固定的 ID 列表 */
    topIdList = EmptyArray,
    /** 固定方向：'column' 为固定列，'row' 为固定行 */
    direction = 'column',
    /** 顶部固定时的起始空间偏移 */
    topSpace = 0,
    /** 是否启用固定功能并自动排序 */
    fixed = true,
  } = props

  const store = useStore({ store: paramStore })
  const { getColumnStateAtomById, getRowStateAtomById } = useBasic(store)
  const { setter } = store

  const stickyConfig = useMemo(() => {
    const isRow = direction === 'row'
    return {
      isRow,
      listAtom: isRow ? rowIdShowListAtom : columnIdShowListAtom,
      sizeMapAtom: isRow ? rowSizeMapAtom : columnSizeMapAtom,
      getStateAtomByIndex: isRow ? getRowStateAtomById : getColumnStateAtomById,
      topAtom: isRow ? stickyTopAtom : stickyLeftAtom,
      bottomAtom: isRow ? stickyBottomAtom : stickyRightAtom,
    }
  }, [direction, getColumnStateAtomById, getRowStateAtomById])

  useEffect(() => {
    const { topAtom, bottomAtom } = stickyConfig
    setter(bottomAtom, bottomIdList)
    setter(topAtom, topIdList)
  }, [bottomIdList, topIdList, setter, stickyConfig])

  /** 获取实际的固定元素 ID 列表 */
  const realTopIds = useAtomValue(
    StickyConfig[stickyConfig.isRow ? 'rowTop' : 'columnTop'].atomEntity,
    { store },
  )

  const realBottomIds = useAtomValue(
    StickyConfig[stickyConfig.isRow ? 'rowBottom' : 'columnBottom'].atomEntity,
    { store },
  )

  /**
   * 固定元素的自动排序：将固定元素排列到开头和结尾
   */
  const sortFixedElements = useCallback(() => {
    if (!fixed) return

    if (realTopIds.length === 0 && realBottomIds.length === 0) {
      return
    }

    return setter(stickyConfig.listAtom, (_getter, prev) => {
      const existingIds = new Set(prev)
      const allFixedIds = new Set([...realTopIds, ...realBottomIds])

      const validTopIds = realTopIds.filter((id) => existingIds.has(id))
      const validBottomIds = realBottomIds.filter((id) => existingIds.has(id))

      const newList: RowId[] = [
        ...validTopIds,
        ...prev.filter((id) => !allFixedIds.has(id)),
        ...validBottomIds,
      ]
      if (newList.length === prev.length) {
        for (let i = 0; i < prev.length; i += 1) {
          if (newList[i] !== prev[i]) {
            return newList
          }
        }
        return prev
      }
      return newList
    })
  }, [fixed, stickyConfig.listAtom, setter, realTopIds, realBottomIds])

  useEffect(() => {
    return sortFixedElements()
  }, [sortFixedElements])

  /** 监听 sizeMap 的变化 */
  const sizeMap = useAtomValue(stickyConfig.sizeMapAtom, { store })

  const applyStickyStyles = useCallback(
    (type: StickyType, ids: string[]) => {
      if (ids.length === 0) {
        return () => {}
      }

      const { position } = StickyConfig[type]
      const { getStateAtomByIndex } = stickyConfig
      const isTop = !type.includes('Bottom')

      const positions = calculatePositions(ids, sizeMap, isTop ? topSpace : 0, !isTop)
      if (!positions) {
        return () => {}
      }

      const cancelFunctions = ids.map((id, index) => {
        const atomEntity = getStateAtomByIndex(id)
        const positionValue = positions[index]

        let shadowType: 'left' | 'right' | undefined
        if (!stickyConfig.isRow) {
          if (position === 'left' && index === ids.length - 1) {
            shadowType = 'right'
          } else if (position === 'right' && index === 0) {
            shadowType = 'left'
          }
        }

        return setter(atomEntity, createStyleUpdater(position, positionValue, shadowType))!
      })

      return () => {
        cancelFunctions.forEach((cancel) => cancel())
      }
    },
    [stickyConfig, topSpace, setter, sizeMap],
  )

  useEffect(() => {
    return applyStickyStyles(`${direction}Top`, realTopIds)
  }, [applyStickyStyles, direction, realTopIds])

  useEffect(() => {
    return applyStickyStyles(`${direction}Bottom`, realBottomIds)
  }, [applyStickyStyles, direction, realBottomIds])

  const stayIndexListAtom = useMemo(() => {
    return atom((getter) => {
      const showIds = getter(stickyConfig.listAtom)

      if (showIds.length === 0) {
        return EmptyNumberArray
      }

      if (fixed) {
        const topIndexes = realTopIds.map((_, index) => index)
        const bottomIndexes = realBottomIds.map((_, index) => showIds.length - 1 - index)
        return [...topIndexes, ...bottomIndexes]
      }

      const indexMap = new Map<RowId, number>()
      showIds.forEach((id, index) => {
        indexMap.set(id, index)
      })

      return [...realTopIds, ...realBottomIds]
        .map((id) => indexMap.get(id))
        .filter((index): index is number => index !== undefined)
    })
  }, [stickyConfig.listAtom, fixed, realTopIds, realBottomIds])

  const stayIndexList = useAtomValue(stayIndexListAtom, { store })

  return {
    stayIndexList,
  }
}
