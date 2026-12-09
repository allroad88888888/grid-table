<script setup lang="ts">
import GridTableView, {
  type AreaRange,
  type BatchCellChangePayload,
  type CopyResult,
  type FilterState,
  type FocusPosition,
  type MergeCellsItem,
  type SortState,
  type TablePasteApplyResult,
  type TableViewExpose,
} from '@grid-table-vue/view'
import { computed, ref, shallowRef, watch } from 'vue'
import {
  buildFlatOrderRows,
  buildTreeOrderRows,
  ORDER_DEMO_COLUMNS,
  type OrderRecord,
} from './viewPluginsDemoData'

const mode = ref<'plugins' | 'tree'>('plugins')
const enableMerge = ref(true)
const stickyMergeCell = ref(true)
const enableMultiSort = ref(true)
const enableEditPaste = ref(true)

const flatRows = shallowRef<OrderRecord[]>(buildFlatOrderRows(10_000))
const treeRows = shallowRef<OrderRecord[]>(buildTreeOrderRows())

const mergeCellsList = computed<MergeCellsItem[]>(() => {
  if (mode.value !== 'plugins' || !enableMerge.value) return []
  const list: MergeCellsItem[] = []
  for (let r = 0; r < 150; r += 15) {
    list.push({ rowIndex: r, columnIndex: 2, rowSpan: 15, colSpan: 1 })
  }
  return list
})

const tableRef = ref<TableViewExpose<OrderRecord> | null>(null)
const currentArea = shallowRef<AreaRange | null>(null)
const lastCopiedPreview = ref('')
const lastEditSummary = ref('')
const currentSort = shallowRef<SortState>([])
const currentFilterCount = ref(0)
const currentFocus = shallowRef<FocusPosition | null>(null)

watch(mode, () => {
  currentArea.value = null
  currentFocus.value = null
  currentSort.value = []
  currentFilterCount.value = 0
  lastEditSummary.value = ''
  lastCopiedPreview.value = ''
})

const handleDataSourceUpdate = (nextRows: OrderRecord[]) => {
  if (mode.value === 'tree') treeRows.value = nextRows
  else flatRows.value = nextRows
}

const handleBatchCellChange = (payload: BatchCellChangePayload<OrderRecord>) => {
  lastEditSummary.value = `${payload.source.toUpperCase()} 更新了 ${payload.changes.length} 格`
}

const handlePaste = (res: TablePasteApplyResult<OrderRecord>) => {
  lastEditSummary.value = res.limited
    ? `粘贴范围过大（${res.cellCount ?? 0} 格），已拦截`
    : `粘贴写入 ${res.appliedCount} 格（跳过 ${res.skippedCount} 格）`
}

const handleCopy = (res: CopyResult) => {
  if (res.limited) {
    lastCopiedPreview.value = `选区过大（${res.cellCount} 格），已拦截复制`
    return
  }
  const preview = res.text.split('\n').slice(0, 2).join(' ⏎ ')
  lastCopiedPreview.value = `已复制 ${res.cellCount} 格 TSV：${preview}`
}

const handleFilterChange = (state: FilterState) => {
  currentFilterCount.value = state.size
}

const triggerCopy = async () => {
  await tableRef.value?.copySelectedArea()
}
</script>

