<script setup lang="ts" generic="RecordType extends Record<string, any> = Record<string, any>">
import { computed, defineComponent, markRaw, type PropType } from 'vue'
import CellInlineEditor from '../plugins/edit/CellInlineEditor.vue'
import type { EditMoveDirection, EditingCell } from '../plugins/edit/types'
import type { FlattenedTreeRow } from '../plugins/tree/types'
import type { ResolvedViewLeafColumn, ViewRowSelectionConfig } from '../types'
import { readCellValue } from '../utils/columns'

const VNodeSlot = defineComponent({
  name: 'VNodeSlot',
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
  record: RecordType
  column: ResolvedViewLeafColumn<RecordType>
  rowIndex: number
  columnIndex: number
  rowNumberStartIndex: number
  rowSelection?: ViewRowSelectionConfig<RecordType>
  isRowSelected: boolean
  isTreeMode: boolean
  treeIndentSize: number
  treeMeta?: FlattenedTreeRow<RecordType>
  isTreeRowCollapsed: boolean
  isEditing?: boolean
  editingCell?: EditingCell | null
  editDraft?: unknown
  editVersion?: number
  onUpdateDraft?: (value: unknown) => void
  onCommitEdit?: (overrideValue?: unknown, moveDirection?: EditMoveDirection) => boolean
  onCancelEdit?: () => void
  onToggleRowSelection: (record: RecordType, rowIndex: number) => void
  onToggleRowExpand: (record: RecordType, rowIndex: number) => void
}>()

const cellValue = computed(() => {
  void props.editVersion
  if (props.column.internalType) return undefined
  return readCellValue(props.record, props.column.dataIndex ?? props.column.key)
})

const customComponent = computed(() =>
  props.column.renderComponent ? markRaw(props.column.renderComponent) : null,
)

const customEditorComponent = computed(() =>
  props.column.editorComponent ? markRaw(props.column.editorComponent) : null,
)

const handleUpdateDraft = (val: unknown) => {
  props.onUpdateDraft?.(val)
}

const handleCommitEdit = (overrideValue?: unknown, moveDirection?: EditMoveDirection): boolean => {
  return props.onCommitEdit?.(overrideValue, moveDirection) ?? false
}

const handleCancelEdit = () => {
  props.onCancelEdit?.()
}
</script>

<template>
  <!-- 行复选框 / 单选框 -->
  <input
    v-if="column.internalType === 'row-selection'"
    :type="rowSelection?.type === 'radio' ? 'radio' : 'checkbox'"
    class="gtv-checkbox"
    :checked="isRowSelected"
    :disabled="rowSelection?.getCheckboxProps?.(record)?.disabled"
    @mousedown.stop
    @click.stop="onToggleRowSelection(record, rowIndex)"
  />

  <!-- 序号列 -->
  <span v-else-if="column.internalType === 'row-number'" class="gtv-row-number-text">
    {{ rowNumberStartIndex + rowIndex }}
  </span>

  <template v-else>
    <!-- 树形表缩进与展开按钮 -->
    <template v-if="isTreeMode && column.enabledExpand">
      <span
        class="gtv-tree-indent"
        :style="{ width: `${(treeMeta?.level ?? 0) * treeIndentSize}px` }"
      />
      <button
        v-if="treeMeta?.hasChildren"
        type="button"
        class="gtv-tree-toggle-btn"
        :aria-expanded="!isTreeRowCollapsed"
        @mousedown.stop
        @click.stop="onToggleRowExpand(record, rowIndex)"
      >
        {{ isTreeRowCollapsed ? '▸' : '▾' }}
      </button>
      <span v-else class="gtv-tree-toggle-spacer" />
    </template>

    <!-- 行内编辑器（优先级：列 editorSlotName -> 通用 #editor -> column.editorComponent -> 内置 CellInlineEditor） -->
    <template v-if="isEditing">
      <slot
        v-if="column.editorSlotName && $slots[column.editorSlotName]"
        :name="column.editorSlotName"
        :value="editDraft"
        :model-value="editDraft"
        :draft="editDraft"
        :original-value="editingCell?.originalValue ?? cellValue"
        :record="record"
        :column="column"
        :row-index="rowIndex"
        :column-index="columnIndex"
        :error="editingCell?.error"
        :select-all="editingCell?.selectAll ?? true"
        :update-draft="handleUpdateDraft"
        :commit="handleCommitEdit"
        :cancel="handleCancelEdit"
      />
      <slot
        v-else-if="$slots.editor"
        name="editor"
        :value="editDraft"
        :model-value="editDraft"
        :draft="editDraft"
        :original-value="editingCell?.originalValue ?? cellValue"
        :record="record"
        :column="column"
        :row-index="rowIndex"
        :column-index="columnIndex"
        :error="editingCell?.error"
        :select-all="editingCell?.selectAll ?? true"
        :update-draft="handleUpdateDraft"
        :commit="handleCommitEdit"
        :cancel="handleCancelEdit"
      />
      <component
        :is="customEditorComponent"
        v-else-if="customEditorComponent"
        :value="editDraft"
        :model-value="editDraft"
        :draft="editDraft"
        :original-value="editingCell?.originalValue ?? cellValue"
        :record="record"
        :column="column"
        :row-index="rowIndex"
        :column-index="columnIndex"
        :error="editingCell?.error"
        :select-all="editingCell?.selectAll ?? true"
        :update-draft="handleUpdateDraft"
        :commit="handleCommitEdit"
        :cancel="handleCancelEdit"
      />
      <CellInlineEditor
        v-else
        :model-value="editDraft"
        :select-all="editingCell?.selectAll ?? true"
        :error="editingCell?.error"
        :align="column.align"
        :on-update-draft="handleUpdateDraft"
        :on-commit="handleCommitEdit"
        :on-cancel="handleCancelEdit"
      />
    </template>

    <!-- 具名插槽 -->
    <slot
      v-else-if="column.slotName && $slots[column.slotName]"
      :name="column.slotName"
      :record="record"
      :value="cellValue"
      :column="column"
      :row-index="rowIndex"
      :column-index="columnIndex"
    />

    <!-- 自定义组件 -->
    <component
      :is="customComponent"
      v-else-if="customComponent"
      :value="cellValue"
      :record="record"
      :column="column"
      :row-index="rowIndex"
      :column-index="columnIndex"
    />

    <!-- 自定义 render 函数 -->
    <VNodeSlot
      v-else-if="column.render"
      :render="
        () =>
          column.render!({
            value: cellValue,
            record,
            rowIndex,
            columnIndex,
            column,
          })
      "
    />

    <!-- 通用 #bodyCell 插槽 -->
    <slot
      v-else-if="$slots.bodyCell"
      name="bodyCell"
      :record="record"
      :value="cellValue"
      :column="column"
      :row-index="rowIndex"
      :column-index="columnIndex"
    />

    <!-- 默认纯文本 -->
    <span v-else :class="{ 'gtv-cell-ellipsis': column.ellipsis !== false }">
      {{ cellValue ?? '' }}
    </span>
  </template>
</template>
