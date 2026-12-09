export interface TableLocale {
  stickyLeft: string
  stickyRight: string
  unstick: string
  hideColumn: string
  showHiddenColumns: string
  autoFitColumns: string
  resetColumnWidths: string
  filterPlaceholder: string
  filterConfirm: string
  filterReset: string
  filterAll: string
}

export const DEFAULT_TABLE_LOCALE: TableLocale = {
  stickyLeft: '固定到左边',
  stickyRight: '固定到右边',
  unstick: '取消固定',
  hideColumn: '隐藏当前列',
  showHiddenColumns: '显示全部隐藏列',
  autoFitColumns: '自适应全部列宽',
  resetColumnWidths: '重置列宽',
  filterPlaceholder: '输入筛选值...',
  filterConfirm: '应用',
  filterReset: '重置',
  filterAll: '全部',
}
