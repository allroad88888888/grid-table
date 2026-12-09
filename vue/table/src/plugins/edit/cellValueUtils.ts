import type { RowKeyValue } from '../../types'
import { propagateRecordToken } from './recordIdentity'
import type { CellChangeItem, EditTriggerMode, ViewEditConfig } from './types'

export function resolveEditConfig<RecordType>(
  raw: boolean | ViewEditConfig<RecordType> | undefined,
): {
  enabled: boolean
  trigger: EditTriggerMode
  defaultEditable: boolean
  enableHistory: boolean
  maxHistorySize: number
  mutateRecord: boolean
  beforeCommit?: (change: CellChangeItem<RecordType>) => boolean
} {
  if (!raw) {
    return {
      enabled: false,
      trigger: 'dblclick',
      defaultEditable: true,
      enableHistory: false,
      maxHistorySize: 100,
      mutateRecord: false,
    }
  }
  if (raw === true) {
    return {
      enabled: true,
      trigger: 'dblclick',
      defaultEditable: true,
      enableHistory: true,
      maxHistorySize: 100,
      mutateRecord: false,
    }
  }
  return {
    enabled: true,
    trigger: raw.trigger ?? 'dblclick',
    defaultEditable: raw.defaultEditable ?? true,
    enableHistory: raw.enableHistory ?? true,
    maxHistorySize: raw.maxHistorySize ?? 100,
    mutateRecord: raw.mutateRecord ?? false,
    beforeCommit: raw.beforeCommit,
  }
}

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

function isUnsafeKey(key: string): boolean {
  return UNSAFE_KEYS.has(key)
}

function normalizePath(dataIndex?: string | string[], fallbackKey?: string): string[] {
  if (typeof dataIndex === 'string' && dataIndex.length > 0) {
    return [dataIndex]
  }
  if (Array.isArray(dataIndex) && dataIndex.length > 0) {
    return dataIndex
  }
  if (fallbackKey && fallbackKey.length > 0) {
    return [fallbackKey]
  }
  return []
}

/**
 * 不可变写入嵌套字段（仅浅克隆受影响路径，绝不修改原始 record 对象）
 */
export function writeCellValueImmutable<T extends Record<string, any>>(
  record: T,
  dataIndex: string | string[] | undefined,
  value: unknown,
  fallbackKey?: string,
): T {
  const path = normalizePath(dataIndex, fallbackKey)
  if (path.length === 0) return record
  for (let i = 0; i < path.length; i += 1) {
    if (isUnsafeKey(path[i])) return record
  }

  if (path.length === 1) {
    const next = {
      ...record,
      [path[0]]: value,
    }
    propagateRecordToken(record, next)
    return next
  }

  const cloneAt = (target: Record<string, any>, depth: number): Record<string, any> => {
    const key = path[depth]
    const next = Array.isArray(target) ? [...target] : { ...target }
    if (depth === path.length - 1) {
      ;(next as Record<string, any>)[key] = value
      return next
    }
    const existing = target?.[key]
    const childBase =
      existing && typeof existing === 'object' ? (existing as Record<string, any>) : {}
    ;(next as Record<string, any>)[key] = cloneAt(childBase, depth + 1)
    return next
  }

  const next = cloneAt(record, 0) as T
  propagateRecordToken(record, next)
  return next
}

/**
 * 原地写入嵌套字段（仅在 mutateRecord: true 时使用）
 */
export function writeCellValueMutable<T extends Record<string, any>>(
  record: T,
  dataIndex: string | string[] | undefined,
  value: unknown,
  fallbackKey?: string,
): boolean {
  const path = normalizePath(dataIndex, fallbackKey)
  if (path.length === 0 || !record || typeof record !== 'object') return false
  for (let i = 0; i < path.length; i += 1) {
    if (isUnsafeKey(path[i])) return false
  }

  let cursor: Record<string, any> = record
  for (let i = 0; i < path.length - 1; i += 1) {
    const segment = path[i]
    const next = cursor[segment]
    if (!next || typeof next !== 'object') {
      cursor[segment] = {}
    }
    cursor = cursor[segment] as Record<string, any>
  }

  cursor[path[path.length - 1]] = value
  return true
}

function applyRowChanges<T extends Record<string, any>>(
  record: T,
  rowChanges: readonly CellChangeItem<T>[],
): T {
  let updated = record
  for (let i = 0; i < rowChanges.length; i += 1) {
    const ch = rowChanges[i]
    updated = writeCellValueImmutable(updated, ch.dataIndex, ch.newValue, ch.columnKey)
  }
  return updated
}

