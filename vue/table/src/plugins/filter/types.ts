export type TextFilterOperator = 'contains' | 'equals' | 'startsWith' | 'endsWith'
export type NumberFilterOperator = 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'between'
export type SelectFilterOperator = 'include'

export interface TextFilterValue {
  type: 'text'
  operator: TextFilterOperator
  value: string
}

export interface NumberFilterValue {
  type: 'number'
  operator: NumberFilterOperator
  value: number | [number, number]
}

export interface SelectFilterValue {
  type: 'select'
  operator: SelectFilterOperator
  value: unknown[]
}

export type FilterValue = TextFilterValue | NumberFilterValue | SelectFilterValue

export type FilterState = Map<string, FilterValue>

export type FilterFn<RecordType = Record<string, any>> = (
  rowData: RecordType,
  filterValue: FilterValue,
) => boolean

export interface FilterOption {
  label: string
  value: unknown
}
