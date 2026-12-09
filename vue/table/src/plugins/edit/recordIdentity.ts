import { toRaw } from 'vue'
import type { RowKeyValue } from '../../types'
import type { TreeTableConfig } from '../tree/types'

const recordTokenMap = new WeakMap<object, symbol>()

/**
 * 获取记录对象的稳定血统标识（兼容 Vue reactive Proxy，用于无显式主键时的行身份校验）
 */
export function getRecordToken(record: unknown): symbol | undefined {
  if (!record || typeof record !== 'object') return undefined
  const raw = toRaw(record) as object
  let token = recordTokenMap.get(raw)
  if (!token) {
    token = Symbol('record-lineage')
    recordTokenMap.set(raw, token)
  }
  return token
}

/**
 * 在不可变克隆或树形变换克隆记录时，将原始记录的血统标识传递给新副本
 */
export function propagateRecordToken(orig: unknown, cloned: unknown): void {
  if (!orig || typeof orig !== 'object' || !cloned || typeof cloned !== 'object') return
  const rawOrig = toRaw(orig) as object
  const rawCloned = toRaw(cloned) as object
  if (rawOrig === rawCloned) return
  const token = getRecordToken(rawOrig)
  if (token) {
    recordTokenMap.set(rawCloned, token)
  }
}

/**
 * 判断该记录当前是否拥有不依赖行下标的显式主键
 */
export function hasExplicitRowKey<RecordType>(
  record: RecordType,
  rowKey: string | ((record: RecordType, index: number) => RowKeyValue),
  treeConfig?: TreeTableConfig<RecordType>,
): boolean {
  if (!record || typeof record !== 'object') return false
  if (treeConfig?.getRowKey) {
    try {
      return Object.is(treeConfig.getRowKey(record, 0), treeConfig.getRowKey(record, 1))
    } catch {
      return true
    }
  }
  if (typeof rowKey === 'function') {
    try {
      return Object.is(rowKey(record, 0), rowKey(record, 1))
    } catch {
      return true
    }
  }
  const value = (record as Record<string, any>)[rowKey]
  return value !== undefined && value !== null
}
