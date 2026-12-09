import type { Store } from '@einfach/core'
import { useAtomValue, useSetAtom } from '@einfach/vue'
import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import { redoStackAtom, undoStackAtom } from '../../state/store'
import type { ResolvedViewLeafColumn, RowKeyValue } from '../../types'
import { writeCellValueImmutable } from './cellValueUtils'
import { getRecordToken } from './recordIdentity'
import type {
  CellChangeItem,
  EditHistoryEntry,
  HistoryChangeSnapshot,
} from './types'

export interface UseEditHistoryOptions<RecordType> {
  enabled: MaybeRefOrGetter<boolean>
  maxHistorySize?: MaybeRefOrGetter<number>
  allRecordByKey: MaybeRefOrGetter<ReadonlyMap<RowKeyValue, RecordType>>
  sourceIndexByKey?: MaybeRefOrGetter<ReadonlyMap<RowKeyValue, number>>
  displayRows: MaybeRefOrGetter<readonly RecordType[]>
  rowKeyToIndex: MaybeRefOrGetter<ReadonlyMap<RowKeyValue, number>>
  allLeafColumnMap: MaybeRefOrGetter<ReadonlyMap<string, ResolvedViewLeafColumn<RecordType>>>
  columnKeyToIndex: MaybeRefOrGetter<ReadonlyMap<string, number>>
  getSourceRowKey?: (record: RecordType, index: number) => RowKeyValue
  hasExplicitRowKey?: (record: RecordType) => boolean
  validateHistoryChanges?: (changes: readonly CellChangeItem<RecordType>[]) => boolean
  onApplyHistoryChanges: (
    changes: CellChangeItem<RecordType>[],
    source: 'undo' | 'redo',
  ) => void
}

let historySeq = 0

/**
 * 基于 Einfach 原子状态的单元格编辑 Undo / Redo 历史栈（单格与批量粘贴均作为原子记录）
 */
