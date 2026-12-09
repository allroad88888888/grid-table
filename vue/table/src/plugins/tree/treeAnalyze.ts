import type { RowKeyValue } from '../../types'
import { propagateRecordToken } from '../edit/recordIdentity'
import type { FlattenedTreeRow } from './types'

export const ROOT_PARENT_KEY = Symbol('tree-root-parent')
export type ParentSlotKey = RowKeyValue | typeof ROOT_PARENT_KEY

export interface TreeMeta<RecordType> {
  parentKeys: Set<RowKeyValue>
  initialCollapsed: Set<RowKeyValue>
  allFlattened: FlattenedTreeRow<RecordType>[]
  recordKeyMap: WeakMap<object, RowKeyValue>
  duplicateKeyMap: WeakMap<object, Map<ParentSlotKey, RowKeyValue[]>>
  subtreeSizeMap: WeakMap<object, number>
}

function countSubtreeNodes(nodes: readonly unknown[], childrenField: string): number {
  let total = 0
  const stack: unknown[] = []
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    stack.push(nodes[i])
  }
  while (stack.length > 0) {
    const curr = stack.pop()
    total += 1
    const rawChildren = (curr as Record<string, any>)?.[childrenField]
    if (Array.isArray(rawChildren) && rawChildren.length > 0) {
      for (let i = rawChildren.length - 1; i >= 0; i -= 1) {
        stack.push(rawChildren[i])
      }
    }
  }
  return total
}

export function propagateClonedKeys(
  orig: unknown,
  cloned: unknown,
  recordKeyMap?: WeakMap<object, RowKeyValue>,
  duplicateKeyMap?: WeakMap<object, Map<ParentSlotKey, RowKeyValue[]>>,
) {
  if (!orig || typeof orig !== 'object' || !cloned || typeof cloned !== 'object') return
  propagateRecordToken(orig, cloned)
  if (recordKeyMap) {
    const k = recordKeyMap.get(orig)
    if (k !== undefined) recordKeyMap.set(cloned, k)
  }
  if (duplicateKeyMap) {
    const dup = duplicateKeyMap.get(orig)
    if (dup) duplicateKeyMap.set(cloned, dup)
  }
}

/**
 * 非递归迭代收集树形表所有父节点、默认折叠集合、全量展平节点与规范对象键映射
 */
export function analyzeTreeRows<RecordType>(
  roots: readonly RecordType[],
  options: {
    childrenField: string
    getRowKey: (record: RecordType, index: number) => RowKeyValue
    defaultExpandLevel: number
    defaultExpandAll: boolean
  },
): TreeMeta<RecordType> {
  const { childrenField, getRowKey, defaultExpandLevel, defaultExpandAll } = options
  const parentKeys = new Set<RowKeyValue>()
  const initialCollapsed = new Set<RowKeyValue>()
  const allFlattened: FlattenedTreeRow<RecordType>[] = []
  const recordKeyMap = new WeakMap<object, RowKeyValue>()
  const duplicateKeyMap = new WeakMap<object, Map<ParentSlotKey, RowKeyValue[]>>()
  const firstParentMap = new WeakMap<object, ParentSlotKey>()
  const subtreeSizeMap = new WeakMap<object, number>()
  const parentIndices: number[] = []

  const stack: Array<{
    record: RecordType
    level: number
    parentKey?: RowKeyValue
    parentIdx: number
  }> = []
  for (let i = roots.length - 1; i >= 0; i -= 1) {
    stack.push({ record: roots[i], level: 0, parentIdx: -1 })
  }

  let seq = 0
  while (stack.length > 0) {
    const item = stack.pop()!
    const currentIdx = seq
    const key = getRowKey(item.record, seq)
    seq += 1
    parentIndices.push(item.parentIdx)
    if (item.record && typeof item.record === 'object') {
      const obj = item.record as object
      const slot: ParentSlotKey = item.parentKey ?? ROOT_PARENT_KEY
      const existingDup = duplicateKeyMap.get(obj)
      if (existingDup) {
        const list = existingDup.get(slot)
        if (list) list.push(key)
        else existingDup.set(slot, [key])
      } else if (recordKeyMap.has(obj)) {
        const firstKey = recordKeyMap.get(obj)!
        const firstSlot = firstParentMap.get(obj) ?? ROOT_PARENT_KEY
        const bucket = new Map<ParentSlotKey, RowKeyValue[]>()
        bucket.set(firstSlot, [firstKey])
        const curList = bucket.get(slot)
        if (curList) curList.push(key)
        else bucket.set(slot, [key])
        duplicateKeyMap.set(obj, bucket)
        recordKeyMap.delete(obj)
      } else {
        recordKeyMap.set(obj, key)
        firstParentMap.set(obj, slot)
      }
    }
    const rawChildren = (item.record as Record<string, any>)?.[childrenField]
    const hasChildren = Array.isArray(rawChildren) && rawChildren.length > 0

    if (hasChildren) {
      parentKeys.add(key)
      if (!defaultExpandAll && item.level >= defaultExpandLevel) {
        initialCollapsed.add(key)
      }
      for (let i = rawChildren.length - 1; i >= 0; i -= 1) {
        stack.push({
          record: rawChildren[i] as RecordType,
          level: item.level + 1,
          parentKey: key,
          parentIdx: currentIdx,
        })
      }
    }

    allFlattened.push({
      key,
      record: item.record,
      level: item.level,
      hasChildren,
      parentKey: item.parentKey,
    })
  }

  // O(N) 自底向上统计每个节点的后代数量，供折叠态 O(1) 跳过子树
  const descendantCounts = new Int32Array(allFlattened.length)
  for (let i = allFlattened.length - 1; i >= 0; i -= 1) {
    const pIdx = parentIndices[i]
    if (pIdx >= 0) {
      descendantCounts[pIdx] += 1 + descendantCounts[i]
    }
    if (descendantCounts[i] > 0) {
      const rec = allFlattened[i].record
      if (rec && typeof rec === 'object') {
        subtreeSizeMap.set(rec as object, descendantCounts[i])
      }
    }
  }

  return {
    parentKeys,
    initialCollapsed,
    allFlattened,
    recordKeyMap,
    duplicateKeyMap,
    subtreeSizeMap,
  }
}

