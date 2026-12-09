import type { RowKeyValue } from '../../types'

export interface TreeTableConfig<RecordType = Record<string, any>> {
  /**
   * 嵌套子节点字段名
   * @default 'children'
   */
  childrenField?: string
  /**
   * 默认展开层级（0 全部折叠，Infinity 全部展开）
   * @default 1
   */
  defaultExpandLevel?: number
  /**
   * 默认全部展开（优先于 defaultExpandLevel）
   */
  defaultExpandAll?: boolean
  /**
   * 每层缩进像素
   * @default 18
   */
  indentSize?: number
  /**
   * 自定义节点 key 提取器（缺省复用表格 rowKey）
   */
  getRowKey?: (record: RecordType, index: number) => RowKeyValue
}

export interface FlattenedTreeRow<RecordType = Record<string, any>> {
  key: RowKeyValue
  record: RecordType
  level: number
  hasChildren: boolean
  parentKey?: RowKeyValue
}
