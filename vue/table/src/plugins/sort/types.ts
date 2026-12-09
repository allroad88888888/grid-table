export type SortDirection = 'asc' | 'desc'

export interface SortField {
  columnId: string
  direction: SortDirection
}

export type SortState = SortField[]

export type SortCompareFn<RecordType = Record<string, any>> = (
  a: RecordType,
  b: RecordType,
) => number
