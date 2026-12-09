import { formatToTsv, parseClipboardToMatrix } from './formatOutput'

export interface TablePasteResult {
  /** TSV 格式的数据（tab 分隔，换行分行） */
  tsv: string | null
  /** 二维数组格式的数据 */
  data: string[][] | null
  /** 原始文本 */
  rawText: string
  /** 原始 HTML */
  rawHtml: string
}

export interface UseTablePasteOptions {
  /** 是否在成功识别粘贴事件后阻止浏览器默认行为，默认 true */
  preventDefault?: boolean
  /** 当事件源位于输入框/可编辑节点内时是否跳过表格粘贴，默认 false */
  ignoreEditableTarget?: boolean
  /** 是否允许单格/单列纯文本也解析为二维矩阵，默认 true */
  allowSingleCell?: boolean
  /** 允许展开与解析的最大单元格数上限，默认 DEFAULT_MAX_PASTE_CELLS (50,000) */
  maxCells?: number
}

export type OnTablePasteCallback = (result: TablePasteResult) => void

/**
 * 判断事件目标是否为原生可编辑控件（input / textarea / select / contentEditable）
 */
export function isEditableEventTarget(target: EventTarget | null): boolean {
  if (!target || typeof HTMLElement === 'undefined' || !(target instanceof HTMLElement)) {
    return false
  }
  const tagName = target.tagName
  if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
    return true
  }
  if (target.isContentEditable) {
    return true
  }
  return Boolean(target.closest('[contenteditable="true"], [contenteditable=""]'))
}

/**
 * 表格粘贴处理 composable
 * 专门用于处理从 Excel / WPS / 网页表格复制的数据，输出标准 TSV 与二维数组
 */
export function useTablePaste(
  onPaste: OnTablePasteCallback,
  options: UseTablePasteOptions = {},
): (e: ClipboardEvent) => void {
  const {
    preventDefault = true,
    ignoreEditableTarget = false,
    allowSingleCell = true,
    maxCells,
  } = options

  return (e: ClipboardEvent) => {
    if (ignoreEditableTarget) {
      const activeEl = typeof document !== 'undefined' ? document.activeElement : null
      if (isEditableEventTarget(e.target) || isEditableEventTarget(activeEl)) {
        return
      }
    }

    const clipboardData = e.clipboardData
    if (!clipboardData) return

    const rawText = clipboardData.getData('text/plain')
    const rawHtml = clipboardData.getData('text/html')

    const data = parseClipboardToMatrix(clipboardData, { allowSingleCell, maxCells })
    const tsv = data && data.length > 0 ? formatToTsv(data) : null

    if (preventDefault && (data !== null || tsv !== null)) {
      e.preventDefault()
    }

    onPaste({
      tsv,
      data,
      rawText,
      rawHtml,
    })
  }
}

/**
 * 简化版：直接回调 TSV 字符串
 */
export function useTablePasteTsv(
  onPaste: (tsv: string | null) => void,
  options?: UseTablePasteOptions,
): (e: ClipboardEvent) => void {
  return useTablePaste((result) => {
    onPaste(result.tsv)
  }, options)
}

/**
 * 简化版：直接回调二维数组
 */
export function useTablePasteData(
  onPaste: (data: string[][] | null) => void,
  options?: UseTablePasteOptions,
): (e: ClipboardEvent) => void {
  return useTablePaste((result) => {
    onPaste(result.data)
  }, options)
}
