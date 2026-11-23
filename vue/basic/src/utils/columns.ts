import type {
  ColumnFixed,
  GridColumn,
  HeaderGridCell,
  ResolvedLeafColumn,
} from '../types'

export function resolveColumnKey<T>(col: GridColumn<T>, fallbackPath: string): string {
  if (col.key) return col.key
  if (typeof col.dataIndex === 'string') return col.dataIndex
  if (Array.isArray(col.dataIndex) && col.dataIndex.length > 0) {
    return col.dataIndex.join('.')
  }
  return fallbackPath
}

export function readCellValue<T>(record: T, dataIndex?: string | string[]): any {
  if (!record || dataIndex === undefined) return undefined
  if (typeof dataIndex === 'string') {
    return (record as Record<string, any>)[dataIndex]
  }
  let curr: any = record
  for (let i = 0; i < dataIndex.length; i += 1) {
    if (curr == null) return undefined
    curr = curr[dataIndex[i]]
  }
  return curr
}

/**
 * 将顶层列按 fixed: 'left' -> 普通列 -> fixed: 'right' 稳定重排，
 * 并向下继承分组父列的 fixed 属性。
 */
export function normalizeColumnTree<T>(columns: GridColumn<T>[]): GridColumn<T>[] {
  const leftCols: GridColumn<T>[] = []
  const centerCols: GridColumn<T>[] = []
  const rightCols: GridColumn<T>[] = []

  const propagateFixed = (col: GridColumn<T>, inheritedFixed?: ColumnFixed): GridColumn<T> => {
    const fixed = col.fixed ?? inheritedFixed
    if (col.children && col.children.length > 0) {
      return {
        ...col,
        fixed,
        children: col.children.map((child) => propagateFixed(child, fixed)),
      }
    }
    return fixed ? { ...col, fixed } : col
  }

  for (let i = 0; i < columns.length; i += 1) {
    const normalized = propagateFixed(columns[i])
    if (normalized.fixed === 'left') leftCols.push(normalized)
    else if (normalized.fixed === 'right') rightCols.push(normalized)
    else centerCols.push(normalized)
  }

  return [...leftCols, ...centerCols, ...rightCols]
}

export function getHeaderMaxDepth<T>(columns: GridColumn<T>[]): number {
  let max = 1
  for (let i = 0; i < columns.length; i += 1) {
    const children = columns[i].children
    if (children && children.length > 0) {
      const depth = getHeaderMaxDepth(children) + 1
      if (depth > max) max = depth
    }
  }
  return max
}

/**
 * 同时构建扁平叶子列数组与多级表头单元格矩阵（自动计算 colStart / colSpan / rowSpan）
 */
export function buildColumnLayout<T>(
  rawColumns: GridColumn<T>[],
  defaultWidth = 120,
  defaultMinWidth = 50,
): {
  leafColumns: ResolvedLeafColumn<T>[]
  headerRows: HeaderGridCell<T>[][]
  maxDepth: number
} {
  const normalizedTree = normalizeColumnTree(rawColumns)
  const maxDepth = normalizedTree.length > 0 ? getHeaderMaxDepth(normalizedTree) : 1
  const headerRows: HeaderGridCell<T>[][] = Array.from({ length: maxDepth }, () => [])
  const leafColumns: ResolvedLeafColumn<T>[] = []

  let leafCursor = 0

  const walk = (cols: GridColumn<T>[], depth: number, pathPrefix: string) => {
    for (let i = 0; i < cols.length; i += 1) {
      const col = cols[i]
      const currentPath = `${pathPrefix}_${i}`
      const key = resolveColumnKey(col, `col${currentPath}`)

      if (col.children && col.children.length > 0) {
        const startLeaf = leafCursor
        walk(col.children, depth + 1, currentPath)
        const colSpan = leafCursor - startLeaf
        if (colSpan > 0) {
          headerRows[depth].push({
            key: `group_${depth}_${key}_${startLeaf}`,
            column: col,
            rowIndex: depth,
            colStart: startLeaf,
            colSpan,
            rowSpan: 1,
            isLeaf: false,
            fixed: col.fixed,
          })
        }
      } else {
        const minW = col.minWidth ?? defaultMinWidth
        const maxW = col.maxWidth ?? Infinity
        const baseW = Math.min(maxW, Math.max(minW, col.width ?? defaultWidth))
        const leaf: ResolvedLeafColumn<T> = {
          ...col,
          key,
          baseWidth: baseW,
          effectiveMinWidth: minW,
          effectiveMaxWidth: maxW,
          effectiveFlexGrow: col.flexGrow ?? (col.internalType ? 0 : 1),
        }
        leafColumns.push(leaf)
        headerRows[depth].push({
          key,
          column: col,
          leafColumn: leaf,
          rowIndex: depth,
          colStart: leafCursor,
          colSpan: 1,
          rowSpan: maxDepth - depth,
          isLeaf: true,
          fixed: col.fixed,
        })
        leafCursor += 1
      }
    }
  }

  walk(normalizedTree, 0, '')

  return {
    leafColumns,
    headerRows,
    maxDepth,
  }
}

