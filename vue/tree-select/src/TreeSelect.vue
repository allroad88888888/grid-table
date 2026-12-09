<script setup lang="ts">
import { computed, nextTick, ref, shallowRef, triggerRef, watch } from 'vue'
import DropdownFooter from './components/DropdownFooter.vue'
import SelectedPanel from './components/SelectedPanel.vue'
import Selector from './components/Selector.vue'
import Dropdown from './Dropdown.vue'
import { useDropdown } from './hooks/useDropdown'
import { computeCascadeRemove, useSelection } from './hooks/useSelection'
import TreeList from './TreeList.vue'
import type { SelectValue, TreeNode, TreeSelectProps } from './types'
import { buildNodeMaps, convertRelationToNodes } from './utils/dataTransform'

const props = withDefaults(defineProps<TreeSelectProps>(), {
  open: undefined,
  defaultOpen: false,
  disabled: false,
  readonly: false,
  loading: false,
  placeholder: '请选择...',
  allowClear: true,
  multiple: false,
  checkable: false,
  checkStrictly: true,
  confirmSelect: false,
  confirmText: '确定',
  cancelText: '取消',
  showSelectedPanel: false,
  selectedPanelTitle: '已选',
  showSearch: false,
  searchPlaceholder: '搜索节点...',
  size: 'middle',
  dropdownMatchSelectWidth: true,
  dropdownMaxHeight: 300,
  maxTagCount: 3,
  autoMaxTagCount: false,
  renderInline: false,
  notFoundContent: '暂无数据',
})

const emit = defineEmits<{
  'update:modelValue': [value: SelectValue]
  'update:open': [visible: boolean]
  'update:searchValue': [keyword: string]
  change: [value: SelectValue, node?: TreeNode | TreeNode[]]
  dropdownVisibleChange: [visible: boolean]
  focus: [event: FocusEvent]
  blur: [event: FocusEvent]
}>()

const isMultipleMode = computed(() => props.multiple || props.checkable)
const lazyVersion = shallowRef(0)

const treeNodes = computed<TreeNode[]>(() => {
  void lazyVersion.value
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
  void lazyVersion.value
  return buildNodeMaps(treeNodes.value)
})
const nodeMap = computed(() => maps.value.nodeMap)
const parentMap = computed(() => maps.value.parentMap)

const wrappedLoadData = computed(() => {
  if (!props.loadData) return undefined
  return async (node: TreeNode) => {
    const res = await props.loadData!(node)
    if (Array.isArray(res)) {
      node.children = res
      if (res.length === 0) {
        node.isLeaf = true
      }
    }
    lazyVersion.value += 1
    triggerRef(lazyVersion)
    return res
  }
})

const {
  selectedValue,
  selectedNodes,
  displayLabel,
  removeSingleId,
  handleClear,
  commitValue,
} = useSelection(treeNodes, nodeMap, {
  modelValue: () => props.modelValue,
  value: () => props.value,
  defaultValue: props.defaultValue,
  multiple: isMultipleMode,
  checkStrictly: () => props.checkStrictly,
  parentMap,
  onChange: (val, nodes) => {
    emit('update:modelValue', val)
    emit('change', val, nodes)
  },
})

const tempSelectedValue = shallowRef<SelectValue>(selectedValue.value)

watch(
  selectedValue,
  (val) => {
    tempSelectedValue.value = val
  },
  { immediate: true },
)

const { visible, setVisible, handleClose, containerRef, dropdownRef } = useDropdown({
  open: () => props.open,
  defaultOpen: props.defaultOpen,
  disabled: () => props.disabled,
  readonly: () => props.readonly,
  onVisibleChange: (v) => {
    if (v) {
      tempSelectedValue.value = selectedValue.value
    }
    emit('update:open', v)
    emit('dropdownVisibleChange', v)
  },
})

const setDropdownEl = (el: HTMLDivElement | null) => {
  dropdownRef.value = el
}

const activeListValue = computed(() =>
  isMultipleMode.value && props.confirmSelect ? tempSelectedValue.value : selectedValue.value,
)

const activePanelNodes = computed<TreeNode[]>(() => {
  if (!(isMultipleMode.value && props.confirmSelect)) {
    return selectedNodes.value
  }
  const map = nodeMap.value
  const val = tempSelectedValue.value
  if (Array.isArray(val)) {
    return val.map((id) => map.get(id)).filter(Boolean) as TreeNode[]
  }
  return []
})

const onTreeListChange = (nextVal: SelectValue, nextNodes?: TreeNode | TreeNode[]) => {
  if (isMultipleMode.value && props.confirmSelect) {
    tempSelectedValue.value = nextVal
    return
  }
  commitValue(nextVal, nextNodes)
  if (!isMultipleMode.value) {
    handleClose()
  }
}

const handleConfirm = () => {
  if (isMultipleMode.value && props.confirmSelect) {
    const map = nodeMap.value
    const val = tempSelectedValue.value
    const nodes = Array.isArray(val)
      ? (val.map((id) => map.get(id)).filter(Boolean) as TreeNode[])
      : val
        ? ([map.get(val)].filter(Boolean) as TreeNode[])
        : []
    commitValue(val, isMultipleMode.value ? nodes : nodes[0])
  }
  handleClose()
}

