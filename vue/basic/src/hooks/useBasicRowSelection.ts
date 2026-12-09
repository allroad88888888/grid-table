import { computed, shallowRef, type ComputedRef } from 'vue'
import type { RowKeyValue, RowSelectionConfig } from '../types'

export interface UseBasicRowSelectionOptions<RecordType extends Record<string, any>> {
  rowSelection: () => RowSelectionConfig<RecordType> | undefined
  selectedRowKeys: () => RowKeyValue[] | undefined
  displayRows: ComputedRef<RecordType[]>
  rowKeyToIndex: ComputedRef<Map<RowKeyValue, number>>
  getRecordKey: (record: RecordType, index: number) => RowKeyValue
  onUpdateSelectedRowKeys: (keys: RowKeyValue[]) => void
  onSelectionChange: (keys: RowKeyValue[], rows: RecordType[]) => void
}

/**
 * 基础表格行选择状态（支持多选、单选、全选/半选、禁用行与受控/非受控模式）
 */
export function useBasicRowSelection<RecordType extends Record<string, any>>(
  options: UseBasicRowSelectionOptions<RecordType>,
) {
  const internalSelectedKeys = shallowRef<RowKeyValue[]>(
    options.rowSelection()?.defaultSelectedRowKeys ?? [],
  )

  const effectiveSelectedKeys = computed<RowKeyValue[]>(() => {
    const propKeys = options.selectedRowKeys()
    if (propKeys !== undefined) return propKeys
    const cfgKeys = options.rowSelection()?.selectedRowKeys
    if (cfgKeys !== undefined) return cfgKeys
    return internalSelectedKeys.value
  })

  const selectedKeySet = computed(() => new Set<RowKeyValue>(effectiveSelectedKeys.value))

  const commitSelection = (nextKeys: RowKeyValue[]) => {
    const cfg = options.rowSelection()
    if (options.selectedRowKeys() === undefined && cfg?.selectedRowKeys === undefined) {
      internalSelectedKeys.value = nextKeys
    }
    options.onUpdateSelectedRowKeys(nextKeys)

    let selectedRows: RecordType[] = []
    if (nextKeys.length > 0) {
      const rows = options.displayRows.value
      const keyIndexMap = options.rowKeyToIndex.value
      selectedRows = []
      for (let i = 0; i < nextKeys.length; i += 1) {
        const idx = keyIndexMap.get(nextKeys[i])
        if (idx !== undefined) {
          selectedRows.push(rows[idx])
        }
      }
    }
    cfg?.onChange?.(nextKeys, selectedRows)
    options.onSelectionChange(nextKeys, selectedRows)
  }

  const toggleRowSelection = (record: RecordType, index: number) => {
    const cfg = options.rowSelection()
    if (!cfg) return
    if (cfg.getCheckboxProps?.(record)?.disabled) return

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
    const cfg = options.rowSelection()
    if (!cfg || cfg.type === 'radio') {
      return { allChecked: false, indeterminate: false }
    }
    const rows = options.displayRows.value
    if (rows.length === 0) return { allChecked: false, indeterminate: false }

    const set = selectedKeySet.value
    if (set.size === 0) return { allChecked: false, indeterminate: false }

    const getProps = cfg.getCheckboxProps
    let enabledCount = 0
    let checkedCount = 0
    for (let i = 0; i < rows.length; i += 1) {
      if (getProps?.(rows[i])?.disabled) continue
      enabledCount += 1
      if (set.has(options.getRecordKey(rows[i], i))) {
        checkedCount += 1
      }
    }
    return {
      allChecked: enabledCount > 0 && checkedCount === enabledCount,
      indeterminate: checkedCount > 0 && checkedCount < enabledCount,
    }
  })

  const toggleSelectAll = () => {
    const cfg = options.rowSelection()
    if (!cfg) return
    const rows = options.displayRows.value
    const getProps = cfg.getCheckboxProps

    if (allSelectableInfo.value.allChecked) {
      commitSelection([])
      return
    }

    const allKeys: RowKeyValue[] = []
    for (let i = 0; i < rows.length; i += 1) {
      if (!getProps?.(rows[i])?.disabled) {
        allKeys.push(options.getRecordKey(rows[i], i))
      }
    }
    commitSelection(allKeys)
  }

  return {
    effectiveSelectedKeys,
    selectedKeySet,
    allSelectableInfo,
    toggleRowSelection,
    toggleSelectAll,
  }
}
