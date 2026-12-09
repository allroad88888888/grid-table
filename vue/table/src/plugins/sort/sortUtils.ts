import type { ResolvedViewLeafColumn } from '../../types'
import { readCellValue } from '../../utils/columns'
import type { SortDirection, SortField, SortState } from './types'

const DEFAULT_SORT_CYCLE: (SortDirection | null)[] = ['asc', 'desc', null]

export function getNextSortDirection(
  current: SortDirection | undefined,
  cycle: (SortDirection | null)[] = DEFAULT_SORT_CYCLE,
): SortDirection | null {
  if (cycle.length === 0) return null
  if (!current) return cycle[0] ?? null
  const idx = cycle.indexOf(current)
  if (idx === -1) return cycle[0] ?? null
  return cycle[(idx + 1) % cycle.length] ?? null
}

/**
 * 切换某列排序状态，支持单列排序与多列优先级排序（multi = true）
 */
export function toggleSortState(
  prevState: SortState,
  columnId: string,
  options: {
    multi?: boolean
    cycle?: (SortDirection | null)[]
  } = {},
): SortState {
  const { multi = false, cycle = DEFAULT_SORT_CYCLE } = options
  const existingIdx = prevState.findIndex((f) => f.columnId === columnId)
  const currentDir = existingIdx >= 0 ? prevState[existingIdx].direction : undefined
  const nextDir = getNextSortDirection(currentDir, cycle)

  if (!multi) {
    return nextDir ? [{ columnId, direction: nextDir }] : []
  }

  const next = prevState.slice()
  if (existingIdx >= 0) {
    if (nextDir) {
      next[existingIdx] = { columnId, direction: nextDir }
    } else {
      next.splice(existingIdx, 1)
    }
  } else if (nextDir) {
    next.push({ columnId, direction: nextDir })
  }
  return next
}

function comparePrimitive(va: unknown, vb: unknown): number {
  if (va === vb) return 0
  if (va == null) return 1
  if (vb == null) return -1
  if (typeof va === 'number' && typeof vb === 'number') {
    return va - vb
  }
  const na = Number(va)
  const nb = Number(vb)
  if (
    typeof va !== 'boolean' &&
    typeof vb !== 'boolean' &&
    va !== '' &&
    vb !== '' &&
    !Number.isNaN(na) &&
    !Number.isNaN(nb)
  ) {
    return na - nb
  }
  return String(va).localeCompare(String(vb), 'zh-Hans-CN', { numeric: true })
}

/**
 * 多列 O(N) 预提取键排序（Schwartzian Transform），支持十万行极速稳定排序
 */
export function sortRecordsMulti<RecordType>(
  records: readonly RecordType[],
  sortState: SortState,
  columnMap: ReadonlyMap<string, ResolvedViewLeafColumn<RecordType>>,
): RecordType[] {
  if (records.length <= 1 || sortState.length === 0) {
    return records as RecordType[]
  }

  const activeSpecs: Array<{
    field: SortField
    col: ResolvedViewLeafColumn<RecordType>
    factor: 1 | -1
    customCompare?: (a: RecordType, b: RecordType) => number
  }> = []

  for (let i = 0; i < sortState.length; i += 1) {
    const field = sortState[i]
    const col = columnMap.get(field.columnId)
    if (!col || !col.sorter) continue
    activeSpecs.push({
      field,
      col,
      factor: field.direction === 'asc' ? 1 : -1,
      customCompare: typeof col.sorter === 'function' ? col.sorter : undefined,
    })
  }

  if (activeSpecs.length === 0) {
    return records as RecordType[]
  }

  const len = records.length
  const specCount = activeSpecs.length

  // 单列快速路径（避免额外嵌套数组分配）
  if (specCount === 1) {
    const spec = activeSpecs[0]
    if (spec.customCompare) {
      const cmp = spec.customCompare
      const factor = spec.factor
      const indexed = new Array<{ rec: RecordType; idx: number }>(len)
      for (let i = 0; i < len; i += 1) {
        indexed[i] = { rec: records[i], idx: i }
      }
      indexed.sort((a, b) => {
        const diff = cmp(a.rec, b.rec)
        return diff !== 0 ? diff * factor : a.idx - b.idx
      })
      return indexed.map((item) => item.rec)
    }

    const dataIndex = spec.col.dataIndex ?? spec.col.key
    const factor = spec.factor
    const decorated = new Array<{ rec: RecordType; key: unknown; idx: number }>(len)
    for (let i = 0; i < len; i += 1) {
      const rec = records[i]
      decorated[i] = { rec, key: readCellValue(rec, dataIndex), idx: i }
    }
    decorated.sort((a, b) => {
      const diff = comparePrimitive(a.key, b.key)
      return diff !== 0 ? diff * factor : a.idx - b.idx
    })
    return decorated.map((item) => item.rec)
  }

  // 多列排序路径：预提取非自定义列键
  const decorated = new Array<{ rec: RecordType; keys: unknown[]; idx: number }>(len)
  for (let i = 0; i < len; i += 1) {
    const rec = records[i]
    const keys = new Array<unknown>(specCount)
    for (let s = 0; s < specCount; s += 1) {
      const spec = activeSpecs[s]
      keys[s] = spec.customCompare ? undefined : readCellValue(rec, spec.col.dataIndex ?? spec.col.key)
    }
    decorated[i] = { rec, keys, idx: i }
  }

  decorated.sort((a, b) => {
    for (let s = 0; s < specCount; s += 1) {
      const spec = activeSpecs[s]
      const diff = spec.customCompare
        ? spec.customCompare(a.rec, b.rec)
        : comparePrimitive(a.keys[s], b.keys[s])
      if (diff !== 0) {
        return diff * spec.factor
      }
    }
    return a.idx - b.idx
  })

  return decorated.map((item) => item.rec)
}
