import type { Store } from '@einfach/core'
import type { ScrollLogicalPosition } from '@grid-table-vue/core'
import type { Component, CSSProperties } from 'vue'

export type Id = string

export type Relation = Record<string, Id[]>

export interface DataTodoProps {
  /**
   * 根节点 ID
   * @default 'ROOT'
   */
  root?: string
  /**
   * 默认展开层级（兼容 React 版 expendLevel 命名）
   * @default 2
   */
  expendLevel?: number
  /**
   * 默认展开层级（拼写修正别名，等价于 expendLevel）
   */
  expandLevel?: number
  /**
   * 整棵树节点总数少于该阈值时自动全部展开（优先级高于 expendLevel）
   * @default 100
   */
  minLengthExpandAll?: number
  /**
   * 是否强制平铺展示（无缩进、无折叠箭头）
   * @default false
   */
  isTiling?: boolean
  /**
   * 头部禁用 id 是否保留
   * @default false
   */
  keepTopDisabled?: boolean
  /**
   * 前端禁用节点 ID 列表
   */
  disabledIds?: string[]
  /**
   * 是否显示根节点本身
   * @default false
   */
  showRoot?: boolean
}

export interface GridTreeItemOptions {
  /**
   * 每一行高度（px）
   * @default 36
   */
  size?: number
  /**
   * 每深入一层的缩进宽度（px）
   * @default 24
   */
  levelSize?: number
  /**
   * 节点行标签
   * @default 'li'
   */
  itemTag?: 'div' | 'li'
  /**
   * 自定义节点内容组件（接收 `{ id }`），也可直接使用 `#default` 作用域插槽
   */
  contentComponent?: Component
  /**
   * 兼容 React 版 ContentComponent 属性名
   */
  ContentComponent?: Component
  /**
   * 自定义行样式类名
   */
  itemClassName?: string
  /**
   * 叶子节点是否保留与箭头等宽的占位以对齐文本
   * @default false
   */
  alignLeafIndent?: boolean
}

export interface GridTreeViewOptions {
  style?: CSSProperties
  className?: string
  /**
   * 列表容器标签
   * @default 'ul'
   */
  tag?: 'div' | 'ul'
  /**
   * 自定义整行渲染组件（接收 `{ index, style }`）
   */
  itemComponent?: Component
  /**
   * 兼容 React 版 ItemComponent 属性名
   */
  ItemComponent?: Component
  /**
   * 虚拟滚动过程中始终保持挂载的节点 ID 列表
   */
  stayIds?: Id[]
  /**
   * 容器未完成首次高度测量时的兜底视口高度
   * @default 360
   */
  fallbackHeight?: number
  /**
   * 异步懒加载子节点钩子：点击尚未加载子节点的异步父节点时触发
   */
  loadData?: (id: Id) => Promise<void>
  /**
   * 尚未加载子节点但需要展示展开箭头的异步父节点 ID 列表
   */
  asyncParentIds?: readonly Id[]
}

export interface GridTreeProps extends DataTodoProps, GridTreeViewOptions, GridTreeItemOptions {
  relation: Relation
  overscanCount?: number
  store?: Store
}

export interface GridTreeExpose {
  scrollTo: (
    id: Id,
    options?: {
      behavior?: ScrollBehavior
      logicalPosition?: ScrollLogicalPosition
    },
  ) => void
  scroll: (
    left?: number,
    top?: number,
    options?: {
      behavior?: ScrollBehavior
    },
  ) => void
  expandAll: () => void
  collapseAll: () => void
  expandItem: (id: Id) => void
  collapseItem: (id: Id) => void
  toggleItem: (id: Id) => Promise<void> | void
  getShowIds: () => readonly Id[]
  getParentId: (id: Id) => Id | undefined
  isNodeCollapsed: (id: Id) => boolean | undefined
  store: Store
}
