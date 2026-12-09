import type { Store } from '@einfach/core'
import { computed, shallowRef, toValue, watch, type ComputedRef, type MaybeRefOrGetter } from 'vue'
import type { ResolvedViewLeafColumn, RowKeyValue } from '../../types'
import { filterRecords } from '../filter/filterUtils'
import type { FilterState } from '../filter/types'
import { sortRecordsMulti } from '../sort/sortUtils'
import type { SortState } from '../sort/types'
import type { TreeTableConfig } from '../tree/types'
import { useTreeTable } from '../tree/useTreeTable'

export interface UseTableDataOptions<RecordType> {
  dataSource: MaybeRefOrGetter<readonly RecordType[]>
  rowKey: MaybeRefOrGetter<string | ((record: RecordType, index: number) => RowKeyValue)>
  rowHeight: MaybeRefOrGetter<number | ((record: RecordType, index: number) => number)>
  headerRowHeight: MaybeRefOrGetter<number>
  treeConfig: MaybeRefOrGetter<TreeTableConfig<RecordType> | undefined>
  filterState: MaybeRefOrGetter<FilterState>
  remoteFilter: MaybeRefOrGetter<boolean>
  sortState: MaybeRefOrGetter<SortState>
  remoteSort: MaybeRefOrGetter<boolean>
  allColumnMap: MaybeRefOrGetter<ReadonlyMap<string, ResolvedViewLeafColumn<RecordType>>>
}

/**
 * 统一管理普通表与树形表的过滤、排序、展平、规范行键（防排序/筛选/折叠/复用对象键漂移）及行高版本
 */
