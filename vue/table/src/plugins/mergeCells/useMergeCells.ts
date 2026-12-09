import { computed, toValue, type MaybeRefOrGetter } from 'vue'
import {
  buildMergeIndex,
  computeVisibleMergeOverlays,
  isCellInMerge,
  resolveMergeAnchor as resolveAnchorFromIndex,
} from './mergeUtils'
import type { MergeCellsItem, MergeOverlayDescriptor } from './types'

export interface UseMergeCellsOptions {
  mergeCells: MaybeRefOrGetter<readonly MergeCellsItem[] | undefined>
  rowCount: MaybeRefOrGetter<number>
  columnCount: MaybeRefOrGetter<number>
  stickyMergeCell: MaybeRefOrGetter<boolean>
  leftFixedOffsets: MaybeRefOrGetter<ReadonlyMap<number, number>>
  rightFixedOffsets: MaybeRefOrGetter<ReadonlyMap<number, number>>
}

export function useMergeCells(options: UseMergeCellsOptions) {
  const mergeIndex = computed(() =>
    buildMergeIndex(
      toValue(options.mergeCells),
      toValue(options.rowCount),
      toValue(options.columnCount),
    ),
  )

  const shouldSkipOrdinaryCell = (rowIndex: number, columnIndex: number): boolean => {
    if (mergeIndex.value.sortedByRowStart.length === 0) return false
    return isCellInMerge(mergeIndex.value, rowIndex, columnIndex)
  }

  const resolveMergeAnchor = (rowIndex: number, columnIndex: number) => {
    return resolveAnchorFromIndex(mergeIndex.value, rowIndex, columnIndex)
  }

  const getVisibleMergeOverlays = (params: {
    visibleRows: readonly number[]
    visibleCols: readonly number[]
    rowOffsets: readonly number[]
    colOffsets: readonly number[]
    theadHeight: number
    tbodyViewportHeight: number
  }): MergeOverlayDescriptor[] => {
    if (mergeIndex.value.normalized.length === 0) return []
    return computeVisibleMergeOverlays({
      normalizedMerges: mergeIndex.value.normalized,
      sortedByRowStart: mergeIndex.value.sortedByRowStart,
      prefixMaxRowEnd: mergeIndex.value.prefixMaxRowEnd,
      visibleRows: params.visibleRows,
      visibleCols: params.visibleCols,
      rowOffsets: params.rowOffsets,
      colOffsets: params.colOffsets,
      theadHeight: params.theadHeight,
      tbodyViewportHeight: params.tbodyViewportHeight,
      stickyMergeCell: toValue(options.stickyMergeCell),
      leftFixedOffsets: toValue(options.leftFixedOffsets),
      rightFixedOffsets: toValue(options.rightFixedOffsets),
    })
  }

  return {
    mergeIndex,
    shouldSkipOrdinaryCell,
    resolveMergeAnchor,
    getVisibleMergeOverlays,
  }
}
