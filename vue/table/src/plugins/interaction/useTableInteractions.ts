import type { Store } from '@einfach/core'
import { useAtomValue } from '@einfach/vue'
import { computed, onBeforeUnmount, toValue, type ComputedRef, type MaybeRefOrGetter, type Ref } from 'vue'
import { editingCellAtom } from '../../state/store'
import type { ResolvedViewLeafColumn, ViewHeaderGridCell } from '../../types'
import type { AreaRange } from '../areaSelected/types'
import { useAreaSelected } from '../areaSelected/useAreaSelected'
import type { CopyResult, CopyTbodyCellInfoFn } from '../copy/types'
import { useCopy } from '../copy/useCopy'
import { useDomRowHover } from '../hover/useDomRowHover'
import type { FocusPosition, KeyboardHandler } from '../keyboard/types'
import { useKeyboard } from '../keyboard/useKeyboard'

export interface UseTableInteractionsOptions<RecordType> {
  enableSelectArea: MaybeRefOrGetter<boolean>
  enableCopy: MaybeRefOrGetter<boolean>
  enableKeyboard: MaybeRefOrGetter<boolean>
  allowPointerFocus?: MaybeRefOrGetter<boolean>
  hoverHighlight: MaybeRefOrGetter<boolean>
  displayRows: ComputedRef<RecordType[]>
  leafColumns: ComputedRef<ResolvedViewLeafColumn<RecordType>[]>
  theadRowCount: ComputedRef<number>
  copyTbodyCellInfo?: CopyTbodyCellInfoFn<RecordType> | Ref<CopyTbodyCellInfoFn<RecordType> | undefined>
  keyboardHandler?: KeyboardHandler | Ref<KeyboardHandler | undefined>
  getGridEl: () => HTMLElement | null | undefined
  getHeaderHeight?: () => number
  scrollToCell: (rowIndex: number, columnIndex: number) => void
  onAreaChange: (area: AreaRange | null) => void
  onCopy: (result: CopyResult) => void
  onFocusChange: (pos: FocusPosition | null) => void
  onToggleSort: (columnKey: string, shiftKey: boolean) => void
  onCloseOverlays: () => void
  onStartEdit?: (pos: FocusPosition) => boolean | void
  onUndoShortcut?: () => boolean | void
  onRedoShortcut?: () => boolean | void
}

function isEditableElement(el: EventTarget | null): boolean {
  const node = el as HTMLElement | null
  if (!node || typeof node !== 'object') return false
  const tag = node.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(node.isContentEditable)
}

/**
 * 统一编排区域选区、剪贴板复制、键盘焦点导航、表头点击与 DOM 行悬停高亮
 */