export function useTableData<RecordType extends Record<string, any>>(
  store: Store,
  options: UseTableDataOptions<RecordType>,
) {
  const getRawRecordKey = (record: RecordType, index: number): RowKeyValue => {
    const tCfg = toValue(options.treeConfig)
    if (tCfg?.getRowKey) return tCfg.getRowKey(record, index)
    const rk = toValue(options.rowKey)
    if (typeof rk === 'function') return rk(record, index)
    return (record?.[rk] as RowKeyValue) ?? index
  }

  const {
    isTreeMode,
    indentSize: treeIndentSize,
    treeMeta,
    flattenedRows,
    rowTreeMetaMap,
    resolveTreeRecordKey,
    toggleRowExpand,
    expandAllRows,
    collapseAllRows,
    isRowCollapsed,
  } = useTreeTable(store, {
    dataSource: options.dataSource,
    treeConfig: options.treeConfig,
    getRowKey: getRawRecordKey,
    filterState: options.filterState,
    remoteFilter: options.remoteFilter,
    sortState: options.sortState,
    remoteSort: options.remoteSort,
    allColumnMap: options.allColumnMap,
  })

  // 普通表在排序/筛选前先为原始 dataSource 建立规范主键索引与源下标索引，避免无 id 时键漂移及历史 O(N²) 反查
  const flatSourceMeta = computed(() => {
    const uniqueKeyMap = new WeakMap<object, RowKeyValue>()
    const duplicateKeyMap = new WeakMap<object, RowKeyValue[]>()
    const allByKey = new Map<RowKeyValue, RecordType>()
    const sourceIndexByKey = new Map<RowKeyValue, number>()
    if (isTreeMode.value) {
      return { uniqueKeyMap, duplicateKeyMap, allByKey, sourceIndexByKey }
    }
    const src = toValue(options.dataSource)
    for (let i = 0; i < src.length; i += 1) {
      const rec = src[i]
      const key = getRawRecordKey(rec, i)
      allByKey.set(key, rec)
      sourceIndexByKey.set(key, i)
      if (rec && typeof rec === 'object') {
        const obj = rec as object
        const dup = duplicateKeyMap.get(obj)
        if (dup) {
          dup.push(key)
        } else if (uniqueKeyMap.has(obj)) {
          duplicateKeyMap.set(obj, [uniqueKeyMap.get(obj)!, key])
          uniqueKeyMap.delete(obj)
        } else {
          uniqueKeyMap.set(obj, key)
        }
      }
    }
    return { uniqueKeyMap, duplicateKeyMap, allByKey, sourceIndexByKey }
  })

  const displayRows: ComputedRef<RecordType[]> = computed<RecordType[]>(() => {
    if (isTreeMode.value) return flattenedRows.value.map((item) => item.record)
    let rows = toValue(options.dataSource) as RecordType[]
    const colMap = toValue(options.allColumnMap)
    const fState = toValue(options.filterState)
    if (!toValue(options.remoteFilter) && fState.size > 0) {
      rows = filterRecords(rows, fState, colMap)
    }
    const sState = toValue(options.sortState)
    if (!toValue(options.remoteSort) && sState.length > 0) {
      rows = sortRecordsMulti(rows, sState, colMap)
    }
    return rows
  })

  const displayRowKeys = computed<RowKeyValue[]>(() => {
    if (isTreeMode.value) {
      return flattenedRows.value.map((item) => item.key)
    }
    const rows = displayRows.value
    const { uniqueKeyMap, duplicateKeyMap } = flatSourceMeta.value
    const dupCursor = new Map<object, number>()
    const keys = new Array<RowKeyValue>(rows.length)
    for (let i = 0; i < rows.length; i += 1) {
      const rec = rows[i]
      let key: RowKeyValue | undefined
      if (rec && typeof rec === 'object') {
        const obj = rec as object
        key = uniqueKeyMap.get(obj)
        if (key === undefined) {
          const list = duplicateKeyMap.get(obj)
          if (list && list.length > 0) {
            const used = dupCursor.get(obj) ?? 0
            key = list[Math.min(used, list.length - 1)]
            dupCursor.set(obj, used + 1)
          }
        }
      }
      keys[i] = key !== undefined ? key : getRawRecordKey(rec, i)
    }
    return keys
  })

  const getRecordKey = (record: RecordType, index: number): RowKeyValue => {
    if (
      index >= 0 &&
      index < displayRowKeys.value.length &&
      displayRows.value[index] === record
    ) {
      return displayRowKeys.value[index]
    }
    if (isTreeMode.value) return resolveTreeRecordKey(record, index)
    if (record && typeof record === 'object') {
      const canonical = flatSourceMeta.value.uniqueKeyMap.get(record as object)
      if (canonical !== undefined) return canonical
    }
    return getRawRecordKey(record, index)
  }

  const rowKeyToIndex = computed(() => {
    const map = new Map<RowKeyValue, number>()
    const keys = displayRowKeys.value
    for (let i = 0; i < keys.length; i += 1) {
      map.set(keys[i], i)
    }
    return map
  })

  const allRecordByKey = computed(() => {
    if (isTreeMode.value && treeMeta.value) {
      const map = new Map<RowKeyValue, RecordType>()
      for (const item of treeMeta.value.allFlattened) {
        map.set(item.key, item.record)
      }
      return map
    }
    return flatSourceMeta.value.allByKey
  })

  const sourceIndexByKey = computed<ReadonlyMap<RowKeyValue, number>>(() => {
    if (isTreeMode.value && treeMeta.value) {
      const map = new Map<RowKeyValue, number>()
      const list = treeMeta.value.allFlattened
      for (let i = 0; i < list.length; i += 1) {
        map.set(list[i].key, i)
      }
      return map
    }
    return flatSourceMeta.value.sourceIndexByKey
  })

  const rowHeightRevision = shallowRef(0)
  watch(
    [() => toValue(options.rowHeight), displayRows],
    () => {
      if (typeof toValue(options.rowHeight) === 'function') {
        rowHeightRevision.value += 1
      }
    },
    { flush: 'sync' },
  )

  const rowSizeVersion = computed(() => {
    const rh = toValue(options.rowHeight)
    const staticH = typeof rh === 'number' ? rh : 0
    return ((toValue(options.headerRowHeight) * 31 + staticH) * 31 + rowHeightRevision.value) | 0
  })

  return {
    isTreeMode,
    treeIndentSize,
    treeMeta,
    flattenedRows,
    rowTreeMetaMap,
    displayRows,
    displayRowKeys,
    rowKeyToIndex,
    allRecordByKey,
    sourceIndexByKey,
    rowSizeVersion,
    getRecordKey,
    toggleRowExpand,
    expandAllRows,
    collapseAllRows,
    isRowCollapsed,
  }
}
