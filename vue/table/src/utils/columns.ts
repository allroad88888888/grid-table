import type {
  ColumnFixed,
  ResolvedViewLeafColumn,
  ViewColumn,
  ViewHeaderGridCell,
} from '../types'

export {
  adjustScrollLeftForFixedColumns,
  buildCumulativeOffsets,
  computeEffectiveColumnWidths,
  computeHeaderCellPositionedStyle,
  computeStickyColumnsMeta,
  type StickyColumnsMeta,
} from './columnSizing'

export function resolveColumnKey<T>(col: ViewColumn<T>, fallbackPath: string): string {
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

export function formatCellText(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

/**
 * 收集全量业务叶子列（包含隐藏列），供筛选和排序查找列配置，避免隐藏列后撤销生效中的筛选/排序。
 */
export function collectAllLeafColumns<T>(
  columns: ViewColumn<T>[],
  options: {
    defaultWidth?: number
    defaultMinWidth?: number
    defaultMaxWidth?: number
  } = {},
): ResolvedViewLeafColumn<T>[] {
  const { defaultWidth = 120, defaultMinWidth = 52, defaultMaxWidth = Infinity } = options
  const leaves: ResolvedViewLeafColumn<T>[] = []

  const walk = (cols: ViewColumn<T>[], pathPrefix: string) => {
    let bizIndex = 0
    for (let i = 0; i < cols.length; i += 1) {
      const col = cols[i]
      const currentPath = col.internalType ? `${pathPrefix}_internal_${i}` : `${pathPrefix}_${bizIndex}`
      if (!col.internalType) bizIndex += 1
      const key = resolveColumnKey(col, `col${currentPath}`)
      if (col.children && col.children.length > 0) {
        walk(col.children, currentPath)
      } else {
        const minW = col.minWidth ?? defaultMinWidth
        const maxW = col.maxWidth ?? defaultMaxWidth
        const baseW = Math.min(maxW, Math.max(minW, col.width ?? defaultWidth))
        leaves.push({
          ...col,
          key,
          baseWidth: baseW,
          effectiveMinWidth: minW,
          effectiveMaxWidth: maxW,
          effectiveFlexGrow: col.flexGrow ?? (col.internalType ? 0 : 1),
        })
      }
    }
  }

  walk(columns, '')
  return leaves
}

/**
 * 过滤隐藏列并应用动态固定列覆盖（支持右键菜单动态固定/取消固定/隐藏）
 */
export function applyColumnVisibilityAndSticky<T>(
  columns: ViewColumn<T>[],
  hiddenKeys: ReadonlySet<string>,
  stickyOverrides: ReadonlyMap<string, ColumnFixed | null>,
  pathPrefix = '',
): ViewColumn<T>[] {
  const result: ViewColumn<T>[] = []
  let bizIndex = 0
  for (let i = 0; i < columns.length; i += 1) {
    const col = columns[i]
    const currentPath = col.internalType ? `${pathPrefix}_internal_${i}` : `${pathPrefix}_${bizIndex}`
    if (!col.internalType) bizIndex += 1
    const key = resolveColumnKey(col, `col${currentPath}`)

    if (hiddenKeys.has(key)) continue

    const hasOverride = stickyOverrides.has(key)
    const overrideFixed = hasOverride ? stickyOverrides.get(key) : undefined
    const resolvedFixed = hasOverride ? (overrideFixed ?? undefined) : col.fixed

    if (col.children && col.children.length > 0) {
      const nextChildren = applyColumnVisibilityAndSticky(
        col.children,
        hiddenKeys,
        stickyOverrides,
        currentPath,
      )
      if (nextChildren.length > 0) {
        result.push({ ...col, key, fixed: resolvedFixed, children: nextChildren })
      }
    } else {
      result.push({ ...col, key, fixed: resolvedFixed })
    }
  }
  return result
}

/**
 * 按 fixed: 'left' -> 普通列 -> fixed: 'right' 稳定重排，并向下继承父分组的 fixed 属性。
 */
export function normalizeColumnTree<T>(
  columns: ViewColumn<T>[],
  stickyOverrides?: ReadonlyMap<string, ColumnFixed | null>,
): ViewColumn<T>[] {
  const leftCols: ViewColumn<T>[] = []
  const centerCols: ViewColumn<T>[] = []
  const rightCols: ViewColumn<T>[] = []

  const propagateFixed = (col: ViewColumn<T>, inheritedFixed?: ColumnFixed): ViewColumn<T> => {
    const explicitlyUnstuck = Boolean(col.key && stickyOverrides?.get(col.key) === null)
    const fixed = explicitlyUnstuck ? undefined : (col.fixed ?? inheritedFixed)
    if (col.children && col.children.length > 0) {
      return {
        ...col,
        fixed,
        children: col.children.map((child) => propagateFixed(child, fixed)),
      }
    }
    return fixed ? { ...col, fixed } : { ...col, fixed: undefined }
  }

  for (let i = 0; i < columns.length; i += 1) {
    const normalized = propagateFixed(columns[i])
    if (normalized.fixed === 'left') leftCols.push(normalized)
    else if (normalized.fixed === 'right') rightCols.push(normalized)
    else centerCols.push(normalized)
  }

  return [...leftCols, ...centerCols, ...rightCols]
}

export function getHeaderMaxDepth<T>(columns: ViewColumn<T>[]): number {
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

export function buildViewColumnLayout<T>(
  rawColumns: ViewColumn<T>[],
  options: {
    defaultWidth?: number
    defaultMinWidth?: number
    defaultMaxWidth?: number
    hiddenKeys?: ReadonlySet<string>
    stickyOverrides?: ReadonlyMap<string, ColumnFixed | null>
  } = {},
): {
  leafColumns: ResolvedViewLeafColumn<T>[]
  headerRows: ViewHeaderGridCell<T>[][]
  maxDepth: number
} {
  const {
    defaultWidth = 120,
    defaultMinWidth = 52,
    defaultMaxWidth = Infinity,
    hiddenKeys = new Set<string>(),
    stickyOverrides = new Map<string, ColumnFixed | null>(),
  } = options

  const filtered = applyColumnVisibilityAndSticky(rawColumns, hiddenKeys, stickyOverrides)
  const normalizedTree = normalizeColumnTree(filtered, stickyOverrides)
  const maxDepth = normalizedTree.length > 0 ? getHeaderMaxDepth(normalizedTree) : 1
  const headerRows: ViewHeaderGridCell<T>[][] = Array.from({ length: maxDepth }, () => [])
  const leafColumns: ResolvedViewLeafColumn<T>[] = []

  let leafCursor = 0

  const walk = (cols: ViewColumn<T>[], depth: number, pathPrefix: string) => {
    for (let i = 0; i < cols.length; i += 1) {
      const col = cols[i]
      const currentPath = `${pathPrefix}_${i}`
      const key = resolveColumnKey(col, `col${currentPath}`)

      if (col.children && col.children.length > 0) {
        const startLeaf = leafCursor
        walk(col.children, depth + 1, currentPath)
        const colSpan = leafCursor - startLeaf
        if (colSpan > 0) {
          const firstLeafFixed = leafColumns[startLeaf]?.fixed
          let allSameFixed = Boolean(firstLeafFixed)
          for (let li = startLeaf + 1; li < leafCursor && allSameFixed; li += 1) {
            if (leafColumns[li]?.fixed !== firstLeafFixed) allSameFixed = false
          }
          headerRows[depth].push({
            key: `group_${depth}_${key}_${startLeaf}`,
            column: col,
            rowIndex: depth,
            colStart: startLeaf,
            colSpan,
            rowSpan: 1,
            isLeaf: false,
            fixed: allSameFixed ? firstLeafFixed : undefined,
          })
        }
      } else {
        const minW = col.minWidth ?? defaultMinWidth
        const maxW = col.maxWidth ?? defaultMaxWidth
        const baseW = Math.min(maxW, Math.max(minW, col.width ?? defaultWidth))
        const leaf: ResolvedViewLeafColumn<T> = {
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

  return { leafColumns, headerRows, maxDepth }
}
