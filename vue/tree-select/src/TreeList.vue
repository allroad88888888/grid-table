<script setup lang="ts">
import GridTree, { type GridTreeExpose } from '@grid-tree-vue/core'
import { computed, onBeforeUnmount, ref, shallowRef, triggerRef, watch } from 'vue'
import TreeContent from './components/TreeContent.vue'
import { useSelection } from './hooks/useSelection'
import { useTreeListNavigation } from './hooks/useTreeListNavigation'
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
  void props.precomputedMaps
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
  if (props.precomputedMaps) {
    return props.precomputedMaps
  }
  void lazyChildrenVersion.value
  return buildNodeMaps(rawTreeNodes.value)
})
const nodeMap = computed(() => maps.value.nodeMap)
const parentMap = computed(() => maps.value.parentMap)
const searchTextMap = computed(() => maps.value.searchTextMap)
const asyncParentIds = computed(() => {
  const fromNodes = maps.value.asyncParentIds
  const fromTreeProps = props.treeProps?.asyncParentIds
  if (!fromTreeProps || fromTreeProps.length === 0) return fromNodes
  if (fromNodes.length === 0) return fromTreeProps
  return Array.from(new Set([...fromNodes, ...fromTreeProps]))
})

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
  void lazyChildrenVersion.value
  void props.precomputedMaps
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
  void lazyChildrenVersion.value
  void props.precomputedMaps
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
    // 当由上层 TreeSelect 通过 precomputedMaps 统一管理索引与懒加载写入时，避免二次重复写入 node.children
    if (!props.precomputedMaps) {
      if (Array.isArray(loaded)) {
        targetNode.children = loaded
        if (loaded.length === 0) {
          targetNode.isLeaf = true
        }
      }
      lazyChildrenVersion.value += 1
      triggerRef(lazyChildrenVersion)
    }
  }
})

const effectiveTreeLoadData = computed(() => {
  if (handleTreeLoadData.value) return handleTreeLoadData.value
  return props.treeProps?.loadData
})
const gridTreeRef = ref<GridTreeExpose | null>(null)
const { activeId, handleKeyDown } = useTreeListNavigation({
  gridTreeRef,
  nodeMap,
  visibleTreeNodes,
  debouncedKeyword,
  rootId: () => props.treeProps?.root ?? '_ROOT',
  onSelect: handleSelect,
})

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
      />
    </div>

    <div v-if="visibleTreeNodes.length === 0" class="tree-select-empty">
      <slot name="notFound">{{ notFoundContent }}</slot>
    </div>

    <GridTree
      v-else
      ref="gridTreeRef"
      v-bind="treeProps"
      :relation="treeRelation"
      :async-parent-ids="asyncParentIds"
      :load-data="effectiveTreeLoadData"
      :root="treeProps?.root ?? '_ROOT'"
      :show-root="treeProps?.showRoot ?? false"
      :expend-level="resolvedExpandLevel"
      :expand-level="resolvedExpandLevel"
      :min-length-expand-all="treeProps?.minLengthExpandAll ?? 100"
      :is-tiling="treeProps?.isTiling ?? false"
      :size="treeProps?.size ?? 32"
      :level-size="treeProps?.levelSize ?? 20"
      :overscan-count="treeProps?.overscanCount ?? 10"
      :tag="treeProps?.tag ?? 'ul'"
      :item-tag="treeProps?.itemTag ?? 'li'"
      :fallback-height="treeProps?.fallbackHeight ?? maxHeight"
      :class-name="treeProps?.className ? `tree-select-tree ${treeProps.className}` : 'tree-select-tree'"
      :style="{ maxHeight: `${maxHeight}px`, ...treeProps?.style }"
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
