import type { Store } from '@einfach/core'
import { useAtomValue, useSetAtom } from '@einfach/vue'
import { GRID_TABLE_TSV_MIME, TSV_MIME } from '@grid-table-vue/paste'
import { isRef, toValue, type MaybeRefOrGetter, type Ref } from 'vue'
import { copiedAreaAtom, selectedAreaAtom } from '../../state/store'
import type { ResolvedViewLeafColumn } from '../../types'
import { AREA_CELL_IDS_MATERIALIZE_LIMIT } from '../areaSelected/areaUtils'
import { serializeAreaToTsv } from './copyUtils'
import type { CopyResult, CopyTbodyCellInfoFn } from './types'

export interface UseCopyOptions<RecordType> {
  enabled: MaybeRefOrGetter<boolean>
  rows: MaybeRefOrGetter<readonly RecordType[]>
  columns: MaybeRefOrGetter<readonly ResolvedViewLeafColumn<RecordType>[]>
  /** 自定义复制单元格格式化函数：支持直接传回调或传入 Vue Ref（避免被 toValue 当作无参 getter 执行） */
  copyTbodyCellInfo?: CopyTbodyCellInfoFn<RecordType> | Ref<CopyTbodyCellInfoFn<RecordType> | undefined>
  onCopy?: (result: CopyResult) => void
}

export function useCopy<RecordType>(store: Store, options: UseCopyOptions<RecordType>) {
  const copiedArea = useAtomValue(copiedAreaAtom, { store })
  const setCopiedArea = useSetAtom(copiedAreaAtom, { store })

  const clearCopiedArea = () => {
    setCopiedArea(null)
  }

  const copySelectedArea = async (nativeEvent?: ClipboardEvent): Promise<string> => {
    if (!toValue(options.enabled)) return ''

    const area = store.getter(selectedAreaAtom)
    if (!area) return ''

    const rawFormatter = options.copyTbodyCellInfo
    const resolvedFormatter = isRef(rawFormatter) ? rawFormatter.value : rawFormatter
    const result = serializeAreaToTsv({
      area,
      rows: toValue(options.rows),
      columns: toValue(options.columns),
      copyTbodyCellInfo: resolvedFormatter,
    })

    if (result.limited) {
      console.warn(
        `[@grid-table-vue/view] selection exceeds copy limit (${result.cellCount} cells > ${AREA_CELL_IDS_MATERIALIZE_LIMIT}); copy cancelled.`,
      )
      if (nativeEvent?.clipboardData) {
        nativeEvent.clipboardData.setData('text/plain', '')
        nativeEvent.preventDefault()
        nativeEvent.stopPropagation()
      }
      options.onCopy?.(result)
      return ''
    }

    setCopiedArea({ ...area })

    if (nativeEvent?.clipboardData) {
      nativeEvent.clipboardData.setData('text/plain', result.text)
      nativeEvent.clipboardData.setData(GRID_TABLE_TSV_MIME, result.text)
      nativeEvent.clipboardData.setData(TSV_MIME, result.text)
      nativeEvent.preventDefault()
      nativeEvent.stopPropagation()
    } else if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(result.text)
      } catch {
        // 忽略受限环境（如非 HTTPS 或 jsdom）下的剪贴板权限错误，仍返回文本供上层使用
      }
    }

    options.onCopy?.(result)
    return result.text
  }

  return {
    copiedArea,
    copySelectedArea,
    clearCopiedArea,
  }
}
