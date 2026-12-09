import type { AreaRange } from '../plugins/areaSelected/types'
import type { CopyResult } from '../plugins/copy/types'
import type {
  BatchCellChangePayload,
  CellChangeItem,
  CellEditSource,
  EditingCell,
} from '../plugins/edit/types'
import type { FilterState } from '../plugins/filter/types'
import type { FocusPosition } from '../plugins/keyboard/types'
import type { TablePasteApplyResult } from '../plugins/paste/types'
import type { SortState } from '../plugins/sort/types'
import type { RowKeyValue, TableViewProps } from '../types'

export type ResolvedTableViewProps<RecordType> = Required<
  Pick<
    TableViewProps<RecordType>,
    | 'rowKey'
    | 'rowHeight'
    | 'headerRowHeight'
    | 'cellDefaultWidth'
    | 'minColumnWidth'
    | 'maxColumnWidth'
    | 'loading'
    | 'zebra'
    | 'showHorizontalBorder'
    | 'showVerticalBorder'
    | 'hoverHighlight'
    | 'enableColumnResize'
    | 'enableRowNumber'
    | 'enableSelectArea'
    | 'enableCopy'
    | 'enableEdit'
    | 'enablePaste'
    | 'stickyMergeCell'
    | 'enableKeyboard'
    | 'enableAria'
    | 'enableHeadContextMenu'
    | 'overRowCount'
    | 'overColumnCount'
    | 'enableSpeedDelay'
  >
> &
  TableViewProps<RecordType>

export interface TableViewEmitCallbacks<RecordType> {
  updateDataSource: (rows: RecordType[]) => void
  updateSelectedRowKeys: (keys: RowKeyValue[]) => void
  selectionChange: (keys: RowKeyValue[], rows: RecordType[]) => void
  sortChange: (sortState: SortState, prevState: SortState) => void
  filterChange: (filterState: FilterState) => void
  areaChange: (area: AreaRange | null) => void
  copy: (result: CopyResult) => void
  paste: (result: TablePasteApplyResult<RecordType>) => void
  pasteError: (error: Error) => void
  cellChange: (change: CellChangeItem<RecordType>, source: CellEditSource) => void
  batchCellChange: (payload: BatchCellChangePayload<RecordType>) => void
  editStart: (cell: EditingCell) => void
  editCancel: (cell: EditingCell) => void
  focusChange: (pos: FocusPosition | null) => void
  columnResize: (columnKey: string, width: number) => void
  rowClick: (payload: { record: RecordType; rowIndex: number; event: MouseEvent }) => void
}
