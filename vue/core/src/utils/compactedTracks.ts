export interface CompactedGridTracks {
  template: string
  lineStartMap: Map<number, number>
  trackCount: number
}

/**
 * 将稀疏可见索引列表压缩为最小数量的 CSS Grid 轨道定义（仅包含可见项轨道 + 间隙合并轨道）。
 *
 * 优势：
 * - 无论表格有 10 万行还是 100 万行、总高度几千万像素，生成的 CSS Grid 轨道数始终只有 ~30-60 条；
 * - 彻底突破 Chrome (100万) / Safari (10万) / Firefox (1万) 的显式 Grid 轨道上限；
 * - 支持任意小数/可变行高列宽，无需除以 baseSize 取整，零累积舍入误差。
 */
export function buildCompactedGridTracks(
  sortedVisibleIndices: readonly number[],
  sizeList: readonly number[],
  totalLength: number,
): CompactedGridTracks {
  if (totalLength <= 0 || sortedVisibleIndices.length === 0) {
    return {
      template: `${Math.max(0, totalLength)}px`,
      lineStartMap: new Map(),
      trackCount: 1,
    }
  }

  const parts: string[] = []
  const lineStartMap = new Map<number, number>()
  let cursor = 0
  let currentLine = 1

  for (let i = 0; i < sortedVisibleIndices.length; i += 1) {
    const idx = sortedVisibleIndices[i]
    const itemStart = sizeList[idx]
    const itemEnd = sizeList[idx + 1]
    if (itemStart === undefined || itemEnd === undefined) {
      continue
    }

    if (itemStart > cursor) {
      parts.push(`${itemStart - cursor}px`)
      currentLine += 1
    }

    const itemSize = Math.max(0, itemEnd - itemStart)
    parts.push(`${itemSize}px`)
    lineStartMap.set(idx, currentLine)
    currentLine += 1
    cursor = itemEnd
  }

  if (cursor < totalLength) {
    parts.push(`${totalLength - cursor}px`)
    currentLine += 1
  }

  return {
    template: parts.join(' '),
    lineStartMap,
    trackCount: currentLine - 1,
  }
}
