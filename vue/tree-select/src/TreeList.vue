<script setup lang="ts">
import GridTree, { type GridTreeExpose } from '@grid-tree-vue/core'
import { computed, onBeforeUnmount, ref, shallowRef, triggerRef, watch } from 'vue'
import TreeContent from './components/TreeContent.vue'
import { useSelection } from './hooks/useSelection'
import type { SelectValue, TreeListProps, TreeNode } from './types'
import {
  buildNodeMaps,
  convertNodesToRelation,
  convertRelationToNodes,
  filterTreeNodes,
} from './utils/dataTransform'

const props = withDefaults(defineProps<TreeListProps>(), {
  multiple: false,
  checkStrictly: true,
  showSearch: false,
  searchPlaceholder: '搜索节点...',
  maxHeight: 300,
  notFoundContent: '暂无数据',
})

const emit = defineEmits<{
  'update:modelValue': [value: SelectValue]
  'update:searchValue': [keyword: string]
  change: [value: SelectValue, node?: TreeNode | TreeNode[]]
}>()

// 跟踪异步懒加载动态挂载的子节点，驱动 computed 刷新且无需深层 reactive
const lazyChildrenVersion = shallowRef(0)

const rawTreeNodes = computed<TreeNode[]>(() => {
  void lazyChildrenVersion.value
  if (props.data) {
    return props.data
  }
  if (props.relation) {
    const root = props.treeProps?.root || '_ROOT'
    return convertRelationToNodes(props.relation, root)
  }
  return []
})

const maps = computed(() => {
  void lazyChildrenVersion.value
  return buildNodeMaps(rawTreeNodes.value)
})
const nodeMap = computed(() => maps.value.nodeMap)
const parentMap = computed(() => maps.value.parentMap)
const searchTextMap = computed(() => maps.value.searchTextMap)
const asyncParentIds = computed(() => maps.value.asyncParentIds)

const inputKeyword = shallowRef(props.searchValue ?? '')
const debouncedKeyword = shallowRef(props.searchValue ?? '')
let debounceTimer: ReturnType<typeof setTimeout> | null = null

const effectiveDebounceMs = computed(
  () => props.searchDebounce ?? (nodeMap.value.size > 5000 ? 120 : 0),
)

const applyKeyword = (nextKw: string) => {
  inputKeyword.value = nextKw
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer)
    debounceTimer = null
  }
  const delay = effectiveDebounceMs.value
  if (delay <= 0 || !nextKw.trim()) {
    debouncedKeyword.value = nextKw
  } else {
    debounceTimer = setTimeout(() => {
      debounceTimer = null
      debouncedKeyword.value = nextKw
    }, delay)
  }
}

watch(
  () => props.searchValue,
  (val) => {
    if (val !== undefined && val !== inputKeyword.value) {
      applyKeyword(val)
    }
  },
)

onBeforeUnmount(() => {
  if (debounceTimer !== null) {
    clearTimeout(debounceTimer)
  }
})

const onSearchInput = (event: Event) => {
  const nextKw = (event.target as HTMLInputElement).value
  applyKeyword(nextKw)
  emit('update:searchValue', nextKw)
}

const visibleTreeNodes = computed<TreeNode[]>(() => {
  if (!debouncedKeyword.value.trim()) {
    return rawTreeNodes.value
  }
  return filterTreeNodes(
    rawTreeNodes.value,
    debouncedKeyword.value,
    props.filterTreeNode,
    searchTextMap.value,
  )
})

const treeRelation = computed(() => {
  const showRoot = props.treeProps?.showRoot ?? false
  const root = props.treeProps?.root || '_ROOT'
  return convertNodesToRelation(visibleTreeNodes.value, showRoot, root)
})

const { selectedSet, indeterminateSet, handleSelect } = useSelection(rawTreeNodes, nodeMap, {
  modelValue: () => props.modelValue,
  value: () => props.value,
  defaultValue: props.defaultValue,
  multiple: () => props.multiple,
  checkStrictly: () => props.checkStrictly,
  parentMap,
  onChange: (val, nodes) => {
    emit('update:modelValue', val)
    emit('change', val, nodes)
  },
})

const resolvedExpandLevel = computed(() => {
  if (debouncedKeyword.value.trim()) {
    return 10
  }
  return props.treeProps?.expandLevel ?? props.treeProps?.expendLevel ?? 2
})

const handleTreeLoadData = computed(() => {
  if (!props.loadData) return undefined
  return async (id: string) => {
    const targetNode = nodeMap.value.get(id)
    if (!targetNode) return
    const loaded = await props.loadData!(targetNode)
    if (Array.isArray(loaded)) {
      targetNode.children = loaded
      if (loaded.length === 0) {
        targetNode.isLeaf = true
      }
    }
    lazyChildrenVersion.value += 1
    triggerRef(lazyChildrenVersion)
  }
})

const gridTreeRef = ref<GridTreeExpose | null>(null)
const activeId = shallowRef<string>('')