const handleCancel = () => {
  tempSelectedValue.value = selectedValue.value
  handleClose()
}

const handlePanelRemove = (nodeId: string) => {
  if (isMultipleMode.value && props.confirmSelect) {
    const cur = Array.isArray(tempSelectedValue.value) ? tempSelectedValue.value : []
    tempSelectedValue.value = props.checkStrictly
      ? cur.filter((id) => id !== nodeId)
      : computeCascadeRemove(nodeId, cur, nodeMap.value, parentMap.value)
    return
  }
  removeSingleId(nodeId)
}

const handlePanelClear = () => {
  if (isMultipleMode.value && props.confirmSelect) {
    tempSelectedValue.value = []
    return
  }
  handleClear()
}

const treeListRef = ref<InstanceType<typeof TreeList> | null>(null)

const onContainerKeyDown = (event: KeyboardEvent) => {
  if (props.disabled || props.readonly) return

  if (!visible.value) {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      setVisible(true)
      void nextTick(() => {
        treeListRef.value?.handleKeyDown(new KeyboardEvent('keydown', { key: 'ArrowDown' }))
      })
    }
    return
  }

  treeListRef.value?.handleKeyDown(event)
}

defineExpose({
  open: () => setVisible(true),
  close: () => handleClose(),
  scrollTo: (id: string) => treeListRef.value?.scrollTo(id),
  expandAll: () => treeListRef.value?.expandAll(),
  collapseAll: () => treeListRef.value?.collapseAll(),
})
</script>

<template>
  <div ref="containerRef" :class="['tree-select', className]" @keydown="onContainerKeyDown">
    <Dropdown
      :visible="visible"
      :class-name="dropdownClassName"
      :style="dropdownStyle"
      :dropdown-match-select-width="dropdownMatchSelectWidth && !showSelectedPanel"
      :estimated-max-height="dropdownMaxHeight + (showSearch ? 48 : 0) + (confirmSelect ? 48 : 0)"
      :get-popup-container="getPopupContainer"
      :render-inline="renderInline"
      :set-dropdown-el="setDropdownEl"
      @visible-change="setVisible"
    >
      <Selector
        :display-label="displayLabel"
        :placeholder="placeholder"
        :disabled="disabled"
        :readonly="readonly"
        :visible="visible"
        :allow-clear="allowClear"
        :multiple="isMultipleMode"
        :selected-nodes="selectedNodes"
        :max-tag-count="maxTagCount"
        :auto-max-tag-count="autoMaxTagCount"
        :size="size"
        :style="style"
        @clear="handleClear"
        @tag-remove="removeSingleId"
        @focus="emit('focus', $event)"
        @blur="emit('blur', $event)"
      >
        <template v-if="$slots.suffixIcon" #suffixIcon>
          <slot name="suffixIcon" />
        </template>
        <template v-if="$slots.clearIcon" #clearIcon>
          <slot name="clearIcon" />
        </template>
      </Selector>

      <template #overlay>
        <div :class="{ 'tree-select-dual-panel': showSelectedPanel && isMultipleMode }">
          <div :class="{ 'tree-select-dual-panel-left': showSelectedPanel && isMultipleMode }">
            <div :class="{ 'tree-select-confirm-mode': isMultipleMode && confirmSelect }">
              <TreeList
                ref="treeListRef"
                :data="treeNodes"
                :precomputed-maps="maps"
                :value="activeListValue"
                :multiple="isMultipleMode"
                :check-strictly="checkStrictly"
                :show-search="showSearch"
                :search-value="searchValue"
                :search-placeholder="searchPlaceholder"
                :search-debounce="searchDebounce"
                :filter-tree-node="filterTreeNode"
                :load-data="wrappedLoadData"
                :max-height="dropdownMaxHeight"
                :not-found-content="notFoundContent"
                :render-checkbox="renderCheckbox"
                :render-selected-icon="renderSelectedIcon"
                :render-item="renderItem"
                :tree-props="treeProps"
                @change="onTreeListChange"
                @update:search-value="emit('update:searchValue', $event)"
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
                <template v-if="$slots.notFound" #notFound>
                  <slot name="notFound" />
                </template>
              </TreeList>
            </div>
          </div>

          <SelectedPanel
            v-if="showSelectedPanel && isMultipleMode"
            :selected-nodes="activePanelNodes"
            :title="selectedPanelTitle"
            :max-height="dropdownMaxHeight + (showSearch ? 46 : 0)"
            @remove="handlePanelRemove"
            @clear="handlePanelClear"
          />
        </div>

        <DropdownFooter
          v-if="isMultipleMode && confirmSelect"
          :confirm-text="confirmText"
          :cancel-text="cancelText"
          :selected-count="activePanelNodes.length"
          @confirm="handleConfirm"
          @cancel="handleCancel"
        >
          <slot v-if="$slots.footer" name="footer" :confirm="handleConfirm" :cancel="handleCancel" />
        </DropdownFooter>
      </template>
    </Dropdown>
  </div>
</template>
