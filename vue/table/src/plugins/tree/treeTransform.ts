import type { ResolvedViewLeafColumn, RowKeyValue } from '../../types'
import { readCellValue } from '../../utils/columns'
import { matchFilter } from '../filter/filterUtils'
import type { FilterState } from '../filter/types'
import { sortRecordsMulti } from '../sort/sortUtils'
import type { SortState } from '../sort/types'
import { propagateClonedKeys, type ParentSlotKey } from './treeAnalyze'

/**
 * 树形表层级过滤（保留命中节点及其完整祖先链，非递归后序栈），同时透传原记录规范键。
 */
export function filterTreeRows<RecordType>(
  roots: readonly RecordType[],
  filterState: FilterState,
  columnMap: ReadonlyMap<string, ResolvedViewLeafColumn<RecordType>>,
  childrenField: string,
  recordKeyMap?: WeakMap<object, RowKeyValue>,
  duplicateKeyMap?: WeakMap<object, Map<ParentSlotKey, RowKeyValue[]>>,
): RecordType[] {
  if (roots.length === 0 || filterState.size === 0) {
    return roots as RecordType[]
  }

  const activeFilters: Array<{
    col: ResolvedViewLeafColumn<RecordType>
    value: FilterState extends Map<string, infer V> ? V : never
    dataIndex: string | string[]
  }> = []

  filterState.forEach((value, colKey) => {
    const col = columnMap.get(colKey)
    if (!col) return
    activeFilters.push({ col, value, dataIndex: col.dataIndex ?? col.key })
  })

  if (activeFilters.length === 0) {
    return roots as RecordType[]
  }

  const isRowMatched = (rec: RecordType): boolean => {
    for (let f = 0; f < activeFilters.length; f += 1) {
      const { col, value, dataIndex } = activeFilters[f]
      const ok = col.filterFn
        ? col.filterFn(rec, value)
        : matchFilter(readCellValue(rec, dataIndex), value)
      if (!ok) return false
    }
    return true
  }

  const cloneWithKey = (orig: RecordType, nextChildren: RecordType[] | undefined): RecordType => {
    const cloned = { ...orig, [childrenField]: nextChildren } as RecordType
    propagateClonedKeys(orig, cloned, recordKeyMap, duplicateKeyMap)
    return cloned
  }

  const mapped = new Map<RecordType, RecordType | null>()
  const stack: Array<{ node: RecordType; visited: boolean }> = []
  for (let i = roots.length - 1; i >= 0; i -= 1) {
    stack.push({ node: roots[i], visited: false })
  }

  while (stack.length > 0) {
    const { node, visited } = stack.pop()!
    const rawChildren = (node as Record<string, any>)?.[childrenField]
    const children = Array.isArray(rawChildren) ? (rawChildren as RecordType[]) : null

    if (!children || children.length === 0) {
      mapped.set(node, isRowMatched(node) ? node : null)
      continue
    }

    if (!visited) {
      stack.push({ node, visited: true })
      for (let i = children.length - 1; i >= 0; i -= 1) {
        stack.push({ node: children[i], visited: false })
      }
    } else {
      const nextChildren: RecordType[] = []
      let unchanged = true
      for (let i = 0; i < children.length; i += 1) {
        const kept = mapped.get(children[i]) ?? null
        if (kept) {
          nextChildren.push(kept)
          if (kept !== children[i]) unchanged = false
        } else {
          unchanged = false
        }
      }
      if (nextChildren.length > 0) {
        mapped.set(node, unchanged ? node : cloneWithKey(node, nextChildren))
      } else if (isRowMatched(node)) {
        mapped.set(node, cloneWithKey(node, undefined))
      } else {
        mapped.set(node, null)
      }
    }
  }

  const result: RecordType[] = []
  for (let i = 0; i < roots.length; i += 1) {
    const kept = mapped.get(roots[i])
    if (kept) result.push(kept)
  }
  return result
}

/**
 * 树形表同级兄弟排序（显式后序栈迭代实现，万层深树零栈溢出），并保持原记录规范键。
 */
export function sortTreeRows<RecordType>(
  roots: readonly RecordType[],
  sortState: SortState,
  columnMap: ReadonlyMap<string, ResolvedViewLeafColumn<RecordType>>,
  childrenField: string,
  recordKeyMap?: WeakMap<object, RowKeyValue>,
  duplicateKeyMap?: WeakMap<object, Map<ParentSlotKey, RowKeyValue[]>>,
): RecordType[] {
  if (roots.length === 0 || sortState.length === 0) {
    return roots as RecordType[]
  }

  const sortedMap = new Map<RecordType, RecordType>()
  const stack: Array<{ node: RecordType; visited: boolean }> = []
  for (let i = roots.length - 1; i >= 0; i -= 1) {
    stack.push({ node: roots[i], visited: false })
  }

  while (stack.length > 0) {
    const { node, visited } = stack.pop()!
    const rawChildren = (node as Record<string, any>)?.[childrenField]
    const children = Array.isArray(rawChildren) ? (rawChildren as RecordType[]) : null

    if (!children || children.length === 0) {
      sortedMap.set(node, node)
      continue
    }

    if (!visited) {
      stack.push({ node, visited: true })
      for (let i = children.length - 1; i >= 0; i -= 1) {
        stack.push({ node: children[i], visited: false })
      }
    } else {
      const resolvedChildren = children.map((c) => sortedMap.get(c) ?? c)
      const sortedChildren = sortRecordsMulti(resolvedChildren, sortState, columnMap)
      const cloned = { ...node, [childrenField]: sortedChildren } as RecordType
      propagateClonedKeys(node, cloned, recordKeyMap, duplicateKeyMap)
      sortedMap.set(node, cloned)
    }
  }

  const resolvedRoots = roots.map((r) => sortedMap.get(r) ?? r)
  return sortRecordsMulti(resolvedRoots, sortState, columnMap)
}
