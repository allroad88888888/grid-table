<script setup lang="ts">
import { VGridList } from '@grid-table-vue/core'
import type { TreeNode } from '../types'

withDefaults(
  defineProps<{
    selectedNodes: TreeNode[]
    title?: string
    emptyText?: string
    maxHeight?: number
  }>(),
  {
    title: '已选',
    emptyText: '暂无选中项',
    maxHeight: 300,
  },
)

const emit = defineEmits<{
  remove: [nodeId: string]
  clear: []
}>()

const calcRowSize = () => 32
</script>

<template>
  <div class="tree-select-selected-panel" :style="{ maxHeight: `${maxHeight}px` }">
    <div class="tree-select-selected-panel-header">
      <span class="tree-select-selected-panel-title">
        {{ title }}
        <span v-if="selectedNodes.length > 0" class="tree-select-selected-panel-count">
          ({{ selectedNodes.length }})
        </span>
      </span>
      <button
        v-if="selectedNodes.length > 0"
        type="button"
        class="tree-select-selected-panel-clear"
        @click.stop="emit('clear')"
      >
        清空
      </button>
    </div>

    <div class="tree-select-selected-panel-content">
      <div v-if="selectedNodes.length === 0" class="tree-select-selected-panel-empty">
        {{ emptyText }}
      </div>

      <!-- 大量已选项（如级联全选数千人）时自动启用虚拟列表，避免卡顿 -->
      <VGridList
        v-else-if="selectedNodes.length > 60"
        :item-count="selectedNodes.length"
        :calc-item-size="calcRowSize"
        :fallback-height="maxHeight - 40"
        :style="{ height: `${maxHeight - 48}px` }"
      >
        <template #default="{ index }">
          <div v-if="selectedNodes[index]" class="tree-select-selected-panel-item">
            <span class="tree-select-selected-panel-item-label">
              {{ selectedNodes[index].label }}
            </span>
            <button
              type="button"
              class="tree-select-selected-panel-item-remove"
              @click.stop="emit('remove', selectedNodes[index].id)"
            >
              ×
            </button>
          </div>
        </template>
      </VGridList>

      <ul v-else class="tree-select-selected-panel-list">
        <li
          v-for="node in selectedNodes"
          :key="node.id"
          class="tree-select-selected-panel-item"
        >
          <span class="tree-select-selected-panel-item-label">{{ node.label }}</span>
          <button
            type="button"
            class="tree-select-selected-panel-item-remove"
            @click.stop="emit('remove', node.id)"
          >
            ×
          </button>
        </li>
      </ul>
    </div>
  </div>
</template>
