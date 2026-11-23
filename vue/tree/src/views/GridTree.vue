<script setup lang="ts">
import { useAtomValue, useSetAtom } from '@einfach/vue'
import { VGridList, type ScrollLogicalPosition } from '@grid-table-vue/core'
import { computed, markRaw, nextTick, ref, watch } from 'vue'
import { useStayIndexList } from '../hooks'
import {
  asyncParentSetAtom,
  collapseAllAtom,
  collapseNodeSetAtom,
  expandAllAtom,
  expandParentNodesAtom,
  getIdCollapseById,
  idParentIdMapAtom,
  iniAtom,
  loadingNodeSetAtom,
  onExpandOrCollapseClickAtom,
  provideGridTreeStore,
  relationAtom,
  setCollapseItemAtom,
  setExpandItemAtom,
  showIdIndexMapAtom,
  showIdsAtom,
  viewOptionAtom,
} from '../state'
import type { GridTreeExpose, GridTreeProps, Id } from '../types'
import TreeItem from './TreeItem.vue'

const props = withDefaults(defineProps<GridTreeProps>(), {
  root: 'ROOT',
  expendLevel: 2,
  minLengthExpandAll: 100,
  isTiling: false,
  keepTopDisabled: false,
  showRoot: false,
  size: 36,
  levelSize: 24,
  itemTag: 'li',
  tag: 'ul',
  itemClassName: '',
  overscanCount: 10,
  fallbackHeight: 360,
  alignLeafIndent: false,
})

const store = provideGridTreeStore(props.store)

const setRelation = useSetAtom(relationAtom, { store })
const setAsyncParents = useSetAtom(asyncParentSetAtom, { store })
const setLoadingNodes = useSetAtom(loadingNodeSetAtom, { store })
const initTree = useSetAtom(iniAtom, { store })
const setViewOptions = useSetAtom(viewOptionAtom, { store })
const expandParentNodes = useSetAtom(expandParentNodesAtom, { store })
const expandAllFn = useSetAtom(expandAllAtom, { store })
const collapseAllFn = useSetAtom(collapseAllAtom, { store })
const expandItemFn = useSetAtom(setExpandItemAtom, { store })
const collapseItemFn = useSetAtom(setCollapseItemAtom, { store })
const toggleItemSync = useSetAtom(onExpandOrCollapseClickAtom, { store })

let initializedOnce = false

const syncDataAndInit = (preserveCollapse = false) => {
  const prevCollapsed = preserveCollapse ? new Set(store.getter(collapseNodeSetAtom)) : null
  setAsyncParents(new Set(props.asyncParentIds ?? []))
  setRelation(props.relation)

  if (preserveCollapse && prevCollapsed) {
    // 异步懒加载追加子节点时保留用户当前的展开/收起状态
    store.setter(collapseNodeSetAtom, prevCollapsed)
  } else {
    initTree({
      root: props.root,
      expendLevel: props.expendLevel,
      expandLevel: props.expandLevel,
      minLengthExpandAll: props.minLengthExpandAll,
      isTiling: props.isTiling,
      keepTopDisabled: props.keepTopDisabled,
      disabledIds: props.disabledIds,
      showRoot: props.showRoot,
    })
  }
  initializedOnce = true
}

syncDataAndInit(false)

let isLazyLoading = false

watch(
  () => [
    props.relation,
    props.asyncParentIds,
    props.root,
    props.expendLevel,
    props.expandLevel,
    props.minLengthExpandAll,
    props.isTiling,
    props.keepTopDisabled,
    props.disabledIds,
    props.showRoot,
  ],
  () => {
    syncDataAndInit(initializedOnce && isLazyLoading)
  },
)

