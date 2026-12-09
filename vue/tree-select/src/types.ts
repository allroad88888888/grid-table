import type { GridTreeProps } from '@grid-tree-vue/core'
import type { CSSProperties, VNodeChild } from 'vue'

export interface TreeNode {
  id: string
  label: string
  children?: TreeNode[]
  disabled?: boolean
  /**
   * 标记是否为叶子节点；配合 loadData 使用时，设为 false 表示可异步展开加载子节点
   */
  isLeaf?: boolean
  [key: string]: any
}

export type TreeRelation = Record<string, string[]>

export type SelectValue = string | string[]

export interface RenderNodeCheckParams {
  isSelected: boolean
  indeterminate: boolean
  disabled: boolean
  node: TreeNode
  multiple: boolean
}

export interface RenderNodeItemParams {
  node: TreeNode
  isSelected: boolean
  indeterminate: boolean
  isActive: boolean
  disabled: boolean
  multiple: boolean
  onSelect: (id: string, node: TreeNode) => void
}

export interface PrecomputedTreeNodeMaps {
  nodeMap: Map<string, TreeNode>
  parentMap: Map<string, string>
  searchTextMap: Map<string, string>
  asyncParentIds: string[]
}

export interface TreeListProps {
  data?: TreeNode[]
  relation?: TreeRelation
  /** Vue v-model 绑定值 */
  modelValue?: SelectValue
  /** 兼容受控 value 属性 */
  value?: SelectValue
  defaultValue?: SelectValue
  multiple?: boolean
  /**
   * 多选时是否父子节点严格独立勾选（默认 true；设为 false 开启父子级联勾选与半选态）
   * @default true
   */
  checkStrictly?: boolean
  showSearch?: boolean
  searchValue?: string
  searchPlaceholder?: string
  /**
   * 搜索输入防抖毫秒数（未传时：>5000 节点默认 120ms，否则 0ms 同步响应）
   */
  searchDebounce?: number
  filterTreeNode?: (keyword: string, node: TreeNode) => boolean
  /**
   * 异步懒加载子节点回调：返回子节点数组或自行更新数据源
   */
  loadData?: (node: TreeNode) => Promise<TreeNode[] | void>
  className?: string
  style?: CSSProperties
  maxHeight?: number
  notFoundContent?: string
  renderCheckbox?: (params: RenderNodeCheckParams) => VNodeChild
  renderSelectedIcon?: (params: RenderNodeCheckParams) => VNodeChild
  renderItem?: (params: RenderNodeItemParams) => VNodeChild
  treeProps?: Partial<Omit<GridTreeProps, 'relation'>>
  /**
   * @internal 由上层 TreeSelect 透传已预构建的节点索引，避免十万节点重复遍历
   */
  precomputedMaps?: PrecomputedTreeNodeMaps
}

export interface TreeSelectProps extends Omit<TreeListProps, 'precomputedMaps'> {
  /** 控制下拉菜单显隐（支持 v-model:open） */
  open?: boolean
  defaultOpen?: boolean
  disabled?: boolean
  readonly?: boolean
  loading?: boolean
  placeholder?: string
  allowClear?: boolean
  checkable?: boolean
  /** 多选时是否需要点击底部确定按钮后再生效 */
  confirmSelect?: boolean
  confirmText?: string
  cancelText?: string
  /** 多选时是否在右侧显示已选面板（双栏穿梭效果） */
  showSelectedPanel?: boolean
  selectedPanelTitle?: string
  dropdownClassName?: string
  dropdownStyle?: CSSProperties
  size?: 'small' | 'middle' | 'large'
  dropdownMatchSelectWidth?: boolean
  dropdownMaxHeight?: number
  maxTagCount?: number
  autoMaxTagCount?: boolean
  /** 是否内联渲染下拉面板而不使用 Teleport 到 body */
  renderInline?: boolean
  getPopupContainer?: () => HTMLElement
}

export interface DropdownProps {
  visible: boolean
  className?: string
  style?: CSSProperties
  dropdownMatchSelectWidth?: boolean
  estimatedMaxHeight?: number
  getPopupContainer?: () => HTMLElement
  renderInline?: boolean
}
