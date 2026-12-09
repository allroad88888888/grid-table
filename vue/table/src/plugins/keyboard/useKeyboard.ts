import type { Store } from '@einfach/core'
import { useAtomValue, useSetAtom } from '@einfach/vue'
import { isRef, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import { focusPositionAtom, selectionAnchorAtom } from '../../state/store'
import type { CellCoord } from '../areaSelected/types'
import {
  clampCoordToBounds,
  clampFocusToBounds,
  computeNextFocusPosition,
} from './keyboardNavUtils'
import type { FocusPosition, KeyboardHandler, NavigationDirection } from './types'

export interface UseKeyboardOptions {
  enabled: MaybeRefOrGetter<boolean>
  /** 允许在关闭键盘导航时仅通过鼠标点击记录当前焦点格（如仅开启粘贴/编辑场景） */
  allowPointerFocus?: MaybeRefOrGetter<boolean>
  rowCount: MaybeRefOrGetter<number>
  columnCount: MaybeRefOrGetter<number>
  theadRowCount: MaybeRefOrGetter<number>
  /** 键盘拦截处理器：允许直接传入回调函数，或传入 Vue Ref（不再对纯函数误调用无参 getter） */
  keyboardHandler?: KeyboardHandler | Ref<KeyboardHandler | undefined>
  isEditing?: MaybeRefOrGetter<boolean>
  onFocusChange?: (pos: FocusPosition | null) => void
  onShiftRangeSelect?: (anchor: CellCoord, focus: CellCoord) => void
  onCollapseSelection?: (coord: CellCoord) => void
  onSelectAll?: () => boolean | void
  onCopyShortcut?: () => void
  onStartEdit?: (pos: FocusPosition) => boolean | void
  onUndoShortcut?: () => boolean | void
  onRedoShortcut?: () => boolean | void
  onEscape?: () => void
  scrollToCell?: (rowIndex: number, columnIndex: number) => void
}

export function useKeyboard(store: Store, options: UseKeyboardOptions) {
  const focusPosition = useAtomValue(focusPositionAtom, { store })
  const setFocusPosition = useSetAtom(focusPositionAtom, { store })
  const setSelectionAnchor = useSetAtom(selectionAnchorAtom, { store })

  const updateFocus = (pos: FocusPosition | null) => {
    setFocusPosition(pos)
    options.onFocusChange?.(pos)
  }

  // 当筛选、折叠或隐藏列导致可视行列缩减时，同步钳制或清理越界的焦点坐标与选区锚点
  watch(
    [() => toValue(options.rowCount), () => toValue(options.columnCount), () => toValue(options.theadRowCount)],
    ([rows, cols, headRows]) => {
      const curr = focusPosition.value
      if (curr) {
        const clamped = clampFocusToBounds(curr, rows, cols, headRows)
        if (
          clamped !== curr &&
          (!clamped || clamped.rowIndex !== curr.rowIndex || clamped.columnIndex !== curr.columnIndex)
        ) {
          updateFocus(clamped)
          setSelectionAnchor(
            clamped && clamped.region === 'tbody'
              ? { rowIndex: clamped.rowIndex, columnIndex: clamped.columnIndex }
              : null,
          )
        }
      }
      const currAnchor = store.getter(selectionAnchorAtom)
      const clampedAnchor = clampCoordToBounds(currAnchor, rows, cols)
      if (clampedAnchor !== currAnchor) {
        setSelectionAnchor(clampedAnchor)
      }
    },
  )

  const setFocusFromPointer = (
    rowIndex: number,
    columnIndex: number,
    region: 'thead' | 'tbody' = 'tbody',
  ) => {
    if (!toValue(options.enabled) && !toValue(options.allowPointerFocus)) return
    setSelectionAnchor(region === 'tbody' ? { rowIndex, columnIndex } : null)
    updateFocus({ rowIndex, columnIndex, region })
  }

  const navigate = (direction: NavigationDirection, extendSelection = false) => {
    const rows = toValue(options.rowCount)
    const cols = toValue(options.columnCount)
    const headRows = toValue(options.theadRowCount)
    if (cols <= 0 || (rows <= 0 && headRows <= 0)) return

    const current = focusPosition.value
    if (!current) {
      const initial: FocusPosition =
        rows > 0
          ? { rowIndex: 0, columnIndex: 0, region: 'tbody' }
          : { rowIndex: 0, columnIndex: 0, region: 'thead' }
      setSelectionAnchor(initial.region === 'tbody' ? { rowIndex: 0, columnIndex: 0 } : null)
      updateFocus(initial)
      if (initial.region === 'tbody') {
        options.scrollToCell?.(0, 0)
        options.onCollapseSelection?.({ rowIndex: 0, columnIndex: 0 })
      }
      return
    }

    const nextPos = computeNextFocusPosition({
      current,
      direction,
      extendSelection,
      rows,
      cols,
      headRows,
    })

    let anchor = clampCoordToBounds(store.getter(selectionAnchorAtom), rows, cols)
    if (anchor !== store.getter(selectionAnchorAtom)) {
      setSelectionAnchor(anchor)
    }
    if (extendSelection && !anchor && nextPos.region === 'tbody') {
      const clampedStart = clampFocusToBounds(current, rows, cols, headRows)
      anchor =
        clampedStart && clampedStart.region === 'tbody'
          ? { rowIndex: clampedStart.rowIndex, columnIndex: clampedStart.columnIndex }
          : { rowIndex: nextPos.rowIndex, columnIndex: nextPos.columnIndex }
      setSelectionAnchor(anchor)
    }

    updateFocus(nextPos)

    if (nextPos.region === 'tbody') {
      options.scrollToCell?.(nextPos.rowIndex, nextPos.columnIndex)
      if (extendSelection && anchor) {
        options.onShiftRangeSelect?.(anchor, {
          rowIndex: nextPos.rowIndex,
          columnIndex: nextPos.columnIndex,
        })
      } else {
        setSelectionAnchor({ rowIndex: nextPos.rowIndex, columnIndex: nextPos.columnIndex })
        options.onCollapseSelection?.({ rowIndex: nextPos.rowIndex, columnIndex: nextPos.columnIndex })
      }
    }
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (!toValue(options.enabled) || toValue(options.isEditing)) return

    // 不拦截弹窗输入框、下拉框以及表头/树形按钮等原生交互控件内的按键
    const target = event.target as HTMLElement | null
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable ||
        Boolean(target.closest?.('button, a[href], summary, [role="button"]')))
    ) {
      return
    }

    const rawHandler = options.keyboardHandler
    const customHandler = isRef(rawHandler) ? rawHandler.value : rawHandler
    if (customHandler) {
      const action = customHandler(event, focusPosition.value)
      if (action) {
        event.preventDefault()
        if (action.type === 'navigate') navigate(action.direction, event.shiftKey)
        return
      }
    }

    const { key, shiftKey, ctrlKey, metaKey } = event
    const mod = ctrlKey || metaKey

    if (mod && (key === 'a' || key === 'A')) {
      if (options.onSelectAll?.() !== false) event.preventDefault()
      return
    }
    if (mod && (key === 'c' || key === 'C')) {
      options.onCopyShortcut?.()
      return
    }
    if (mod && (key === 'z' || key === 'Z')) {
      const handled = shiftKey ? options.onRedoShortcut?.() : options.onUndoShortcut?.()
      if (handled) event.preventDefault()
      return
    }
    if (mod && (key === 'y' || key === 'Y')) {
      if (options.onRedoShortcut?.()) event.preventDefault()
      return
    }
    if ((key === 'F2' || (key === 'Enter' && !mod)) && !event.isComposing && event.keyCode !== 229) {
      const curr = focusPosition.value
      if (curr && curr.region === 'tbody' && options.onStartEdit?.(curr)) {
        event.preventDefault()
        return
      }
    }

    const navMap: Partial<Record<string, NavigationDirection>> = {
      ArrowUp: 'up',
      ArrowDown: 'down',
      ArrowLeft: 'left',
      ArrowRight: 'right',
      Home: mod ? 'ctrlHome' : 'home',
      End: mod ? 'ctrlEnd' : 'end',
      PageUp: 'pageUp',
      PageDown: 'pageDown',
    }
    const navDir = navMap[key]
    if (navDir) {
      event.preventDefault()
      navigate(navDir, shiftKey)
      return
    }
    if (key === 'Escape') {
      setSelectionAnchor(null)
      updateFocus(null)
      options.onEscape?.()
    }
  }

  return {
    focusPosition,
    setFocusFromPointer,
    navigate,
    handleKeyDown,
    clearFocus: () => {
      setSelectionAnchor(null)
      updateFocus(null)
    },
  }
}
