import { onBeforeUnmount, toValue, type MaybeRefOrGetter } from 'vue'

/**
 * 零 Vue 重渲染行 Hover 高亮：直接切换当前可见行 DOM 的类名。
 */
export function useDomRowHover(options: {
  enabled: MaybeRefOrGetter<boolean>
  getGridEl: () => HTMLElement | null | undefined
  hoverClassName?: string
}) {
  const hoverClass = options.hoverClassName ?? 'gtv-row-hovered'
  let currentHoverRow = -1

  const applyDomHoverRow = (nextRow: number) => {
    if (currentHoverRow === nextRow) return
    const gridEl = options.getGridEl()
    if (gridEl && currentHoverRow >= 0) {
      gridEl
        .querySelectorAll<HTMLElement>(`[data-vgrid-cell][data-row-index="${currentHoverRow}"]`)
        .forEach((el) => el.classList.remove(hoverClass))
    }
    currentHoverRow = nextRow
    if (gridEl && nextRow >= 0) {
      gridEl
        .querySelectorAll<HTMLElement>(`[data-vgrid-cell][data-row-index="${nextRow}"]`)
        .forEach((el) => el.classList.add(hoverClass))
    }
  }

  const onPointerMoveRow = (event: MouseEvent) => {
    if (!toValue(options.enabled)) return
    const cell = (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-vgrid-cell]')
    if (!cell) {
      applyDomHoverRow(-1)
      return
    }
    const r = Number(cell.dataset.rowIndex)
    if (!Number.isNaN(r)) applyDomHoverRow(r)
  }

  onBeforeUnmount(() => {
    currentHoverRow = -1
  })

  return {
    applyDomHoverRow,
    onPointerMoveRow,
  }
}
