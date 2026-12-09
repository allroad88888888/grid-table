import type { GridTreeExpose } from '@grid-tree-vue/core'
import { shallowRef, toValue, watch, type MaybeRefOrGetter, type Ref } from 'vue'
import type { TreeNode } from '../types'

function isTextInputTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false
  if (
    (typeof HTMLInputElement !== 'undefined' && target instanceof HTMLInputElement) ||
    (typeof HTMLTextAreaElement !== 'undefined' && target instanceof HTMLTextAreaElement)
  ) {
    return true
  }
  const tagName = (target as { tagName?: string }).tagName
  return tagName === 'INPUT' || tagName === 'TEXTAREA'
}

export interface UseTreeListNavigationOptions {
  gridTreeRef: Ref<GridTreeExpose | null>
  nodeMap: MaybeRefOrGetter<ReadonlyMap<string, TreeNode>>
  visibleTreeNodes: MaybeRefOrGetter<readonly TreeNode[]>
  debouncedKeyword: MaybeRefOrGetter<string>
  rootId: MaybeRefOrGetter<string>
  onSelect: (id: string, node: TreeNode) => void
}

/**
 * 树列表无障碍键盘导航与高亮焦点管理（供 TreeList 自身及上层 TreeSelect 复用）
 */
export function useTreeListNavigation(options: UseTreeListNavigationOptions) {
  const activeId = shallowRef<string>('')

  // 搜索过滤或树结构变化导致当前高亮节点不可见时立即清理焦点，防止 Enter 提交不可见节点
  watch(
    [() => toValue(options.visibleTreeNodes), () => toValue(options.debouncedKeyword)],
    () => {
      if (!activeId.value) return
      const showIds = options.gridTreeRef.value?.getShowIds()
      if (!showIds || !showIds.includes(activeId.value)) {
        activeId.value = ''
      }
    },
    { flush: 'post' },
  )

  const findNextEnabledId = (
    showIds: readonly string[],
    startIndex: number,
    step: 1 | -1,
  ): string | undefined => {
    const len = showIds.length
    if (len === 0) return undefined
    const map = toValue(options.nodeMap)
    let idx = startIndex
    for (let count = 0; count < len; count += 1) {
      idx = (idx + step + len) % len
      const candidateId = showIds[idx]
      const candidateNode = map.get(candidateId)
      if (!candidateNode?.disabled) {
        return candidateId
      }
    }
    return undefined
  }

  const handleKeyDown = (event: KeyboardEvent): boolean => {
    const tree = options.gridTreeRef.value
    if (!tree) return false
    const showIds = tree.getShowIds()
    if (showIds.length === 0) return false

    const isTextInput = isTextInputTarget(event.target)
    const currentIdx = activeId.value ? showIds.indexOf(activeId.value) : -1

    if (event.key === 'ArrowDown') {
      event.preventDefault()
      event.stopPropagation()
      const nextId = findNextEnabledId(showIds, currentIdx < 0 ? -1 : currentIdx, 1)
      if (nextId) {
        activeId.value = nextId
        tree.scrollTo(nextId, { logicalPosition: 'nearest' })
      }
      return true
    }

    if (event.key === 'ArrowUp') {
      event.preventDefault()
      event.stopPropagation()
      const prevId = findNextEnabledId(showIds, currentIdx < 0 ? 0 : currentIdx, -1)
      if (prevId) {
        activeId.value = prevId
        tree.scrollTo(prevId, { logicalPosition: 'nearest' })
      }
      return true
    }

    if (!isTextInput && event.key === 'ArrowRight' && currentIdx >= 0 && activeId.value) {
      const collapsedState = tree.isNodeCollapsed(activeId.value)
      if (collapsedState === true) {
        event.preventDefault()
        event.stopPropagation()
        Promise.resolve(tree.toggleItem(activeId.value)).catch(() => {
          // 阻止键盘展开触发 loadData 拒绝时产生未处理的 Promise rejection
        })
        return true
      }
      if (collapsedState === false && currentIdx + 1 < showIds.length) {
        event.preventDefault()
        event.stopPropagation()
        const firstChildId = showIds[currentIdx + 1]
        activeId.value = firstChildId
        tree.scrollTo(firstChildId, { logicalPosition: 'nearest' })
        return true
      }
    }

    if (!isTextInput && event.key === 'ArrowLeft' && currentIdx >= 0 && activeId.value) {
      const collapsedState = tree.isNodeCollapsed(activeId.value)
      if (collapsedState === false) {
        event.preventDefault()
        event.stopPropagation()
        tree.collapseItem(activeId.value)
        return true
      }
      const parentId = tree.getParentId(activeId.value)
      if (parentId && parentId !== toValue(options.rootId)) {
        event.preventDefault()
        event.stopPropagation()
        activeId.value = parentId
        tree.scrollTo(parentId, { logicalPosition: 'nearest' })
        return true
      }
    }

    if (event.key === 'Enter' && currentIdx >= 0 && activeId.value) {
      const node = toValue(options.nodeMap).get(activeId.value)
      if (node && !node.disabled) {
        event.preventDefault()
        event.stopPropagation()
        options.onSelect(activeId.value, node)
        return true
      }
    }

    return false
  }

  return {
    activeId,
    handleKeyDown,
  }
}
