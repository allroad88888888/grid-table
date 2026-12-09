import { computed, shallowRef, toValue, type MaybeRefOrGetter } from 'vue'
import type { RowKeyValue, ViewRowSelectionConfig } from '../../types'

export interface UseRowSelectionOptions<RecordType> {
  rowSelection: MaybeRefOrGetter<ViewRowSelectionConfig<RecordType> | undefined>
  controlledKeys: MaybeRefOrGetter<RowKeyValue[] | undefined>
  displayRows: MaybeRefOrGetter<readonly RecordType[]>
  allRecordByKey: MaybeRefOrGetter<ReadonlyMap<RowKeyValue, RecordType>>
  getRecordKey: (record: RecordType, index: number) => RowKeyValue
  onSelectionChange: (keys: RowKeyValue[], rows: RecordType[]) => void
}

export function useRowSelection<RecordType>(options: UseRowSelectionOptions<RecordType>) {
  const internalSelectedKeys = shallowRef<RowKeyValue[]>(
    toValue(options.rowSelection)?.defaultSelectedRowKeys ?? [],
  )

  const effectiveSelectedKeys = computed<RowKeyValue[]>(() => {
    const ext = toValue(options.controlledKeys)
    if (ext !== undefined) return ext
    const cfgKeys = toValue(options.rowSelection)?.selectedRowKeys
    if (cfgKeys !== undefined) return cfgKeys
    return internalSelectedKeys.value
  })

  const selectedKeySet = computed(() => new Set<RowKeyValue>(effectiveSelectedKeys.value))

  const commitSelection = (nextKeys: RowKeyValue[]) => {
    const cfg = toValue(options.rowSelection)
    if (toValue(options.controlledKeys) === undefined && cfg?.selectedRowKeys === undefined) {
      internalSelectedKeys.value = nextKeys
    }
    const recordMap = toValue(options.allRecordByKey)
    const selectedRows: RecordType[] = []
    for (let i = 0; i < nextKeys.length; i += 1) {
      const rec = recordMap.get(nextKeys[i])
      if (rec) selectedRows.push(rec)
    }
    cfg?.onChange?.(nextKeys, selectedRows)
    options.onSelectionChange(nextKeys, selectedRows)
  }

  const toggleRowSelection = (record: RecordType, index: number) => {
    const cfg = toValue(options.rowSelection)
    if (!cfg || cfg.getCheckboxProps?.(record)?.disabled) return
    const key = options.getRecordKey(record, index)
    if (cfg.type === 'radio') {
      commitSelection([key])
      return
    }
    const next = new Set(selectedKeySet.value)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    commitSelection(Array.from(next))
  }

  const allSelectableInfo = computed(() => {
    const cfg = toValue(options.rowSelection)
    if (!cfg || cfg.type === 'radio') {
      return { allChecked: false, indeterminate: false }
    }
    const rows = toValue(options.displayRows)
    if (rows.length === 0 || selectedKeySet.value.size === 0) {
      return { allChecked: false, indeterminate: false }
    }
    const set = selectedKeySet.value
    const getProps = cfg.getCheckboxProps
    let enabledCount = 0
    let checkedCount = 0
    for (let i = 0; i < rows.length; i += 1) {
      if (getProps?.(rows[i])?.disabled) continue
      enabledCount += 1
      if (set.has(options.getRecordKey(rows[i], i))) checkedCount += 1
    }
    return {
      allChecked: enabledCount > 0 && checkedCount === enabledCount,
      indeterminate: checkedCount > 0 && checkedCount < enabledCount,
    }
  })

  const toggleSelectAll = () => {
    const cfg = toValue(options.rowSelection)
    if (!cfg) return
    const rows = toValue(options.displayRows)
    const getProps = cfg.getCheckboxProps
    const next = new Set(selectedKeySet.value)
    if (allSelectableInfo.value.allChecked) {
      for (let i = 0; i < rows.length; i += 1) {
        if (!getProps?.(rows[i])?.disabled) next.delete(options.getRecordKey(rows[i], i))
      }
    } else {
      for (let i = 0; i < rows.length; i += 1) {
        if (!getProps?.(rows[i])?.disabled) next.add(options.getRecordKey(rows[i], i))
      }
    }
    commitSelection(Array.from(next))
  }

  return {
    selectedKeySet,
    allSelectableInfo,
    toggleRowSelection,
    toggleSelectAll,
  }
}
