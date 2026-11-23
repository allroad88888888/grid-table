import type { TreeNode } from '../types'

export interface TagStyleConfig {
  paddingHorizontal: number
  borderWidth: number
  gap: number
  fontSize: number
  charWidthRatio: number
}

export interface AdaptiveTagsConfig {
  containerWidth: number
  tagStyle?: Partial<TagStyleConfig>
  moreTagWidth?: number
  reservedWidth?: number
  minTagCount?: number
  maxTagCount?: number
}

export interface AdaptiveTagsResult {
  visibleTagCount: number
  remainingTagCount: number
  showMoreTag: boolean
  totalRequiredWidth: number
  widthAnalysis: {
    tagWidths: number[]
    cumulativeWidths: number[]
    availableWidth: number
  }
}

const DEFAULT_CONFIG = {
  tagStyle: {
    paddingHorizontal: 4,
    borderWidth: 1,
    gap: 4,
    fontSize: 12,
    charWidthRatio: 0.8,
  } as TagStyleConfig,
  moreTagWidth: 40,
  reservedWidth: 60,
  minTagCount: 1,
  maxTagCount: 20,
}

function calculateTextWidth(text: string, fontSize: number, charWidthRatio: number): number {
  const chineseChars = (text.match(/[\u4e00-\u9fa5]/g) || []).length
  const otherChars = text.length - chineseChars
  return chineseChars * fontSize * 1.0 + otherChars * fontSize * charWidthRatio
}

function calculateTagWidth(node: TreeNode, tagStyle: TagStyleConfig): number {
  const textWidth = calculateTextWidth(node.label, tagStyle.fontSize, tagStyle.charWidthRatio)
  const paddingWidth = tagStyle.paddingHorizontal * 2
  const borderWidth = tagStyle.borderWidth * 2
  const closeButtonWidth = 16
  return textWidth + paddingWidth + borderWidth + closeButtonWidth
}

export function calculateAdaptiveTags(
  nodes: TreeNode[],
  config: AdaptiveTagsConfig,
): AdaptiveTagsResult {
  const mergedConfig = {
    ...DEFAULT_CONFIG,
    ...config,
    tagStyle: {
      ...DEFAULT_CONFIG.tagStyle,
      ...config.tagStyle,
    } as TagStyleConfig,
  }

  const { containerWidth, tagStyle, moreTagWidth, reservedWidth, minTagCount, maxTagCount } =
    mergedConfig

  const availableWidth = containerWidth - reservedWidth

  if (nodes.length === 0) {
    return {
      visibleTagCount: 0,
      remainingTagCount: 0,
      showMoreTag: false,
      totalRequiredWidth: 0,
      widthAnalysis: {
        tagWidths: [],
        cumulativeWidths: [],
        availableWidth,
      },
    }
  }

  if (availableWidth <= 0) {
    if (minTagCount > 0) {
      const forceShowCount = Math.min(minTagCount, nodes.length)
      const tagWidths = nodes
        .slice(0, forceShowCount)
        .map((node) => calculateTagWidth(node, tagStyle))
      let totalWidth = 0
      const cumulativeWidths: number[] = []

      for (let i = 0; i < forceShowCount; i += 1) {
        const gapWidth = i > 0 ? tagStyle.gap : 0
        totalWidth += tagWidths[i] + gapWidth
        cumulativeWidths.push(totalWidth)
      }

      return {
        visibleTagCount: forceShowCount,
        remainingTagCount: nodes.length - forceShowCount,
        showMoreTag: nodes.length > forceShowCount,
        totalRequiredWidth: totalWidth,
        widthAnalysis: {
          tagWidths,
          cumulativeWidths,
          availableWidth,
        },
      }
    }
    return {
      visibleTagCount: 0,
      remainingTagCount: nodes.length,
      showMoreTag: nodes.length > 0,
      totalRequiredWidth: 0,
      widthAnalysis: {
        tagWidths: [],
        cumulativeWidths: [],
        availableWidth,
      },
    }
  }

  const tagWidths = nodes.map((node) => calculateTagWidth(node, tagStyle))
  const cumulativeWidths: number[] = []
  let totalWidth = 0
  let visibleTagCount = 0

  for (let i = 0; i < nodes.length && i < maxTagCount; i += 1) {
    const tagWidth = tagWidths[i]
    const gapWidth = i > 0 ? tagStyle.gap : 0
    const newTotalWidth = totalWidth + tagWidth + gapWidth

    const hasMoreTags = i < nodes.length - 1
    const widthWithMoreTag = hasMoreTags
      ? newTotalWidth + tagStyle.gap + moreTagWidth
      : newTotalWidth

    if (widthWithMoreTag <= availableWidth || i < minTagCount) {
      totalWidth = newTotalWidth
      visibleTagCount = i + 1
      cumulativeWidths.push(totalWidth)
    } else {
      break
    }
  }

  if (visibleTagCount < minTagCount && nodes.length > 0) {
    visibleTagCount = Math.min(minTagCount, nodes.length)
    totalWidth = 0
    for (let i = 0; i < visibleTagCount; i += 1) {
      const gapWidth = i > 0 ? tagStyle.gap : 0
      totalWidth += tagWidths[i] + gapWidth
      if (cumulativeWidths[i] === undefined) {
        cumulativeWidths[i] = totalWidth
      }
    }
  }

  const remainingTagCount = nodes.length - visibleTagCount
  return {
    visibleTagCount,
    remainingTagCount,
    showMoreTag: remainingTagCount > 0,
    totalRequiredWidth: totalWidth,
    widthAnalysis: {
      tagWidths,
      cumulativeWidths,
      availableWidth,
    },
  }
}

