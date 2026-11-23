import type { GridColumn, SortDirection } from '../types'
import { readCellValue } from './columns'

/**
 * 十万行级高性能排序（Schwartzian 预提取比较键）：
 * 先 O(N) 一次遍历读取嵌套字段，避免在 O(N log N) 比较回调内重复解析路径。
 */
export function sortRecords<T>(
  records: readonly T[],
  column: GridColumn<T> | undefined,
  direction: SortDirection,
): T[] {
  if (!column || !direction || !column.sorter || records.length <= 1) {
    return records as T[]
  }

  const factor = direction === 'asc' ? 1 : -1

  if (typeof column.sorter === 'function') {
    const cmp = column.sorter
    return [...records].sort((a, b) => cmp(a, b) * factor)
  }

  const len = records.length
  const decorated = new Array<{ item: T; key: any; idx: number }>(len)
  for (let i = 0; i < len; i += 1) {
    decorated[i] = {
      item: records[i],
      key: readCellValue(records[i], column.dataIndex),
      idx: i,
    }
  }

  decorated.sort((a, b) => {
    const va = a.key
    const vb = b.key
    if (va === vb) return a.idx - b.idx
    if (va == null) return 1
    if (vb == null) return -1

    if (typeof va === 'number' && typeof vb === 'number') {
      return (va - vb) * factor
    }

    const na = Number(va)
    const nb = Number(vb)
    if (!Number.isNaN(na) && !Number.isNaN(nb) && va !== '' && vb !== '') {
      return (na - nb) * factor
    }

    return String(va).localeCompare(String(vb), 'zh-CN') * factor
  })

  const sorted = new Array<T>(len)
  for (let i = 0; i < len; i += 1) {
    sorted[i] = decorated[i].item
  }
  return sorted
}