const findNextEnabledId = (
  showIds: readonly string[],
  startIndex: number,
  step: 1 | -1,
): string | undefined => {
  const len = showIds.length
  if (len === 0) return undefined
  const map = nodeMap.value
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

/**
 * 全键盘无障碍导航处理器（供自身与上层 TreeSelect 复用）
 * 支持 ArrowDown / ArrowUp / ArrowRight / ArrowLeft / Enter
 */
const handleKeyDown = (event: KeyboardEvent): boolean => {
  const tree = gridTreeRef.value
  if (!tree) return false
  const showIds = tree.getShowIds()
  if (showIds.length === 0) return false

  const currentIdx = activeId.value ? showIds.indexOf(activeId.value) : -1

  if (event.key === 'ArrowDown') {
    event.preventDefault()
    const nextId = findNextEnabledId(showIds, currentIdx < 0 ? -1 : currentIdx, 1)
    if (nextId) {
      activeId.value = nextId
      tree.scrollTo(nextId, { logicalPosition: 'nearest' })
    }
    return true
  }

  if (event.key === 'ArrowUp') {
    event.preventDefault()
    const prevId = findNextEnabledId(showIds, currentIdx < 0 ? 0 : currentIdx, -1)
    if (prevId) {
      activeId.value = prevId
      tree.scrollTo(prevId, { logicalPosition: 'nearest' })
    }
    return true
  }

  if (event.key === 'ArrowRight' && activeId.value) {
    const collapsedState = tree.isNodeCollapsed(activeId.value)
    if (collapsedState === true) {
      event.preventDefault()
      void tree.toggleItem(activeId.value)
      return true
    }
    if (collapsedState === false && currentIdx >= 0 && currentIdx + 1 < showIds.length) {
      event.preventDefault()
      const firstChildId = showIds[currentIdx + 1]
      activeId.value = firstChildId
      tree.scrollTo(firstChildId, { logicalPosition: 'nearest' })
      return true
    }
  }

  if (event.key === 'ArrowLeft' && activeId.value) {
    const collapsedState = tree.isNodeCollapsed(activeId.value)
    if (collapsedState === false) {
      event.preventDefault()
      tree.collapseItem(activeId.value)
      return true
    }
    const parentId = tree.getParentId(activeId.value)
    if (parentId && parentId !== (props.treeProps?.root ?? '_ROOT')) {
      event.preventDefault()
      activeId.value = parentId
      tree.scrollTo(parentId, { logicalPosition: 'nearest' })
      return true
    }
  }

  if (event.key === 'Enter' && activeId.value) {
    const node = nodeMap.value.get(activeId.value)
    if (node && !node.disabled) {
      event.preventDefault()
      handleSelect(activeId.value, node)
      return true
    }
  }

  return false
}

defineExpose({
  scrollTo: (id: string, options?: Parameters<GridTreeExpose['scrollTo']>[1]) =>
    gridTreeRef.value?.scrollTo(id, options),
  expandAll: () => gridTreeRef.value?.expandAll(),
  collapseAll: () => gridTreeRef.value?.collapseAll(),
  handleKeyDown,
  activeId,
})
</script>

<template>
  <div
    :class="['tree-list', className]"
    :style="style"
    tabindex="0"
    @keydown="handleKeyDown"
  >
    <div v-if="showSearch" class="tree-select-search-box">
      <input
        type="text"
        class="tree-select-search-input"
        :value="inputKeyword"
        :placeholder="searchPlaceholder"
        @input="onSearchInput"
        @keydown="handleKeyDown"
      />
    </div>

    <div v-if="visibleTreeNodes.length === 0" class="tree-select-empty">
      <slot name="notFound">{{ notFoundContent }}</slot>
    </div>

    <GridTree
      v-else
      ref="gridTreeRef"
      :relation="treeRelation"
      :async-parent-ids="asyncParentIds"
      :load-data="handleTreeLoadData"
      :root="treeProps?.root ?? '_ROOT'"
      :show-root="treeProps?.showRoot ?? false"
      :expend-level="resolvedExpandLevel"
      :min-length-expand-all="treeProps?.minLengthExpandAll ?? 100"
      :is-tiling="treeProps?.isTiling ?? false"
      :size="treeProps?.size ?? 32"
      :level-size="treeProps?.levelSize ?? 20"
      :overscan-count="treeProps?.overscanCount ?? 10"
      :stay-ids="treeProps?.stayIds"
      :tag="treeProps?.tag ?? 'ul'"
      :item-tag="treeProps?.itemTag ?? 'li'"
      :fallback-height="maxHeight"
      class-name="tree-select-tree"
      :style="{ maxHeight: `${maxHeight}px` }"
    >
      <template #default="{ id }">
        <TreeContent
          :id="id"
          :node-map="nodeMap"
          :selected-set="selectedSet"
          :indeterminate-set="indeterminateSet"
          :active-id="activeId"
          :multiple="multiple"
          :on-select="handleSelect"
          :on-hover="(hoveredId) => (activeId = hoveredId)"
          :render-checkbox="renderCheckbox"
          :render-selected-icon="renderSelectedIcon"
          :render-item="renderItem"
        >
          <template v-if="$slots.item" #item="slotProps">
            <slot name="item" v-bind="slotProps" />
          </template>
          <template v-if="$slots.checkbox" #checkbox="slotProps">
            <slot name="checkbox" v-bind="slotProps" />
          </template>
          <template v-if="$slots.selectedIcon" #selectedIcon="slotProps">
            <slot name="selectedIcon" v-bind="slotProps" />
          </template>
        </TreeContent>
      </template>
    </GridTree>
  </div>
</template>