/**
 * 批量离屏测量自适应标签：
 * 将样本标签一次性挂载到单个隐藏包裹容器内，仅触发 1 次浏览器布局测量后整体移除，避免循环交替读写导致的强制同步回流。
 */
export function calculateAdaptiveTagsWithDOM(
  nodes: TreeNode[],
  containerElement: HTMLElement,
  config?: Partial<AdaptiveTagsConfig>,
): AdaptiveTagsResult {
  const containerWidth = containerElement.getBoundingClientRect().width
  if (containerWidth <= 0) {
    return calculateAdaptiveTags(nodes, { containerWidth: 240, ...config })
  }

  if (typeof window !== 'undefined' && containerElement && nodes.length > 0) {
    const limit = Math.min(nodes.length, (config?.maxTagCount || DEFAULT_CONFIG.maxTagCount) + 2)
    const sampleNodes = nodes.slice(0, limit)

    const batchHost = document.createElement('div')
    batchHost.style.cssText =
      'position:absolute;visibility:hidden;pointer-events:none;left:-9999px;top:0;display:flex;gap:4px;'

    const tagEls: HTMLSpanElement[] = new Array(sampleNodes.length)
    for (let i = 0; i < sampleNodes.length; i += 1) {
      const tempTag = document.createElement('span')
      tempTag.className = 'tree-select-tag'

      const content = document.createElement('span')
      content.className = 'tree-select-tag-content'
      content.textContent = sampleNodes[i].label

      const close = document.createElement('span')
      close.className = 'tree-select-tag-close'
      close.textContent = '×'

      tempTag.appendChild(content)
      tempTag.appendChild(close)
      batchHost.appendChild(tempTag)
      tagEls[i] = tempTag
    }

    containerElement.appendChild(batchHost)
    const tagWidths = tagEls.map(
      (el, idx) =>
        el.getBoundingClientRect().width ||
        calculateTagWidth(sampleNodes[idx], DEFAULT_CONFIG.tagStyle),
    )
    containerElement.removeChild(batchHost)

    const gap = 4
    let totalWidth = 0
    let visibleTagCount = 0
    const availableWidth = containerWidth - (config?.reservedWidth || DEFAULT_CONFIG.reservedWidth)
    const moreTagWidth = config?.moreTagWidth || DEFAULT_CONFIG.moreTagWidth
    const maxTagCount = config?.maxTagCount || DEFAULT_CONFIG.maxTagCount
    const minTagCount = config?.minTagCount || DEFAULT_CONFIG.minTagCount

    for (let i = 0; i < sampleNodes.length && i < maxTagCount; i += 1) {
      const tagWidth = tagWidths[i]
      const gapWidth = i > 0 ? gap : 0
      const newTotalWidth = totalWidth + tagWidth + gapWidth

      const hasMoreTags = i < nodes.length - 1
      const widthWithMoreTag = hasMoreTags ? newTotalWidth + gap + moreTagWidth : newTotalWidth

      if (widthWithMoreTag <= availableWidth || i < minTagCount) {
        totalWidth = newTotalWidth
        visibleTagCount = i + 1
      } else {
        break
      }
    }

    return {
      visibleTagCount,
      remainingTagCount: nodes.length - visibleTagCount,
      showMoreTag: nodes.length > visibleTagCount,
      totalRequiredWidth: totalWidth,
      widthAnalysis: {
        tagWidths,
        cumulativeWidths: tagWidths.slice(0, visibleTagCount).reduce((acc, width, i) => {
          const gapWidth = i > 0 ? gap : 0
          const total = (acc[i - 1] || 0) + width + gapWidth
          acc.push(total)
          return acc
        }, [] as number[]),
        availableWidth,
      },
    }
  }

  return calculateAdaptiveTags(nodes, { containerWidth, ...config })
}
