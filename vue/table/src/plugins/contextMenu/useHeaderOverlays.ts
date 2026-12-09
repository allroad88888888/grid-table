import { shallowRef, toValue, type MaybeRefOrGetter } from 'vue'
import type { ResolvedViewLeafColumn, ViewHeaderGridCell } from '../../types'
import { readCellValue } from '../../utils/columns'
import type { ActiveFilterPopover } from '../filter/FilterPopover.vue'
import type { FilterOption } from '../filter/types'
import type { HeaderContextMenuState } from './types'

export interface UseHeaderOverlaysOptions<RecordType> {
  enableContextMenu: MaybeRefOrGetter<boolean>
  getWrapperEl: () => HTMLElement | null
  getAllSourceRows: () => readonly RecordType[]
}

export function useHeaderOverlays<RecordType>(options: UseHeaderOverlaysOptions<RecordType>) {
  const contextMenuState = shallowRef<HeaderContextMenuState | null>(null)
  const activeFilterPopover = shallowRef<ActiveFilterPopover | null>(null)

  const closeAllHeaderOverlays = () => {
    contextMenuState.value = null
    activeFilterPopover.value = null
  }

  const openHeaderContextMenu = (event: MouseEvent, cell: ViewHeaderGridCell<RecordType>) => {
    if (!toValue(options.enableContextMenu) || !cell.isLeaf || cell.leafColumn?.internalType) return
    event.preventDefault()
    const wrapRect = options.getWrapperEl()?.getBoundingClientRect()
    if (!wrapRect) return
    activeFilterPopover.value = null
    contextMenuState.value = {
      columnKey: cell.key,
      columnTitle: cell.column.title,
      fixed: cell.fixed,
      x: Math.max(4, Math.min(event.clientX - wrapRect.left, wrapRect.width - 188)),
      y: Math.max(4, Math.min(event.clientY - wrapRect.top, wrapRect.height - 228)),
    }
  }

  const deriveSelectOptions = (col: ResolvedViewLeafColumn<RecordType>): FilterOption[] => {
    if (col.filterOptions && col.filterOptions.length > 0) return col.filterOptions
    const seen = new Set<unknown>()
    const opts: FilterOption[] = []
    const dataIndex = col.dataIndex ?? col.key
    const sourceRows = options.getAllSourceRows()
    const sampleLimit = Math.min(sourceRows.length, 5000)
    for (let i = 0; i < sampleLimit; i += 1) {
      const val = readCellValue(sourceRows[i], dataIndex)
      if (val !== undefined && val !== null && !seen.has(val)) {
        seen.add(val)
        opts.push({ label: String(val), value: val })
        if (opts.length >= 100) break
      }
    }
    return opts
  }

  const openFilterPopover = (event: MouseEvent, cell: ViewHeaderGridCell<RecordType>) => {
    event.stopPropagation()
    const leaf = cell.leafColumn
    if (!leaf) return
    if (activeFilterPopover.value?.columnKey === cell.key) {
      activeFilterPopover.value = null
      return
    }
    const wrapRect = options.getWrapperEl()?.getBoundingClientRect()
    const btnRect = (event.currentTarget as HTMLElement).getBoundingClientRect()
    if (!wrapRect) return
    const filterType = leaf.filterType ?? 'text'
    contextMenuState.value = null
    const desiredHeight = filterType === 'select' ? 240 : 165
    const preferredY = btnRect.bottom - wrapRect.top + 4
    let y = Math.max(4, preferredY)
    let maxHeight: number | undefined
    if (wrapRect.height > 0) {
      const availHeight = Math.max(88, Math.floor(wrapRect.height - 8))
      const effectiveHeight = Math.min(desiredHeight, availHeight)
      if (y + effectiveHeight > wrapRect.height - 4) {
        y = Math.max(4, Math.floor(wrapRect.height - effectiveHeight - 4))
      }
      maxHeight = Math.max(88, Math.floor(wrapRect.height - y - 4))
    }
    activeFilterPopover.value = {
      columnKey: leaf.key,
      columnTitle: leaf.title,
      filterType,
      options: filterType === 'select' ? deriveSelectOptions(leaf) : undefined,
      x: Math.max(4, Math.min(btnRect.left - wrapRect.left - 80, wrapRect.width - 232)),
      y,
      maxHeight,
    }
  }

  return {
    contextMenuState,
    activeFilterPopover,
    openHeaderContextMenu,
    openFilterPopover,
    closeAllHeaderOverlays,
  }
}
