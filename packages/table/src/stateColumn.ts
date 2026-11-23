import type { ColumnType } from './types'
import { columnInit } from './core/format'
import { atom, selectAtom } from '@einfach/react'
import { basicAtom, columnIndexListAtom, columnSizeMapAtom } from '@grid-table/basic'
import { dataFamilyAtom } from './stateCore'
import { getColumnId } from './utils/getColumnId'
import { easyEqual } from '@einfach/utils'

export const columnInitAtom = atom(0, (getter, setter, columns: ColumnType[]) => {
  const { columnMap, columnIdList } = columnInit(columns)

  /**
   * 树形处理
   */
  const hasTreeExpand = columns.every((column) => {
    return !column.enabledExpand
  })
  if (hasTreeExpand && columns.length > 0) {
    columns[0].enabledExpand = true
  }
  const { getColumnOptionAtomByColumnId } = getter(dataFamilyAtom)
  const { getColumnStateAtomById } = getter(basicAtom)

  for (const [columnId, columnOption] of columnMap) {
    columnOption.key = columnId
    const align = columnOption.align || 'left'
    setter(getColumnOptionAtomByColumnId(columnId), columnOption)
    setter(getColumnStateAtomById(columnId), {
      className: new Set([
        `grid-table-text-${align}`,
        `gird-table-text-${align}`,
        ...(columnOption.className ? [columnOption.className] : []),
      ]),
      style: {},
    })
  }

  setter(columnIndexListAtom, columnIdList)
})

export const columnAddAtom = atom(
  0,
  (getter, setter, column: ColumnType, position: 'top' | 'bottom' = 'bottom') => {
    const columnId = getColumnId(column)

    const { getColumnOptionAtomByColumnId } = getter(dataFamilyAtom)
    const { getColumnStateAtomById } = getter(basicAtom)
    const align = column.align || 'left'
    setter(getColumnStateAtomById(columnId), {
      className: new Set([
        `grid-table-text-${align}`,
        `gird-table-text-${align}`,
        ...(column.className ? [column.className] : []),
      ]),
      style: {},
    })
    setter(getColumnOptionAtomByColumnId(columnId), column)
    if (column.width) {
      setter(columnSizeMapAtom, (prev) => {
        const next = new Map(prev)
        next.set(columnId, column.width!)
        return next
      })
    }

    setter(columnIndexListAtom, (prev) => {
      if (position === 'top') {
        return [columnId, ...prev]
      }
      return [...prev, columnId]
    })
  },
)

export const columnsOptionAtom = selectAtom(
  atom((getter) => {
    const { getColumnOptionAtomByColumnId } = getter(dataFamilyAtom)
    return getter(columnIndexListAtom).map((colId) => {
      return getter(getColumnOptionAtomByColumnId(colId))
    })
  }),
  (cols) => {
    return cols
  },
  easyEqual,
)
