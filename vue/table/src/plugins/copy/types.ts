import type { ResolvedViewLeafColumn } from '../../types'
import type { AreaRange } from '../areaSelected/types'

export type CopyTbodyCellInfoFn<RecordType = Record<string, any>> = (params: {
  record: RecordType
  column: ResolvedViewLeafColumn<RecordType>
  rowIndex: number
  columnIndex: number
  value: unknown
}) => string

export interface CopyResult {
  text: string
  cellCount: number
  limited: boolean
  area: AreaRange | null
}
