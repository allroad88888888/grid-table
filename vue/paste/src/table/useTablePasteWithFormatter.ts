import {
  getCurrentScope,
  onScopeDispose,
  readonly,
  ref,
  shallowRef,
  toValue,
  type MaybeRefOrGetter,
  type Ref,
  type ShallowRef,
} from 'vue'
import { useTablePasteData, type UseTablePasteOptions } from './useTablePaste'

/**
 * 列格式化配置
 */
export interface ColumnFormatter {
  /** 格式化方法，支持同步或异步 */
  formatter?: (value: string, rowIndex: number, colIndex: number) => string | Promise<string>
}

export interface UseTablePasteWithFormatterOptions extends UseTablePasteOptions {
  /** 列格式化配置（支持静态数组、Ref 或 Getter） */
  columns: MaybeRefOrGetter<ColumnFormatter[]>
  /** 全部格式化完成后的回调 */
  onComplete?: (data: string[][]) => void
  /** 发生异常时的回调 */
  onError?: (error: Error) => void
  /** 进度更新步长，默认每 10 个单元格上报一次 */
  progressBatchSize?: number
}

export interface UseTablePasteWithFormatterResult {
  /** 绑定到容器 @paste 的事件处理器 */
  handlePaste: (e: ClipboardEvent) => void
  /** 直接对二维矩阵执行列格式化（适用于非剪贴板入口或测试） */
  processMatrix: (rawData: string[][] | null) => Promise<string[][] | null>
  /** 取消当前正在进行的异步格式化任务 */
  cancel: () => void
  /** 是否正在处理中 */
  isLoading: Readonly<Ref<boolean>>
  /** 当前进度百分比 0-100 */
  progress: Readonly<Ref<number>>
  /** 已处理的单元格数量 */
  processed: Readonly<Ref<number>>
  /** 总单元格数量 */
  total: Readonly<Ref<number>>
  /** 预计剩余时间（毫秒） */
  estimatedTimeLeft: Readonly<Ref<number>>
  /** 错误信息 */
  error: Readonly<ShallowRef<Error | null>>
  /** 格式化后的二维数组 */
  data: Readonly<ShallowRef<string[][] | null>>
}

/**
 * 带列异步格式化与进度反馈的 Vue 3 表格粘贴 composable
 * 内置单调递增任务号，避免并发粘贴竞态并在组件销毁时自动取消
 */
export function useTablePasteWithFormatter(
  options: UseTablePasteWithFormatterOptions,
): UseTablePasteWithFormatterResult {
  const {
    columns,
    onComplete,
    onError,
    progressBatchSize = 10,
    preventDefault,
    ignoreEditableTarget,
    allowSingleCell,
    maxCells,
  } = options

  const isLoading = ref(false)
  const progress = ref(0)
  const processed = ref(0)
  const total = ref(0)
  const estimatedTimeLeft = ref(0)
  const error = shallowRef<Error | null>(null)
  const data = shallowRef<string[][] | null>(null)

  let activeRunId = 0

  const cancel = () => {
    activeRunId += 1
    if (isLoading.value) {
      isLoading.value = false
      estimatedTimeLeft.value = 0
    }
  }

  if (getCurrentScope()) {
    onScopeDispose(cancel)
  }

  const processMatrix = async (rawData: string[][] | null): Promise<string[][] | null> => {
    // null 表示未识别的剪贴板内容（如图片）或超出 maxCells 上限：不应作为成功空矩阵清空已有结果
    if (rawData === null) {
      return null
    }

    const runId = ++activeRunId

    if (rawData.length === 0) {
      isLoading.value = false
      error.value = null
      progress.value = 100
      processed.value = 0
      total.value = 0
      estimatedTimeLeft.value = 0
      data.value = []
      onComplete?.([])
      return []
    }

    const resolvedColumns = toValue(columns)
    const batchSize = Math.max(1, progressBatchSize)

    try {
      isLoading.value = true
      error.value = null
      data.value = null

      const totalCells = rawData.reduce((sum, row) => sum + row.length, 0)
      total.value = totalCells
      processed.value = 0
      progress.value = 0
      estimatedTimeLeft.value = 0

      let processedCells = 0
      const startTime = Date.now()
      const formattedData: string[][] = []

      for (let rowIndex = 0; rowIndex < rawData.length; rowIndex += 1) {
        const row = rawData[rowIndex]
        const formattedRow: string[] = []

        for (let colIndex = 0; colIndex < row.length; colIndex += 1) {
          if (runId !== activeRunId) {
            return null
          }

          const cellValue = row[colIndex]
          const column = resolvedColumns[colIndex]
          let formattedValue = cellValue

          if (column?.formatter) {
            formattedValue = await Promise.resolve(
              column.formatter(cellValue, rowIndex, colIndex),
            )
            if (runId !== activeRunId) {
              return null
            }
          }

          formattedRow.push(formattedValue)
          processedCells += 1

          if (processedCells % batchSize === 0 || processedCells === totalCells) {
            const currentProgress = totalCells > 0 ? (processedCells / totalCells) * 100 : 100
            const elapsed = Date.now() - startTime
            const averageTimePerCell = elapsed / processedCells
            const remainingCells = totalCells - processedCells

            progress.value = Math.min(100, Math.round(currentProgress))
            processed.value = processedCells
            estimatedTimeLeft.value = Math.round(averageTimePerCell * remainingCells)
          }
        }

        formattedData.push(formattedRow)
      }

      if (runId !== activeRunId) {
        return null
      }

      progress.value = 100
      processed.value = totalCells
      estimatedTimeLeft.value = 0
      data.value = formattedData
      isLoading.value = false

      onComplete?.(formattedData)
      return formattedData
    } catch (err) {
      if (runId !== activeRunId) {
        return null
      }
      const errorObj = err instanceof Error ? err : new Error(String(err))
      error.value = errorObj
      isLoading.value = false
      progress.value = 0
      processed.value = 0
      estimatedTimeLeft.value = 0
      onError?.(errorObj)
      return null
    }
  }

  const handlePaste = useTablePasteData(
    (rawData) => {
      if (rawData === null) return
      void processMatrix(rawData)
    },
    { preventDefault, ignoreEditableTarget, allowSingleCell, maxCells },
  )

  return {
    handlePaste,
    processMatrix,
    cancel,
    isLoading: readonly(isLoading),
    progress: readonly(progress),
    processed: readonly(processed),
    total: readonly(total),
    estimatedTimeLeft: readonly(estimatedTimeLeft),
    error: error as Readonly<ShallowRef<Error | null>>,
    data: data as Readonly<ShallowRef<string[][] | null>>,
  }
}
