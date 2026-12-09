import type { RowKeyValue } from '../../types'
import { writeCellValueImmutable } from './cellValueUtils'
import type { CellChangeItem } from './types'

/**
 * 基于 O(K) 不动点剪枝检测本批变更的有效行键唯一性冲突（涵盖显式主键及清空主键后的源下标回退键）。
 * 只要某行迁移被拒，其原键立即恢复为静止占用态，并级联拒绝所有依赖该键迁出的其他行，杜绝批量写入产生重复键。
 */
export function findConflictingPrimaryKeyRows<RecordType extends Record<string, any>>(params: {
  changes: readonly CellChangeItem<RecordType>[]
  allRecordByKey: ReadonlyMap<RowKeyValue, RecordType>
  sourceIndexByKey?: ReadonlyMap<RowKeyValue, number>
  getSourceRowKey: (record: RecordType, index: number) => RowKeyValue
}): Set<RowKeyValue> {
  const { changes, allRecordByKey, sourceIndexByKey, getSourceRowKey } = params
  const conflictingRows = new Set<RowKeyValue>()
  if (changes.length === 0) return conflictingRows

  const byRow = new Map<RowKeyValue, CellChangeItem<RecordType>[]>()
  for (let i = 0; i < changes.length; i += 1) {
    const ch = changes[i]
    const list = byRow.get(ch.rowKey)
    if (list) list.push(ch)
    else byRow.set(ch.rowKey, [ch])
  }

  const moving = new Map<RowKeyValue, RowKeyValue>()
  const targetRows = new Map<RowKeyValue, RowKeyValue[]>()

  byRow.forEach((rowChanges, origKey) => {
    const first = rowChanges[0]
    let projected = first.record
    for (let i = 0; i < rowChanges.length; i += 1) {
      const ch = rowChanges[i]
      projected = writeCellValueImmutable(projected, ch.dataIndex, ch.newValue, ch.columnKey)
    }
    const sourceIdx = sourceIndexByKey?.get(origKey) ?? first.rowIndex
    const nextKey = getSourceRowKey(projected, sourceIdx)
    if (Object.is(nextKey, origKey)) return

    moving.set(origKey, nextKey)
    const bucket = targetRows.get(nextKey)
    if (bucket) bucket.push(origKey)
    else targetRows.set(nextKey, [origKey])
  })

  if (moving.size === 0) return conflictingRows

  const queue: RowKeyValue[] = []
  const rejectRow = (origKey: RowKeyValue) => {
    if (conflictingRows.has(origKey)) return
    conflictingRows.add(origKey)
    moving.delete(origKey)
    queue.push(origKey)
  }

  // 第一轮：标记批内多行争夺同一目标键，或目标键被未迁移的静止记录占用的行
  targetRows.forEach((movers, nextKey) => {
    if (movers.length > 1) {
      for (let i = 0; i < movers.length; i += 1) {
        rejectRow(movers[i])
      }
      return
    }
    if (allRecordByKey.has(nextKey) && !moving.has(nextKey)) {
      rejectRow(movers[0])
    }
  })

  // 不动点级联：任意迁移被拒的 origKey 不会腾出，依赖它腾出的其他行也必须级联拒绝
  for (let head = 0; head < queue.length; head += 1) {
    const stayedKey = queue[head]
    const waiters = targetRows.get(stayedKey)
    if (!waiters) continue
    for (let i = 0; i < waiters.length; i += 1) {
      rejectRow(waiters[i])
    }
  }

  return conflictingRows
}
