<script setup lang="ts">
withDefaults(
  defineProps<{
    visible?: boolean
    confirmText?: string
    cancelText?: string
    selectedCount?: number
  }>(),
  {
    visible: true,
    confirmText: '确定',
    cancelText: '取消',
  },
)

const emit = defineEmits<{
  confirm: []
  cancel: []
}>()
</script>

<template>
  <div v-if="visible" class="tree-select-dropdown-footer">
    <slot>
      <span v-if="selectedCount !== undefined" class="tree-select-dropdown-footer-summary">
        已选 {{ selectedCount }} 项
      </span>
      <div class="tree-select-dropdown-footer-buttons">
        <button
          type="button"
          class="tree-select-dropdown-footer-button tree-select-dropdown-footer-cancel"
          @click="emit('cancel')"
        >
          {{ cancelText }}
        </button>
        <button
          type="button"
          class="tree-select-dropdown-footer-button tree-select-dropdown-footer-confirm"
          @click="emit('confirm')"
        >
          {{ confirmText }}
        </button>
      </div>
    </slot>
  </div>
</template>
