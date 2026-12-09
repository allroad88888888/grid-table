import type { ResolvedViewLeafColumn } from '../../types'
import { readCellValue } from '../../utils/columns'
import type {
  FilterState,
  FilterValue,
  NumberFilterValue,
  SelectFilterValue,
  TextFilterValue,
} from './types'

export function matchTextFilter(cellValue: unknown, filter: TextFilterValue): boolean {
  const filterText = filter.value.trim().toLowerCase()
  if (!filterText) return true
  const text = String(cellValue ?? '').toLowerCase()

  switch (filter.operator) {
    case 'contains':
      return text.includes(filterText)
    case 'equals':
      return text === filterText
    case 'startsWith':
      return text.startsWith(filterText)
    case 'endsWith':
      return text.endsWith(filterText)
    default:
      return true
  }
}

export function matchNumberFilter(cellValue: unknown, filter: NumberFilterValue): boolean {
  if (cellValue === null || cellValue === undefined || cellValue === '') return false
  const num = Number(cellValue)
  if (Number.isNaN(num)) return false

  const filterValue = filter.value
  switch (filter.operator) {
    case 'eq':
      return num === filterValue
    case 'ne':
      return num !== filterValue
    case 'gt':
      return num > (filterValue as number)
    case 'gte':
      return num >= (filterValue as number)
    case 'lt':
      return num < (filterValue as number)
    case 'lte':
      return num <= (filterValue as number)
    case 'between': {
      if (!Array.isArray(filterValue) || filterValue.length < 2) return false
      const [min, max] = filterValue
      if (min == null || max == null || Number.isNaN(min) || Number.isNaN(max)) return false
      const lo = Math.min(min, max)
      const hi = Math.max(min, max)
      return num >= lo && num <= hi
    }
    default:
      return true
  }
}

export function matchSelectFilter(cellValue: unknown, filter: SelectFilterValue): boolean {
  if (filter.value.length === 0) return true
  return filter.value.includes(cellValue)
}

export function matchFilter(cellValue: unknown, filter: FilterValue): boolean {
  switch (filter.type) {
    case 'text':
      return matchTextFilter(cellValue, filter)
    case 'number':
      return matchNumberFilter(cellValue, filter)
    case 'select':
      return matchSelectFilter(cellValue, filter)
    default:
      return true
  }
}

export function filterRecords<RecordType>(
  records: readonly RecordType[],
  filterState: FilterState,
  columnMap: ReadonlyMap<string, ResolvedViewLeafColumn<RecordType>>,
): RecordType[] {
  if (records.length === 0 || filterState.size === 0) {
    return records as RecordType[]
  }

  const activeFilters: Array<{
    col: ResolvedViewLeafColumn<RecordType>
    value: FilterValue
    dataIndex: string | string[]
  }> = []

  filterState.forEach((value, colKey) => {
    const col = columnMap.get(colKey)
    if (!col) return
    activeFilters.push({
      col,
      value,
      dataIndex: col.dataIndex ?? col.key,
    })
  })

  if (activeFilters.length === 0) {
    return records as RecordType[]
  }

  const result: RecordType[] = []
  for (let i = 0; i < records.length; i += 1) {
    const rec = records[i]
    let matched = true
    for (let f = 0; f < activeFilters.length; f += 1) {
      const { col, value, dataIndex } = activeFilters[f]
      const ok = col.filterFn
        ? col.filterFn(rec, value)
        : matchFilter(readCellValue(rec, dataIndex), value)
      if (!ok) {
        matched = false
        break
      }
    }
    if (matched) {
      result.push(rec)
    }
  }
  return result
}