const handleNodeToggle = async (id: Id) => {
  const currentRel = store.getter(relationAtom)
  const asyncParents = store.getter(asyncParentSetAtom)
  const hasLoadedChildren = (currentRel[id]?.length ?? 0) > 0

  if (props.loadData && !hasLoadedChildren && asyncParents.has(id)) {
    const loadingSet = store.getter(loadingNodeSetAtom)
    if (loadingSet.has(id)) return

    setLoadingNodes((prev) => {
      const next = new Set(prev)
      next.add(id)
      return next
    })

    isLazyLoading = true
    try {
      await props.loadData(id)
      expandItemFn(id)
    } finally {
      isLazyLoading = false
      setLoadingNodes((prev) => {
        const next = new Set(prev)
        next.delete(id)
        return next
      })
    }
    return
  }

  toggleItemSync(id)
}

watch(
  () => [
    props.levelSize,
    props.itemTag,
    props.contentComponent,
    props.ContentComponent,
    props.itemClassName,
    props.alignLeafIndent,
    props.loadData,
  ],
  () => {
    const rawComp = props.contentComponent ?? props.ContentComponent
    setViewOptions({
      levelSize: props.levelSize,
      itemTag: props.itemTag,
      contentComponent: rawComp ? markRaw(rawComp) : undefined,
      itemClassName: props.itemClassName,
      alignLeafIndent: props.alignLeafIndent,
      onToggleNode: handleNodeToggle,
    })
  },
  { immediate: true },
)

const showIds = useAtomValue(showIdsAtom, { store })
const showIdIndexMap = useAtomValue(showIdIndexMapAtom, { store })
const idParentIdMap = useAtomValue(idParentIdMapAtom, { store })
const stayIndexList = useStayIndexList(() => props.stayIds, store)

const customRowComponent = computed(() => {
  const comp = props.itemComponent ?? props.ItemComponent
  return comp ? markRaw(comp) : null
})

const calcItemSize = () => props.size

const listRef = ref<InstanceType<typeof VGridList> | null>(null)

const scrollTo: GridTreeExpose['scrollTo'] = (
  id: Id,
  options?: { behavior?: ScrollBehavior; logicalPosition?: ScrollLogicalPosition },
) => {
  expandParentNodes(id)
  const index = showIdIndexMap.value.get(id)
  if (index === undefined || index < 0) {
    return
  }
  void nextTick(() => {
    listRef.value?.scrollTo(index, {
      behavior: options?.behavior ?? 'auto',
      logicalPosition: options?.logicalPosition ?? 'nearest',
    })
  })
}

const scroll: GridTreeExpose['scroll'] = (left, top, options) => {
  listRef.value?.scroll(left, top, options)
}

defineExpose<GridTreeExpose>({
  scrollTo,
  scroll,
  expandAll: () => expandAllFn(),
  collapseAll: () => collapseAllFn(),
  expandItem: (id: Id) => expandItemFn(id),
  collapseItem: (id: Id) => collapseItemFn(id),
  toggleItem: (id: Id) => handleNodeToggle(id),
  getShowIds: () => showIds.value,
  getParentId: (id: Id) => idParentIdMap.value[id],
  isNodeCollapsed: (id: Id) => getIdCollapseById(store.getter, id),
  store,
})
</script>

<template>
  <VGridList
    ref="listRef"
    role="tree"
    :item-count="showIds.length"
    :calc-item-size="calcItemSize"
    :size-version="size"
    :tag="tag"
    :overscan-count="overscanCount"
    :stay-index-list="stayIndexList"
    :item-wrapper="false"
    :fallback-height="fallbackHeight"
    :class="['grid-tree-container', className]"
    :style="style"
  >
    <template #default="{ index, style: itemStyle }">
      <component
        :is="customRowComponent"
        v-if="customRowComponent"
        :index="index"
        :style="itemStyle"
      />
      <TreeItem v-else :index="index" :style="itemStyle">
        <template #default="slotProps">
          <slot v-bind="slotProps" />
        </template>
      </TreeItem>
    </template>
  </VGridList>
</template>
