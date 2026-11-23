<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch, type CSSProperties } from 'vue'
import type { TreeNode } from '../types'
import { calculateAdaptiveTagsWithDOM } from '../utils/adaptiveTags'

const props = withDefaults(
  defineProps<{
    displayLabel: string
    placeholder?: string
    disabled?: boolean
    readonly?: boolean
    visible?: boolean
    allowClear?: boolean
    multiple?: boolean
    selectedNodes?: TreeNode[]
    maxTagCount?: number
    autoMaxTagCount?: boolean
    size?: 'small' | 'middle' | 'large'
    style?: CSSProperties
  }>(),
  {
    placeholder: '请选择...',
    disabled: false,
    readonly: false,
    visible: false,
    allowClear: true,
    multiple: false,
    selectedNodes: () => [],
    maxTagCount: 3,
    autoMaxTagCount: false,
    size: 'middle',
  },
)

const emit = defineEmits<{
  clear: []
  tagRemove: [nodeId: string]
  focus: [event: FocusEvent]
  blur: [event: FocusEvent]
}>()

const selectorEl = ref<HTMLDivElement | null>(null)
const calculatedMaxTagCount = ref(props.maxTagCount)

const isEmpty = computed(() =>
  props.multiple ? props.selectedNodes.length === 0 : !props.displayLabel,
)

const recomputeAdaptiveTags = () => {
  if (
    !props.autoMaxTagCount ||
    !props.multiple ||
    !selectorEl.value ||
    props.selectedNodes.length === 0
  ) {
    calculatedMaxTagCount.value = props.maxTagCount
    return
  }

  try {
    const result = calculateAdaptiveTagsWithDOM(props.selectedNodes, selectorEl.value, {
      reservedWidth: 64,
      minTagCount: 1,
      maxTagCount: Math.min(props.maxTagCount, props.selectedNodes.length),
    })
    calculatedMaxTagCount.value = result.visibleTagCount
  } catch {
    calculatedMaxTagCount.value = props.maxTagCount
  }
}

let resizeObserver: ResizeObserver | null = null

const disconnectObserver = () => {
  if (resizeObserver) {
    resizeObserver.disconnect()
    resizeObserver = null
  }
}

watch(
  () => [props.autoMaxTagCount, selectorEl.value, props.maxTagCount] as const,
  ([auto, el]) => {
    disconnectObserver()
    if (!auto || !el) {
      calculatedMaxTagCount.value = props.maxTagCount
      return
    }
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        recomputeAdaptiveTags()
      })
      resizeObserver.observe(el)
    }
    recomputeAdaptiveTags()
  },
  { immediate: true },
)

watch(
  () => props.selectedNodes,
  () => {
    if (props.autoMaxTagCount) {
      recomputeAdaptiveTags()
    }
  },
)

onBeforeUnmount(() => {
  disconnectObserver()
})

const effectiveMaxTagCount = computed(() =>
  props.autoMaxTagCount ? calculatedMaxTagCount.value : props.maxTagCount,
)

const visibleTags = computed(() => props.selectedNodes.slice(0, effectiveMaxTagCount.value))
const hiddenTagCount = computed(() =>
  Math.max(0, props.selectedNodes.length - effectiveMaxTagCount.value),
)
</script>

<template>
  <div
    ref="selectorEl"
    :class="[
      'tree-select-selector',
      `tree-select-selector-${size}`,
      {
        'tree-select-selector-disabled': disabled,
        'tree-select-selector-readonly': readonly,
        'tree-select-selector-focused': visible,
      },
    ]"
    :style="style"
    :tabindex="disabled ? -1 : 0"
    @focus="emit('focus', $event)"
    @blur="emit('blur', $event)"
  >
    <div class="tree-select-selection">
      <div v-if="multiple" class="tree-select-selection-multiple">
        <span
          v-for="node in visibleTags"
          :key="node.id"
          :class="['tree-select-tag', { 'tree-select-tag-disabled': disabled || readonly }]"
        >
          <span class="tree-select-tag-content">{{ node.label }}</span>
          <span
            v-if="!disabled && !readonly"
            class="tree-select-tag-close"
            @click.stop="emit('tagRemove', node.id)"
          >
            ×
          </span>
        </span>

        <span v-if="hiddenTagCount > 0" class="tree-select-tag tree-select-tag-more">
          +{{ hiddenTagCount }}
        </span>

        <span v-if="isEmpty" class="tree-select-selection-placeholder">
          {{ placeholder }}
        </span>
      </div>

      <div
        v-else
        :class="[
          'tree-select-selection-content',
          isEmpty ? 'placeholder' : 'selected',
        ]"
      >
        {{ isEmpty ? placeholder : displayLabel }}
      </div>
    </div>

    <div class="tree-select-arrow">
      <span
        v-if="allowClear && !isEmpty && !disabled && !readonly"
        class="tree-select-clear"
        @click.stop="emit('clear')"
      >
        <slot name="clearIcon">✕</slot>
      </span>
      <span
        v-else
        :class="['tree-select-suffix', { 'tree-select-suffix-open': visible }]"
      >
        <slot name="suffixIcon">▼</slot>
      </span>
    </div>
  </div>
</template>