/**
 * 根据当前折叠集合非递归展平可见树形行
 */
export function flattenVisibleTreeRows<RecordType>(
  roots: readonly RecordType[],
  collapsedKeys: ReadonlySet<RowKeyValue>,
  options: {
    childrenField: string
    getRowKey: (record: RecordType, index: number) => RowKeyValue
    recordKeyMap?: WeakMap<object, RowKeyValue>
    duplicateKeyMap?: WeakMap<object, Map<ParentSlotKey, RowKeyValue[]>>
    subtreeSizeMap?: WeakMap<object, number>
  },
): FlattenedTreeRow<RecordType>[] {
  const { childrenField, getRowKey, recordKeyMap, duplicateKeyMap, subtreeSizeMap } = options
  const result: FlattenedTreeRow<RecordType>[] = []
  const dupCursorMap = duplicateKeyMap ? new Map<object, Map<ParentSlotKey, number>>() : null

  const stack: Array<{ record: RecordType; level: number; parentKey?: RowKeyValue }> = []
  for (let i = roots.length - 1; i >= 0; i -= 1) {
    stack.push({ record: roots[i], level: 0 })
  }

  let seq = 0
  while (stack.length > 0) {
    const item = stack.pop()!
    let canonicalKey: RowKeyValue | undefined
    if (item.record && typeof item.record === 'object') {
      const obj = item.record as object
      canonicalKey = recordKeyMap?.get(obj)
      if (canonicalKey === undefined && duplicateKeyMap && dupCursorMap) {
        const bucket = duplicateKeyMap.get(obj)
        if (bucket) {
          const slot: ParentSlotKey = item.parentKey ?? ROOT_PARENT_KEY
          const list = bucket.get(slot)
          if (list && list.length > 0) {
            let slotCursors = dupCursorMap.get(obj)
            if (!slotCursors) {
              slotCursors = new Map()
              dupCursorMap.set(obj, slotCursors)
            }
            const used = slotCursors.get(slot) ?? 0
            canonicalKey = list[Math.min(used, list.length - 1)]
            slotCursors.set(slot, used + 1)
          }
        }
      }
    }

    const key = canonicalKey !== undefined ? canonicalKey : getRowKey(item.record, seq)
    seq += 1
    const rawChildren = (item.record as Record<string, any>)?.[childrenField]
    const hasChildren = Array.isArray(rawChildren) && rawChildren.length > 0

    result.push({
      key,
      record: item.record,
      level: item.level,
      hasChildren,
      parentKey: item.parentKey,
    })

    if (hasChildren) {
      if (!collapsedKeys.has(key)) {
        for (let i = rawChildren.length - 1; i >= 0; i -= 1) {
          stack.push({
            record: rawChildren[i] as RecordType,
            level: item.level + 1,
            parentKey: key,
          })
        }
      } else {
        const cachedCount =
          item.record && typeof item.record === 'object'
            ? subtreeSizeMap?.get(item.record as object)
            : undefined
        if (cachedCount !== undefined) {
          seq += cachedCount
        } else if (!recordKeyMap && !duplicateKeyMap) {
          seq += countSubtreeNodes(rawChildren, childrenField)
        }
      }
    }
  }

  return result
}
