<script setup lang="ts">
import { computed, defineComponent, type PropType } from 'vue'
import type { RenderNodeCheckParams, RenderNodeItemParams, TreeNode } from '../types'

const VNodeRenderer = defineComponent({
  name: 'VNodeRenderer',
  props: {
    render: {
      type: Function as PropType<() => any>,
      required: true,
    },
  },
  setup(p) {
    return () => p.render()
  },
})

const props = defineProps<{
  id: string
  nodeMap: Map<string, TreeNode>
  selectedSet: Set<string>
  indeterminateSet: Set<string>
  activeId?: string
  multiple: boolean
  onSelect: (id: string, node: TreeNode) => void
  onHover?: (id: string) => void
  renderCheckbox?: (params: RenderNodeCheckParams) => any
  renderSelectedIcon?: (params: RenderNodeCheckParams) => any
  renderItem?: (params: RenderNodeItemParams) => any
}>()

const node = computed(() => props.nodeMap.get(props.id))
const isSelected = computed(() => props.selectedSet.has(props.id))
const isIndeterminate = computed(() => props.indeterminateSet.has(props.id))
const isActive = computed(() => props.activeId === props.id)
const isDisabled = computed(() => Boolean(node.value?.disabled))

const handleClick = () => {
  const current = node.value
  if (!current || current.disabled) return
  props.onHover?.(props.id)
  props.onSelect(props.id, current)
}
</script>

<template>
  <span v-if="!node">{{ id }}</span>

  <div
    v-else-if="$slots.item"
    :class="['tree-select-node-custom', { 'tree-select-node-active': isActive }]"
    @click.stop="handleClick"
  >
    <slot
      name="item"
      :node="node"
      :is-selected="isSelected"
      :indeterminate="isIndeterminate"
      :is-active="isActive"
      :disabled="isDisabled"
      :multiple="multiple"
      :on-select="onSelect"
    />
  </div>

  <div
    v-else-if="renderItem"
    :class="['tree-select-node-custom', { 'tree-select-node-active': isActive }]"
    @click.stop="handleClick"
  >
    <VNodeRenderer
      :render="
        () =>
          renderItem!({
            node: node!,
            isSelected,
            indeterminate: isIndeterminate,
            isActive,
            disabled: isDisabled,
            multiple,
            onSelect,
          })
      "
    />
  </div>

  <div
    v-else
    :aria-selected="isSelected"
    :aria-disabled="isDisabled"
    :class="[
      'tree-select-node',
      {
        'tree-select-node-selected': isSelected,
        'tree-select-node-active': isActive,
        'tree-select-node-disabled': isDisabled,
        'tree-select-node-multiple': multiple,
      },
    ]"
    @click.stop="handleClick"
  >
    <template v-if="multiple">
      <span v-if="$slots.checkbox" class="tree-select-node-custom-checkbox">
        <slot
          name="checkbox"
          :is-selected="isSelected"
          :indeterminate="isIndeterminate"
          :disabled="isDisabled"
          :node="node"
          :multiple="multiple"
        />
      </span>
      <span v-else-if="renderCheckbox" class="tree-select-node-custom-checkbox">
        <VNodeRenderer
          :render="
            () =>
              renderCheckbox!({
                isSelected,
                indeterminate: isIndeterminate,
                disabled: isDisabled,
                node: node!,
                multiple,
              })
          "
        />
      </span>
      <input
        v-else
        type="checkbox"
        class="tree-select-node-checkbox"
        :checked="isSelected"
        :indeterminate="isIndeterminate"
        :disabled="isDisabled"
        readonly
        @click.stop="handleClick"
      />
    </template>

    <span class="tree-select-node-label">{{ node.label }}</span>

    <template v-if="!multiple && isSelected">
      <span v-if="$slots.selectedIcon" class="tree-select-node-custom-selected-icon">
        <slot
          name="selectedIcon"
          :is-selected="isSelected"
          :indeterminate="false"
          :disabled="isDisabled"
          :node="node"
          :multiple="multiple"
        />
      </span>
      <span v-else-if="renderSelectedIcon" class="tree-select-node-custom-selected-icon">
        <VNodeRenderer
          :render="
            () =>
              renderSelectedIcon!({
                isSelected,
                indeterminate: false,
                disabled: isDisabled,
                node: node!,
                multiple,
              })
          "
        />
      </span>
      <span v-else class="tree-select-node-checkmark">✓</span>
    </template>
  </div>
</template>
