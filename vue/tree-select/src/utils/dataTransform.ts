import type { TreeNode, TreeRelation } from '../types'

/**
 * 将关系数据转换为树节点数组（迭代保护防环）
 */
export function convertRelationToNodes(relation: TreeRelation, root: string = '_ROOT'): TreeNode[] {
  const visited = new Set<string>()

  const buildNode = (id: string): TreeNode => {
    if (visited.has(id)) {
      return { id, label: id }
    }
    visited.add(id)

    const rawChildren = relation[id]
    const children =
      rawChildren && rawChildren.length > 0
        ? rawChildren.map((childId) => buildNode(childId))
        : undefined

    return {
      id,
      label: id,
      children,
    }
  }

  const rootChildren = relation[root] || []
  return rootChildren.map((childId) => buildNode(childId))
}

/**
 * 将树节点数组转换为关系数据（显式栈迭代，十万级节点零栈溢出）
 */
export function convertNodesToRelation(
  treeNodes: TreeNode[],
  _showRoot: boolean = false,
  root: string = '_ROOT',
): TreeRelation {
  const rel: TreeRelation = {}
  rel[root] = treeNodes.map((n) => n.id)

  const stack: TreeNode[] = []
  for (let i = treeNodes.length - 1; i >= 0; i -= 1) {
    stack.push(treeNodes[i])
  }

  while (stack.length > 0) {
    const node = stack.pop()!
    const children = node.children
    if (children && children.length > 0) {
      const childIds = new Array<string>(children.length)
      for (let i = 0; i < children.length; i += 1) {
        childIds[i] = children[i].id
      }
      rel[node.id] = childIds
      for (let i = children.length - 1; i >= 0; i -= 1) {
        stack.push(children[i])
      }
    }
  }

  return rel
}

/**
 * 一次性迭代构建：扁平节点映射表 + 父节点映射表 + 预转换小写搜索索引 + 异步未加载父节点集合
 */
export function buildNodeMaps(treeNodes: TreeNode[]): {
  nodeMap: Map<string, TreeNode>
  parentMap: Map<string, string>
  searchTextMap: Map<string, string>
  asyncParentIds: string[]
} {
  const nodeMap = new Map<string, TreeNode>()
  const parentMap = new Map<string, string>()
  const searchTextMap = new Map<string, string>()
  const asyncParentIds: string[] = []

  const stack: Array<{ node: TreeNode; parentId?: string }> = []
  for (let i = treeNodes.length - 1; i >= 0; i -= 1) {
    stack.push({ node: treeNodes[i] })
  }

  while (stack.length > 0) {
    const { node, parentId } = stack.pop()!
    nodeMap.set(node.id, node)
    searchTextMap.set(node.id, `${node.label.toLowerCase()}\0${node.id.toLowerCase()}`)
    if (parentId !== undefined) {
      parentMap.set(node.id, parentId)
    }
    const children = node.children
    if (children && children.length > 0) {
      for (let i = children.length - 1; i >= 0; i -= 1) {
        stack.push({ node: children[i], parentId: node.id })
      }
    } else if (node.isLeaf === false) {
      asyncParentIds.push(node.id)
    }
  }

  return { nodeMap, parentMap, searchTextMap, asyncParentIds }
}

/**
 * 收集某个节点及其全部未禁用子孙节点的 ID 列表（用于父子级联勾选）
 */
export function collectToggleableSubtreeIds(rootNode: TreeNode): string[] {
  const ids: string[] = []
  const stack: TreeNode[] = [rootNode]
  while (stack.length > 0) {
    const curr = stack.pop()!
    if (!curr.disabled) {
      ids.push(curr.id)
    }
    const children = curr.children
    if (children && children.length > 0) {
      for (let i = children.length - 1; i >= 0; i -= 1) {
        stack.push(children[i])
      }
    }
  }
  return ids
}

/**
 * 非递归后序栈过滤树节点：
 * - 零递归，任意深度不爆栈；
 * - 优先复用预构建的 searchTextMap，输入搜索时零字符串 toLowerCase 分配；
 * - 未发生裁剪的子树直接复用原引用，最小化 GC 压力。
 */
export function filterTreeNodes(
  nodes: TreeNode[],
  keyword: string,
  customFilter?: (kw: string, node: TreeNode) => boolean,
  searchTextMap?: ReadonlyMap<string, string>,
): TreeNode[] {
  const trimmed = keyword.trim()
  if (!trimmed || nodes.length === 0) {
    return nodes
  }
  const lower = trimmed.toLowerCase()

  const isNodeMatched = (node: TreeNode): boolean => {
    if (customFilter) {
      return customFilter(trimmed, node)
    }
    const indexed = searchTextMap?.get(node.id)
    if (indexed !== undefined) {
      return indexed.includes(lower)
    }
    return node.label.toLowerCase().includes(lower) || node.id.toLowerCase().includes(lower)
  }

  const filteredMap = new Map<TreeNode, TreeNode | null>()
  const stack: Array<{ node: TreeNode; visited: boolean }> = []
  for (let i = nodes.length - 1; i >= 0; i -= 1) {
    stack.push({ node: nodes[i], visited: false })
  }

  while (stack.length > 0) {
    const frame = stack.pop()!
    const { node, visited } = frame
    const children = node.children

    if (!children || children.length === 0) {
      filteredMap.set(node, isNodeMatched(node) ? node : null)
      continue
    }

    if (!visited) {
      stack.push({ node, visited: true })
      for (let i = children.length - 1; i >= 0; i -= 1) {
        stack.push({ node: children[i], visited: false })
      }
    } else {
      const selfMatched = isNodeMatched(node)
      const nextChildren: TreeNode[] = []
      let childrenUnchanged = true

      for (let i = 0; i < children.length; i += 1) {
        const mapped = filteredMap.get(children[i]) ?? null
        if (mapped) {
          nextChildren.push(mapped)
          if (mapped !== children[i]) {
            childrenUnchanged = false
          }
        } else {
          childrenUnchanged = false
        }
      }

      if (nextChildren.length > 0) {
        filteredMap.set(node, childrenUnchanged ? node : { ...node, children: nextChildren })
      } else if (selfMatched) {
        // 父节点自身命中但子节点均未命中时，展示该父节点本身
        filteredMap.set(node, { ...node, children: undefined })
      } else {
        filteredMap.set(node, null)
      }
    }
  }

  const result: TreeNode[] = []
  for (let i = 0; i < nodes.length; i += 1) {
    const mapped = filteredMap.get(nodes[i])
    if (mapped) {
      result.push(mapped)
    }
  }
  return result
}
