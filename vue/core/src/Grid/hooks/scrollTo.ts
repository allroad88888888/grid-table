import type { ScrollLogicalPosition } from '../type'

export function computeAxisScrollOffset(
  sizeList: readonly number[],
  index: number,
  viewportSize: number,
  currentScroll: number,
  stickyLeadingOffset: number = 0,
  logicalPosition: ScrollLogicalPosition = 'nearest',
): number {
  if (index < 0 || index + 1 >= sizeList.length) {
    return currentScroll
  }
  const itemStart = sizeList[index]
  const itemEnd = sizeList[index + 1]
  const itemSize = itemEnd - itemStart
  const effectiveViewport = Math.max(0, viewportSize - stickyLeadingOffset)

  // sizeList 坐标相对于 tbody 顶部；当 thead 位于 tbody 上方且 sticky top: 0 时，
  // 滚动容器 scrollTop = S 对应的 tbody 可视区间为 [S, S + effectiveViewport)。
  if (logicalPosition === 'start') {
    return Math.max(0, itemStart)
  }
  if (logicalPosition === 'end') {
    return Math.max(0, itemEnd - effectiveViewport)
  }
  if (logicalPosition === 'center') {
    return Math.max(0, itemStart - (effectiveViewport - itemSize) / 2)
  }

  // nearest：若目标项本身高于视口且当前视口已完全位于该项内部，保持不动避免来回跳动
  if (itemStart <= currentScroll && itemEnd >= currentScroll + effectiveViewport) {
    return currentScroll
  }
  // 目标项高于视口但当前视口尚未完全进入其中时，停靠到距离当前位置更近的一侧边缘
  if (itemSize > effectiveViewport) {
    const alignStart = Math.max(0, itemStart)
    const alignEnd = Math.max(0, itemEnd - effectiveViewport)
    return Math.abs(alignStart - currentScroll) <= Math.abs(alignEnd - currentScroll)
      ? alignStart
      : alignEnd
  }
  if (itemStart < currentScroll) {
    return Math.max(0, itemStart)
  }
  if (itemEnd > currentScroll + effectiveViewport) {
    return Math.max(0, itemEnd - effectiveViewport)
  }
  return currentScroll
}