<template>
  <div class="view-demo-shell">
    <div class="demo-toolbar">
      <div class="toolbar-group">
        <button
          type="button"
          :class="['tool-btn', { active: mode === 'plugins' }]"
          @click="mode = 'plugins'"
        >
          🚀 10,000 行全插件表（选区 / 复制 / 编辑 / 粘贴 / 合并 / 筛选）
        </button>
        <button
          type="button"
          :class="['tool-btn', { active: mode === 'tree' }]"
          @click="mode = 'tree'"
        >
          🌳 树形表格模式
        </button>
      </div>

      <div class="toolbar-group">
        <label v-if="mode === 'plugins'" class="tool-check">
          <input v-model="enableMerge" type="checkbox" />
          15 行超长合并 Overlay
        </label>
        <label v-if="mode === 'plugins' && enableMerge" class="tool-check">
          <input v-model="stickyMergeCell" type="checkbox" />
          Sticky 粘性合并
        </label>
        <label class="tool-check">
          <input v-model="enableMultiSort" type="checkbox" />
          多列排序
        </label>
        <label class="tool-check">
          <input v-model="enableEditPaste" type="checkbox" />
          双击编辑 &amp; 粘贴
        </label>
        <button type="button" class="tool-btn" @click="tableRef?.undo()">↩ 撤销</button>
        <button type="button" class="tool-btn" @click="tableRef?.redo()">↪ 重做</button>
        <button type="button" class="tool-btn" @click="triggerCopy">📋 复制选区 TSV</button>
        <button type="button" class="tool-btn" @click="tableRef?.autoColumnsSize()">↔ 自适应列宽</button>
        <button type="button" class="tool-btn" @click="tableRef?.clearSort()">清空排序</button>
        <button type="button" class="tool-btn" @click="tableRef?.clearFilter()">清空筛选</button>
        <button type="button" class="tool-btn" @click="tableRef?.showAllHiddenColumns()">恢复隐藏列</button>
        <template v-if="mode === 'tree'">
          <button type="button" class="tool-btn" @click="tableRef?.expandAllRows()">全部展开</button>
          <button type="button" class="tool-btn" @click="tableRef?.collapseAllRows()">全部收起</button>
        </template>
      </div>
    </div>

    <div class="demo-status-bar">
      <span>
        选区：
        <strong v-if="currentArea">
          R{{ currentArea.rowStartIndex + 1 }}C{{ currentArea.columnStartIndex + 1 }} ~ R{{
            currentArea.rowEndIndex + 1
          }}C{{ currentArea.columnEndIndex + 1 }}
        </strong>
        <span v-else>未选中（拖选单元格 / 点击表头选整列 / Shift+方向键扩选）</span>
      </span>
      <span>
        焦点：
        <strong>
          {{ currentFocus ? `${currentFocus.region}[${currentFocus.rowIndex},${currentFocus.columnIndex}]` : '-' }}
        </strong>
      </span>
      <span>排序列：<strong>{{ currentSort.length }}</strong></span>
      <span>筛选列：<strong>{{ currentFilterCount }}</strong></span>
      <span v-if="lastEditSummary" class="copy-hint">{{ lastEditSummary }}</span>
      <span v-if="lastCopiedPreview" class="copy-hint">{{ lastCopiedPreview }}</span>
    </div>

    <div class="demo-table-stage">
      <GridTableView
        :key="mode"
        ref="tableRef"
        :columns="ORDER_DEMO_COLUMNS"
        :data-source="mode === 'tree' ? treeRows : flatRows"
        :tree-config="mode === 'tree' ? { defaultExpandLevel: 1 } : undefined"
        :merge-cells="mergeCellsList"
        :sticky-merge-cell="stickyMergeCell"
        :sort="{ enableMultiSort }"
        :enable-edit="enableEditPaste"
        :enable-paste="enableEditPaste"
        enable-row-number
        enable-select-area
        enable-copy
        enable-keyboard
        enable-head-context-menu
        zebra
        :row-selection="{}"
        @update:data-source="handleDataSourceUpdate"
        @batch-cell-change="handleBatchCellChange"
        @paste="handlePaste"
        @area-change="(a) => (currentArea = a)"
        @copy="handleCopy"
        @sort-change="(s) => (currentSort = s)"
        @filter-change="handleFilterChange"
        @focus-change="(p) => (currentFocus = p)"
      />
    </div>
  </div>
</template>

<style scoped>
.view-demo-shell {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 100%;
  min-height: 0;
}

.demo-toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  padding: 8px 12px;
  background: #ffffff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
}

.toolbar-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.tool-btn {
  padding: 5px 10px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #ffffff;
  color: #334155;
  font-size: 12px;
  cursor: pointer;
}

.tool-btn.active {
  background: #2563eb;
  border-color: #2563eb;
  color: #ffffff;
  font-weight: 600;
}

.tool-check {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #334155;
  cursor: pointer;
}

.demo-status-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  align-items: center;
  padding: 6px 12px;
  background: #eff6ff;
  border: 1px solid #bfdbfe;
  border-radius: 6px;
  font-size: 12px;
  color: #1e3a8a;
}

.copy-hint {
  color: #047857;
  font-weight: 500;
}

.demo-table-stage {
  flex: 1;
  min-height: 0;
}
</style>
