<script setup lang="ts">
import { useAtomValue, useSetAtom } from '@einfach/vue'
import { VGridList, type ScrollLogicalPosition } from '@grid-table-vue/core'
import { computed, markRaw, nextTick, ref } from 'vue'
import { useStayIndexList } from '../hooks'
import { useGridTreeSync } from '../hooks/useGridTreeSync'
import {
  expandParentNodesAtom,
  getIdCollapseById,
  idParentIdMapAtom,
  provideGridTreeStore,
  showIdIndexMapAtom,
  showIdsAtom,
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
const { handleNodeToggle, expandItem, collapseItem, expandAll, collapseAll } = useGridTreeSync(
  store,
  props,
)

const expandParentNodes = useSetAtom(expandParentNodesAtom, { store })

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
  if (index === undefined || index < 0) return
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
  expandAll,
  collapseAll,
  expandItem,
  collapseItem,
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
