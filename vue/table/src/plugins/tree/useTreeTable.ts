import type { Store } from '@einfach/core'
import { useAtomValue, useSetAtom } from '@einfach/vue'
import { computed, toValue, watch, type MaybeRefOrGetter } from 'vue'
import { collapsedRowKeysAtom } from '../../state/store'
import type { ResolvedViewLeafColumn, RowKeyValue } from '../../types'
import type { FilterState } from '../filter/types'
import type { SortState } from '../sort/types'
import {
  analyzeTreeRows,
  filterTreeRows,
  flattenVisibleTreeRows,
  sortTreeRows,
} from './treeUtils'
import type { FlattenedTreeRow, TreeTableConfig } from './types'

export function useTreeTable<RecordType>(
  store: Store,
  options: {
    dataSource: MaybeRefOrGetter<readonly RecordType[]>
    treeConfig: MaybeRefOrGetter<TreeTableConfig<RecordType> | undefined>
    getRowKey: (record: RecordType, index: number) => RowKeyValue
    filterState: MaybeRefOrGetter<FilterState>
    remoteFilter: MaybeRefOrGetter<boolean>
    sortState: MaybeRefOrGetter<SortState>
    remoteSort: MaybeRefOrGetter<boolean>
    allColumnMap: MaybeRefOrGetter<ReadonlyMap<string, ResolvedViewLeafColumn<RecordType>>>
  },
) {
  const collapsedKeys = useAtomValue(collapsedRowKeysAtom, { store })
  const setCollapsedKeys = useSetAtom(collapsedRowKeysAtom, { store })

  const isTreeMode = computed(() => Boolean(toValue(options.treeConfig)))
  const childrenField = computed(() => toValue(options.treeConfig)?.childrenField ?? 'children')
  const indentSize = computed(() => toValue(options.treeConfig)?.indentSize ?? 18)

  const resolvedGetKey = (rec: RecordType, idx: number): RowKeyValue => {
    const cfg = toValue(options.treeConfig)
    return cfg?.getRowKey ? cfg.getRowKey(rec, idx) : options.getRowKey(rec, idx)
  }

  const treeMeta = computed(() => {
    const cfg = toValue(options.treeConfig)
    if (!cfg) return null
    return analyzeTreeRows(toValue(options.dataSource), {
      childrenField: cfg.childrenField ?? 'children',
      getRowKey: resolvedGetKey,
      defaultExpandLevel: cfg.defaultExpandLevel ?? 1,
      defaultExpandAll: Boolean(cfg.defaultExpandAll),
    })
  })

  let knownParentKeys = new Set<RowKeyValue>()
  let lastConfigSig = ''

  watch(
    [treeMeta, () => toValue(options.treeConfig)],
    ([meta, cfg]) => {
      if (!meta || !cfg) {
        knownParentKeys = new Set()
        lastConfigSig = ''
        setCollapsedKeys(new Set())
        return
      }
      const configSig = `${cfg.childrenField ?? 'children'}|${cfg.defaultExpandLevel ?? 1}|${Boolean(cfg.defaultExpandAll)}`
      if (configSig !== lastConfigSig || knownParentKeys.size === 0) {
        lastConfigSig = configSig
        knownParentKeys = new Set(meta.parentKeys)
        setCollapsedKeys(new Set(meta.initialCollapsed))
        return
      }

      // 相同 treeConfig 下更新 dataSource：保留既有节点的手动展开/折叠态，仅对全新父节点应用默认折叠规则
      const prev = collapsedKeys.value
      const next = new Set<RowKeyValue>()
      for (const k of prev) {
        if (meta.parentKeys.has(k)) {
          next.add(k)
        }
      }
      for (const k of meta.initialCollapsed) {
        if (!knownParentKeys.has(k)) {
          next.add(k)
        }
      }
      knownParentKeys = new Set(meta.parentKeys)
      setCollapsedKeys(next)
    },
    { immediate: true },
  )

  const resolveTreeRecordKey = (rec: RecordType, fallbackIndex: number): RowKeyValue => {
    const map = treeMeta.value?.recordKeyMap
    if (map && rec && typeof rec === 'object') {
      const canonical = map.get(rec as object)
      if (canonical !== undefined) return canonical
    }
    return resolvedGetKey(rec, fallbackIndex)
  }

  /**
   * 树表管线：先按树层级过滤（保留命中节点与祖先链），再迭代同级兄弟排序，最后按折叠态展平。
   */
  const processedTreeRoots = computed<RecordType[]>(() => {
    if (!isTreeMode.value) return []
    let roots = toValue(options.dataSource) as RecordType[]
    const colMap = toValue(options.allColumnMap)
    const field = childrenField.value
    const keyMap = treeMeta.value?.recordKeyMap
    const dupMap = treeMeta.value?.duplicateKeyMap

    const fState = toValue(options.filterState)
    if (!toValue(options.remoteFilter) && fState.size > 0) {
      roots = filterTreeRows(roots, fState, colMap, field, keyMap, dupMap)
    }

    const sState = toValue(options.sortState)
    if (!toValue(options.remoteSort) && sState.length > 0) {
      roots = sortTreeRows(roots, sState, colMap, field, keyMap, dupMap)
    }

    return roots
  })

  const flattenedRows = computed<FlattenedTreeRow<RecordType>[]>(() => {
    if (!isTreeMode.value) return []
    return flattenVisibleTreeRows(processedTreeRoots.value, collapsedKeys.value, {
      childrenField: childrenField.value,
      getRowKey: resolvedGetKey,
      recordKeyMap: treeMeta.value?.recordKeyMap,
      duplicateKeyMap: treeMeta.value?.duplicateKeyMap,
      subtreeSizeMap: treeMeta.value?.subtreeSizeMap,
    })
  })

  const rowTreeMetaMap = computed(() => {
    const map = new Map<RowKeyValue, FlattenedTreeRow<RecordType>>()
    const list = flattenedRows.value
    for (let i = 0; i < list.length; i += 1) {
      map.set(list[i].key, list[i])
    }
    return map
  })

  const toggleRowExpand = (rowKey: RowKeyValue) => {
    const next = new Set(collapsedKeys.value)
    if (next.has(rowKey)) {
      next.delete(rowKey)
    } else {
      next.add(rowKey)
    }
    setCollapsedKeys(next)
  }

  const expandAllRows = () => {
    setCollapsedKeys(new Set())
  }

  const collapseAllRows = () => {
    if (!treeMeta.value) return
    setCollapsedKeys(new Set(treeMeta.value.parentKeys))
  }

  const isRowCollapsed = (rowKey: RowKeyValue): boolean => collapsedKeys.value.has(rowKey)

  return {
    isTreeMode,
    indentSize,
    treeMeta,
    flattenedRows,
    rowTreeMetaMap,
    collapsedKeys,
    resolveTreeRecordKey,
    toggleRowExpand,
    expandAllRows,
    collapseAllRows,
    isRowCollapsed,
  }
}
