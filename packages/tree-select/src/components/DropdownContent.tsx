import { createContext, type ReactNode, useContext, useMemo } from 'react'
import type { GridTreeProps } from '@grid-tree/core'
import GridTree from '@grid-tree/core'
import { TreeContent } from './TreeContent'
import type { TreeNode, TreeRelation } from '../types'

/**
 * 下拉内容组件属性
 */
export interface DropdownContentProps {
  /** 树节点数据 */
  treeNodes: TreeNode[]
  /** 树关系数据 */
  treeRelation: TreeRelation
  /** 节点映射表 */
  nodeMap: Map<string, TreeNode>
  /** 当前选中值 */
  selectedValue: string | string[]
  /** 是否多选 */
  multiple: boolean
  /** 下拉框最大高度 */
  dropdownMaxHeight: number
  /** 空数据提示 */
  notFoundContent: ReactNode
  /** 节点选择回调 */
  onNodeSelect: (id: string, node: TreeNode) => void
  /** 自定义复选框渲染（多选模式） */
  renderCheckbox?: (params: {
    isSelected: boolean
    disabled: boolean
    node: TreeNode
    multiple: boolean
  }) => ReactNode
  /** 自定义选中图标渲染（单选模式） */
  renderSelectedIcon?: (params: {
    isSelected: boolean
    disabled: boolean
    node: TreeNode
    multiple: boolean
  }) => ReactNode
  /** 自定义节点内容渲染 */
  renderItem?: (params: {
    node: TreeNode
    isSelected: boolean
    disabled: boolean
    multiple: boolean
    onSelect: (id: string, node: TreeNode) => void
  }) => ReactNode
  /** GridTree 的完整配置对象 */
  treeProps?: Partial<Omit<GridTreeProps, 'relation'>>
}

type DropdownItemContextValue = {
  nodeMap: Map<string, TreeNode>
  selectedValue: string | string[]
  multiple: boolean
  onSelect: (id: string, node: TreeNode) => void
  renderCheckbox?: DropdownContentProps['renderCheckbox']
  renderSelectedIcon?: DropdownContentProps['renderSelectedIcon']
  renderItem?: DropdownContentProps['renderItem']
}

const DropdownItemContext = createContext<DropdownItemContextValue | null>(null)

/**
 * 稳定的节点内容包装组件，避免在渲染期动态创建组件类型导致子树反复卸载重建
 */
function DropdownTreeContent({ id }: { id: string }) {
  const context = useContext(DropdownItemContext)
  if (!context) {
    return null
  }
  return <TreeContent id={id} {...context} />
}

/**
 * 下拉框内容组件
 * 负责渲染树形结构的下拉内容
 */
export function DropdownContent({
  treeNodes,
  treeRelation,
  nodeMap,
  selectedValue,
  multiple,
  dropdownMaxHeight,
  notFoundContent,
  onNodeSelect,
  renderCheckbox,
  renderSelectedIcon,
  renderItem,
  treeProps,
}: DropdownContentProps) {
  /**
   * 合并 GridTree 配置
   */
  const gridTreeProps = useMemo((): GridTreeProps => {
    const defaultProps: GridTreeProps = {
      relation: treeRelation,
      className: 'grid-tree-container tree-select-tree',
      itemClassName: 'grid-tree-item',
      size: 32,
      levelSize: 20,
      showRoot: false,
      root: '_ROOT',
      style: { maxHeight: dropdownMaxHeight },
      expendLevel: 2,
    }

    // treeProps 覆盖默认配置
    return {
      ...defaultProps,
      ...treeProps,
      relation: treeRelation, // relation 始终使用组件内部生成的
    }
  }, [treeRelation, dropdownMaxHeight, treeProps])

  const itemContextValue = useMemo<DropdownItemContextValue>(
    () => ({
      nodeMap,
      selectedValue,
      multiple,
      onSelect: onNodeSelect,
      renderCheckbox,
      renderSelectedIcon,
      renderItem,
    }),
    [
      nodeMap,
      selectedValue,
      multiple,
      onNodeSelect,
      renderCheckbox,
      renderSelectedIcon,
      renderItem,
    ],
  )

  // 空数据处理（放在所有 Hooks 之后，保证渲染周期内 Hooks 顺序一致）
  if (treeNodes.length === 0) {
    return <div className="tree-select-empty">{notFoundContent}</div>
  }

  return (
    <DropdownItemContext.Provider value={itemContextValue}>
      <GridTree {...gridTreeProps} ContentComponent={DropdownTreeContent} />
    </DropdownItemContext.Provider>
  )
}