export function useEditHistory<RecordType extends Record<string, any>>(
  store: Store,
  options: UseEditHistoryOptions<RecordType>,
) {
  const undoStack = useAtomValue(undoStackAtom, { store })
  const setUndoStack = useSetAtom(undoStackAtom, { store })
  const redoStack = useAtomValue(redoStackAtom, { store })
  const setRedoStack = useSetAtom(redoStackAtom, { store })

  const canUndo = computed(() => Boolean(toValue(options.enabled)) && undoStack.value.length > 0)
  const canRedo = computed(() => Boolean(toValue(options.enabled)) && redoStack.value.length > 0)

  const pushHistory = (
    changes: readonly CellChangeItem<RecordType>[],
    source: 'edit' | 'paste',
  ) => {
    if (!toValue(options.enabled) || changes.length === 0) return
    const maxSize = Math.max(1, toValue(options.maxHistorySize) ?? 100)

    // 按行聚合计算编辑后的行键与血统令牌，以同时支持“编辑主键列后撤销/重做”及“无显式主键时防删行错写”
    const rowProjectedMeta = new Map<
      RowKeyValue,
      {
        afterRowKey: RowKeyValue
        recordToken?: symbol
        usesIndexFallback: boolean
        afterUsesIndexFallback: boolean
      }
    >()
    const changesByRow = new Map<RowKeyValue, CellChangeItem<RecordType>[]>()
    for (let i = 0; i < changes.length; i += 1) {
      const ch = changes[i]
      const list = changesByRow.get(ch.rowKey)
      if (list) list.push(ch)
      else changesByRow.set(ch.rowKey, [ch])
    }

    const sourceIdxMap = options.sourceIndexByKey ? toValue(options.sourceIndexByKey) : undefined
    changesByRow.forEach((rowChanges, rowKey) => {
      const first = rowChanges[0]
      let projected = first.record
      for (let i = 0; i < rowChanges.length; i += 1) {
        const ch = rowChanges[i]
        projected = writeCellValueImmutable(projected, ch.dataIndex, ch.newValue, ch.columnKey)
      }
      const usesIndexFallback = options.hasExplicitRowKey
        ? !options.hasExplicitRowKey(first.record)
        : false
      const afterUsesIndexFallback = options.hasExplicitRowKey
        ? !options.hasExplicitRowKey(projected)
        : usesIndexFallback
      const resolvedFallbackIdx = sourceIdxMap?.get(rowKey) ?? first.rowIndex
      const afterRowKey = options.getSourceRowKey
        ? options.getSourceRowKey(projected, resolvedFallbackIdx)
        : rowKey
      rowProjectedMeta.set(rowKey, {
        afterRowKey,
        recordToken: getRecordToken(first.record),
        usesIndexFallback,
        afterUsesIndexFallback,
      })
    })

    const snapshots: HistoryChangeSnapshot[] = changes.map((item) => {
      const meta = rowProjectedMeta.get(item.rowKey)
      return {
        rowKey: item.rowKey,
        afterRowKey: meta?.afterRowKey ?? item.rowKey,
        recordToken: meta?.recordToken,
        usesIndexFallback: meta?.usesIndexFallback,
        afterUsesIndexFallback: meta?.afterUsesIndexFallback,
        rowIndex: item.rowIndex,
        columnKey: item.columnKey,
        columnIndex: item.columnIndex,
        dataIndex: item.dataIndex,
        oldValue: item.oldValue,
        newValue: item.newValue,
      }
    })

    const entry: EditHistoryEntry = {
      id: ++historySeq,
      source,
      changes: snapshots,
      timestamp: Date.now(),
    }

    const nextUndo = [...undoStack.value, entry]
    setUndoStack(nextUndo.length > maxSize ? nextUndo.slice(nextUndo.length - maxSize) : nextUndo)
    if (redoStack.value.length > 0) {
      setRedoStack([])
    }
  }

  const resolveSnapshotsToChanges = (
    snapshots: readonly HistoryChangeSnapshot[],
    direction: 'undo' | 'redo',
  ): CellChangeItem<RecordType>[] => {
    const recordMap = toValue(options.allRecordByKey)
    const rowIdxMap = toValue(options.rowKeyToIndex)
    const colMap = toValue(options.allLeafColumnMap)
    const colIdxMap = toValue(options.columnKeyToIndex)

    const items: CellChangeItem<RecordType>[] = []
    for (let i = 0; i < snapshots.length; i += 1) {
      const snap = snapshots[i]
      const targetRowKey = direction === 'undo' ? (snap.afterRowKey ?? snap.rowKey) : snap.rowKey
      const requireLineage =
        direction === 'undo'
          ? Boolean(snap.afterUsesIndexFallback ?? snap.usesIndexFallback)
          : Boolean(snap.usesIndexFallback)

      // 仅对规范行键仍存在的记录执行撤销/重做，严禁按旧行号回退写入其他已位移的行
      const record = recordMap.get(targetRowKey)
      const column = colMap.get(snap.columnKey)
      if (!record || !column) continue

      // 无显式主键（按行下标兜底）时额外校验对象血统令牌，防止删行位移后覆写其他记录
      if (requireLineage && snap.recordToken && getRecordToken(record) !== snap.recordToken) {
        continue
      }

      const liveRowIndex = rowIdxMap.get(targetRowKey) ?? snap.rowIndex
      const liveColIndex = colIdxMap.get(snap.columnKey) ?? snap.columnIndex

      items.push({
        rowKey: targetRowKey,
        rowIndex: liveRowIndex,
        columnKey: snap.columnKey,
        columnIndex: liveColIndex,
        dataIndex: snap.dataIndex ?? column.dataIndex,
        oldValue: direction === 'undo' ? snap.newValue : snap.oldValue,
        newValue: direction === 'undo' ? snap.oldValue : snap.newValue,
        record,
        column,
      })
    }
    return items
  }

  const undo = (): CellChangeItem<RecordType>[] | null => {
    if (!canUndo.value) return null
    const currentUndo = undoStack.value
    const entry = currentUndo[currentUndo.length - 1]
    if (!entry) return null

    const changes = resolveSnapshotsToChanges(entry.changes, 'undo')
    // 回放主键变更前针对当前数据源校验唯一性；存在冲突时不移动历史栈也不写回数据
    if (changes.length > 0 && options.validateHistoryChanges && !options.validateHistoryChanges(changes)) {
      return null
    }

    setUndoStack(currentUndo.slice(0, -1))
    setRedoStack([...redoStack.value, entry])

    if (changes.length > 0) {
      options.onApplyHistoryChanges(changes, 'undo')
    }
    return changes
  }

  const redo = (): CellChangeItem<RecordType>[] | null => {
    if (!canRedo.value) return null
    const currentRedo = redoStack.value
    const entry = currentRedo[currentRedo.length - 1]
    if (!entry) return null

    const changes = resolveSnapshotsToChanges(entry.changes, 'redo')
    if (changes.length > 0 && options.validateHistoryChanges && !options.validateHistoryChanges(changes)) {
      return null
    }

    setRedoStack(currentRedo.slice(0, -1))
    setUndoStack([...undoStack.value, entry])

    if (changes.length > 0) {
      options.onApplyHistoryChanges(changes, 'redo')
    }
    return changes
  }

  const clearHistory = () => {
    setUndoStack([])
    setRedoStack([])
  }

  return {
    undoStack,
    redoStack,
    canUndo,
    canRedo,
    pushHistory,
    undo,
    redo,
    clearHistory,
  }
}