export function useTableInteractions<RecordType>(
  store: Store,
  options: UseTableInteractionsOptions<RecordType>,
) {
  const editingCell = useAtomValue(editingCellAtom, { store })
  const isAreaEnabled = computed(() =>
    Boolean(toValue(options.enableSelectArea) || toValue(options.enableCopy)),
  )

  const {
    selectedArea,
    startCellSelection,
    extendCellSelection,
    selectWholeColumn,
    setAreaFromKeyboard,
    selectAllCells,
    clearSelectionArea,
  } = useAreaSelected(store, {
    enabled: isAreaEnabled,
    rowCount: () => options.displayRows.value.length,
    columnCount: () => options.leafColumns.value.length,
    isColumnSelectable: (colIdx) => options.leafColumns.value[colIdx]?.enableSelectArea !== false,
    getScrollContainer: () => options.getGridEl(),
    getHeaderHeight: options.getHeaderHeight,
    onAreaChange: options.onAreaChange,
  })

  const { copiedArea, copySelectedArea, clearCopiedArea } = useCopy(store, {
    enabled: options.enableCopy,
    rows: options.displayRows,
    columns: options.leafColumns,
    copyTbodyCellInfo: options.copyTbodyCellInfo,
    onCopy: options.onCopy,
  })

  let copyFallbackTimer: ReturnType<typeof setTimeout> | null = null
  const cancelCopyFallback = () => {
    if (copyFallbackTimer !== null) {
      clearTimeout(copyFallbackTimer)
      copyFallbackTimer = null
    }
  }

  const handleNativeCopy = (event: ClipboardEvent) => {
    if (event.defaultPrevented || !toValue(options.enableCopy)) return
    if (
      isEditableElement(event.target) ||
      (typeof document !== 'undefined' && isEditableElement(document.activeElement))
    ) {
      return
    }
    cancelCopyFallback()
    void copySelectedArea(event)
  }

  const { focusPosition, setFocusFromPointer, handleKeyDown: handleKeyboardDown } = useKeyboard(
    store,
    {
      enabled: options.enableKeyboard,
      allowPointerFocus: options.allowPointerFocus,
      rowCount: () => options.displayRows.value.length,
      columnCount: () => options.leafColumns.value.length,
      theadRowCount: options.theadRowCount,
      keyboardHandler: options.keyboardHandler,
      isEditing: () => editingCell.value !== null,
      onFocusChange: options.onFocusChange,
      onShiftRangeSelect: (anchor, focus) => setAreaFromKeyboard(anchor, focus),
      onCollapseSelection: (coord) => {
        if (!isAreaEnabled.value) return
        if (options.leafColumns.value[coord.columnIndex]?.enableSelectArea === false) {
          clearSelectionArea()
          return
        }
        setAreaFromKeyboard(coord, coord)
      },
      onSelectAll: () => {
        if (!isAreaEnabled.value) return false
        selectAllCells()
        return true
      },
      onCopyShortcut: () => {
        if (!toValue(options.enableCopy)) return
        cancelCopyFallback()
        copyFallbackTimer = setTimeout(() => {
          copyFallbackTimer = null
          void copySelectedArea()
        }, 0)
      },
      onStartEdit: options.onStartEdit,
      onUndoShortcut: options.onUndoShortcut,
      onRedoShortcut: options.onRedoShortcut,
      onEscape: () => {
        clearSelectionArea()
        clearCopiedArea()
        options.onCloseOverlays()
      },
      scrollToCell: options.scrollToCell,
    },
  )

  const { applyDomHoverRow, onPointerMoveRow } = useDomRowHover({
    enabled: options.hoverHighlight,
    getGridEl: options.getGridEl,
  })

  onBeforeUnmount(cancelCopyFallback)

  const handleHeaderClick = (event: MouseEvent, cell: ViewHeaderGridCell<RecordType>) => {
    if (!cell.isLeaf || !cell.leafColumn || cell.leafColumn.internalType) return
    if (toValue(options.enableSelectArea)) {
      const curr = selectedArea.value
      if (
        !event.shiftKey &&
        curr?.includeHeader &&
        curr.columnStartIndex === cell.colStart &&
        curr.columnEndIndex === cell.colStart
      ) {
        clearSelectionArea()
      } else {
        selectWholeColumn(cell.colStart, event.shiftKey)
      }
      setFocusFromPointer(cell.rowIndex, cell.colStart, 'thead')
      return
    }
    if (cell.leafColumn.sorter) {
      options.onToggleSort(cell.key, event.shiftKey)
    }
  }

  const handleCellMouseDown = (rowIndex: number, colIndex: number, event: MouseEvent) => {
    setFocusFromPointer(rowIndex, colIndex, 'tbody')
    startCellSelection(rowIndex, colIndex, event)
  }

  return {
    isAreaEnabled,
    selectedArea,
    copiedArea,
    focusPosition,
    setFocusFromPointer,
    setAreaFromKeyboard,
    extendCellSelection,
    clearSelectionArea,
    copySelectedArea,
    handleNativeCopy,
    handleKeyboardDown,
    applyDomHoverRow,
    onPointerMoveRow,
    handleHeaderClick,
    handleCellMouseDown,
  }
}
