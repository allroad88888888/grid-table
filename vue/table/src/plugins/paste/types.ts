import type { ResolvedViewLeafColumn } from '../../types'
import type { AreaRange } from '../areaSelected/types'
import type { CellChangeItem } from '../edit/types'

export const MAX_PASTE_CELLS = 200_000

export interface PasteFormatterContext<RecordType = Record<string, any>> {
  rawValue: string
  rowIndex: number
  columnIndex: number
  record: RecordType
  column: ResolvedViewLeafColumn<RecordType>
}

export interface BeforePasteContext {
  matrix: string[][]
  startRowIndex: number
  startColumnIndex: number
}

export interface ViewPasteConfig<RecordType = Record<string, any>> {
  /**
   * 是否支持单格纯文本粘贴（以及单格填充到多格选区）
   * @default true
   */
  allowSingleCell?: boolean
  /**
   * 粘贴单元格格式化器（支持同步/异步，优先于 column.valueParser）
   */
  pasteFormatter?: (ctx: PasteFormatterContext<RecordType>) => any | Promise<any>
  /**
   * 粘贴应用前钩子：返回 false 拦截本次粘贴，或返回替换后的二维矩阵
   */
  beforePaste?: (
    ctx: BeforePasteContext,
  ) => boolean | string[][] | Promise<boolean | string[][]>
  /**
   * 是否跳过不可编辑列（column.editable === false 或动态返回 false）
   * @default true
   */
  skipNonEditable?: boolean
  /**
   * 单次粘贴允许处理的最大单元格数（防大选区全选单值填充卡死/OOM）
   * @default 200000
   */
  maxCells?: number
  /**
   * 异步 beforePaste / pasteFormatter 异常回调
   */
  onError?: (error: Error) => void
}

export interface TablePasteApplyResult<RecordType = Record<string, any>> {
  tsv: string | null
  matrix: string[][]
  startRowIndex: number
  startColumnIndex: number
  changes: CellChangeItem<RecordType>[]
  appliedCount: number
  skippedCount: number
  area: AreaRange | null
  /** 若超出 maxCells 上限被拦截，则为 true */
  limited?: boolean
  /** 计划写入的单元格总数 */
  cellCount?: number
}