/**
 * 计算最终每列像素宽度（合并用户拖拽宽度覆盖 + 容器剩余宽度 flexGrow 分配）
 */
export function computeEffectiveColumnWidths<T>(
  leafColumns: readonly ResolvedLeafColumn<T>[],
  resizedWidths: ReadonlyMap<string, number>,
  containerWidth: number,
): number[] {
  const count = leafColumns.length
  if (count === 0) return []

  const widths = new Array<number>(count)
  let totalBase = 0
  let totalFlexGrow = 0

  for (let i = 0; i < count; i += 1) {
    const col = leafColumns[i]
    const manualWidth = resizedWidths.get(col.key)
    const w =
      manualWidth !== undefined
        ? Math.min(col.effectiveMaxWidth, Math.max(col.effectiveMinWidth, manualWidth))
        : col.baseWidth
    widths[i] = w
    totalBase += w
    // 手动拖拽调整过宽度的列不再被自动拉伸，尊重用户手调宽度
    if (manualWidth === undefined && col.effectiveFlexGrow > 0) {
      totalFlexGrow += col.effectiveFlexGrow
    }
  }

  const extraSpace = containerWidth - totalBase
  if (extraSpace > 1 && totalFlexGrow > 0) {
    let distributed = 0
    let lastFlexIndex = -1
    for (let i = 0; i < count; i += 1) {
      const col = leafColumns[i]
      if (!resizedWidths.has(col.key) && col.effectiveFlexGrow > 0) {
        const share = Math.floor((extraSpace * col.effectiveFlexGrow) / totalFlexGrow)
        const clamped = Math.min(col.effectiveMaxWidth, widths[i] + share)
        distributed += clamped - widths[i]
        widths[i] = clamped
        lastFlexIndex = i
      }
    }
    // 消除向下取整的像素余数，避免右侧出现 1~2px 缝隙
    const remainder = Math.floor(extraSpace - distributed)
    if (remainder > 0 && lastFlexIndex >= 0) {
      const lastCol = leafColumns[lastFlexIndex]
      widths[lastFlexIndex] = Math.min(
        lastCol.effectiveMaxWidth,
        widths[lastFlexIndex] + remainder,
      )
    }
  }

  return widths
}

export interface StickyColumnsMeta {
  stayIndices: number[]
  leftOffsets: Map<number, number>
  rightOffsets: Map<number, number>
  lastLeftFixedIndex: number
  firstRightFixedIndex: number
}

export function computeStickyColumnsMeta<T>(
  leafColumns: readonly ResolvedLeafColumn<T>[],
  colWidths: readonly number[],
): StickyColumnsMeta {
  const stayIndices: number[] = []
  const leftOffsets = new Map<number, number>()
  const rightOffsets = new Map<number, number>()
  let lastLeftFixedIndex = -1
  let firstRightFixedIndex = -1

  let accLeft = 0
  for (let i = 0; i < leafColumns.length; i += 1) {
    if (leafColumns[i].fixed === 'left') {
      leftOffsets.set(i, accLeft)
      accLeft += colWidths[i] ?? 0
      stayIndices.push(i)
      lastLeftFixedIndex = i
    }
  }

  let accRight = 0
  for (let i = leafColumns.length - 1; i >= 0; i -= 1) {
    if (leafColumns[i].fixed === 'right') {
      rightOffsets.set(i, accRight)
      accRight += colWidths[i] ?? 0
      stayIndices.push(i)
      firstRightFixedIndex = i
    }
  }

  stayIndices.sort((a, b) => a - b)

  return {
    stayIndices,
    leftOffsets,
    rightOffsets,
    lastLeftFixedIndex,
    firstRightFixedIndex,
  }
}