/**
 * 使用显式栈执行树形表的不可变更新（无递归调用，15,000+ 层深树不触发栈溢出）
 */
function buildNextTreeDataSource<T extends Record<string, any>>(
  roots: readonly T[],
  changesByRowKey: ReadonlyMap<RowKeyValue, CellChangeItem<T>[]>,
  getSourceRowKey: (record: T, index: number) => RowKeyValue,
  childrenField: string,
): T[] {
  interface Frame {
    nodes: readonly T[]
    index: number
    nextList: T[] | null
    changed: boolean
    pendingChildNode?: T
    pendingChildIdx?: number
    pendingRowChanges?: CellChangeItem<T>[]
  }

  let dfsIndex = 0
  const stack: Frame[] = [{ nodes: roots, index: 0, nextList: null, changed: false }]
  let lastResult: { list: readonly T[]; changed: boolean } | null = null

  while (stack.length > 0) {
    const frame = stack[stack.length - 1]

    if (frame.pendingChildNode !== undefined && lastResult !== null) {
      let nextNode = frame.pendingChildNode
      let nodeChanged = false
      if (frame.pendingRowChanges) {
        nextNode = applyRowChanges(nextNode, frame.pendingRowChanges)
        nodeChanged = true
      }
      if (lastResult.changed) {
        const clonedParent = {
          ...nextNode,
          [childrenField]: lastResult.list,
        }
        propagateRecordToken(nextNode, clonedParent)
        nextNode = clonedParent
        nodeChanged = true
      }
      if (nodeChanged) {
        if (!frame.nextList) {
          frame.nextList = frame.nodes.slice()
        }
        frame.nextList[frame.pendingChildIdx!] = nextNode
        frame.changed = true
      }
      frame.pendingChildNode = undefined
      frame.pendingChildIdx = undefined
      frame.pendingRowChanges = undefined
      lastResult = null
    }

    if (frame.index >= frame.nodes.length) {
      lastResult = {
        list: frame.changed && frame.nextList ? frame.nextList : frame.nodes,
        changed: frame.changed,
      }
      stack.pop()
      continue
    }

    const i = frame.index
    frame.index += 1
    const node = frame.nodes[i]
    const key = getSourceRowKey(node, dfsIndex)
    dfsIndex += 1

    const rowChanges = changesByRowKey.get(key)
    const rawChildren = node?.[childrenField]
    if (Array.isArray(rawChildren) && rawChildren.length > 0) {
      frame.pendingChildNode = node
      frame.pendingChildIdx = i
      frame.pendingRowChanges = rowChanges
      stack.push({ nodes: rawChildren as T[], index: 0, nextList: null, changed: false })
      continue
    }

    if (rowChanges) {
      if (!frame.nextList) {
        frame.nextList = frame.nodes.slice()
      }
      frame.nextList[i] = applyRowChanges(node, rowChanges)
      frame.changed = true
    }
  }

  return lastResult && lastResult.changed ? (lastResult.list as T[]) : [...roots]
}

/**
 * 按规范行键生成新的不可变 dataSource（支持普通表与超深树形表）
 */
export function buildNextDataSource<T extends Record<string, any>>(params: {
  dataSource: readonly T[]
  changes: readonly CellChangeItem<T>[]
  getSourceRowKey: (record: T, index: number) => RowKeyValue
  isTreeMode: boolean
  childrenField: string
}): T[] {
  const { dataSource, changes, getSourceRowKey, isTreeMode, childrenField } = params
  if (changes.length === 0) return [...dataSource]

  const changesByRowKey = new Map<RowKeyValue, CellChangeItem<T>[]>()
  for (let i = 0; i < changes.length; i += 1) {
    const item = changes[i]
    const bucket = changesByRowKey.get(item.rowKey)
    if (bucket) bucket.push(item)
    else changesByRowKey.set(item.rowKey, [item])
  }

  if (!isTreeMode) {
    const nextRows = new Array<T>(dataSource.length)
    for (let i = 0; i < dataSource.length; i += 1) {
      const rec = dataSource[i]
      const key = getSourceRowKey(rec, i)
      const rowChanges = changesByRowKey.get(key)
      nextRows[i] = rowChanges ? applyRowChanges(rec, rowChanges) : rec
    }
    return nextRows
  }

  return buildNextTreeDataSource(dataSource, changesByRowKey, getSourceRowKey, childrenField)
}
