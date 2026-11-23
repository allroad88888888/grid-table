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

  if (logicalPosition === 'start') {
    return Math.max(0, itemStart - stickyLeadingOffset)
  }
  if (logicalPosition === 'end') {
    return Math.max(0, itemEnd - viewportSize)
  }
  if (logicalPosition === 'center') {
    return Math.max(0, itemStart - stickyLeadingOffset - (effectiveViewport - itemSize) / 2)
  }

  // nearest
  if (itemStart < currentScroll + stickyLeadingOffset) {
    return Math.max(0, itemStart - stickyLeadingOffset)
  }
  if (itemEnd > currentScroll + viewportSize) {
    return Math.max(0, itemEnd - viewportSize)
  }
  return currentScroll
}
