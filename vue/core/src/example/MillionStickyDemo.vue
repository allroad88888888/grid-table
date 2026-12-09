<script setup lang="ts">
import type { CSSProperties } from 'vue'
import { computed, provide, ref } from 'vue'
import { atom, createStore, StoreKey, useAtom } from '@einfach/vue'
import VGridTable from '../Grid/VGridTable.vue'
import type { VGridTableExpose } from '../Grid/type'

/**
 * 使用 @einfach/vue 管理选中单元格状态：点击时仅被变更的两个格子触发 v-memo 更新
 */
const demoStore = createStore()
provide(StoreKey, demoStore)
const selectedCellAtom = atom<string | null>('0:1')
const [selectedCell, setSelectedCell] = useAtom(selectedCellAtom, { store: demoStore })

const rowCount = ref(1000)
const colCount = ref(1000)
const variableSize = ref(false)
const loading = ref(false)
const jumpRow = ref(500)
const jumpCol = ref(50)

const tableRef = ref<VGridTableExpose | null>(null)

// 左固定第 0、1 列，右固定最后 1 列
const stickyCols = computed(() => {
  const total = colCount.value
  if (total < 4) return []
  return [0, 1, total - 1]
})

const calcRowSize = (index: number) => {
  if (!variableSize.value) return 34
  return 30 + (index % 4) * 8
}

const calcColSize = (index: number) => {
  if (index === 0) return 90
  if (index === 1) return 130
  if (index === colCount.value - 1) return 120
  return variableSize.value ? 100 + (index % 3) * 20 : 110
}

const getStickyExtraStyle = (colIndex: number, isHeader: boolean): CSSProperties | undefined => {
  if (colIndex === 0) {
    return {
      position: 'sticky',
      left: '0px',
      zIndex: isHeader ? 6 : 2,
    }
  }
  if (colIndex === 1) {
    return {
      position: 'sticky',
      left: '90px',
      zIndex: isHeader ? 6 : 2,
    }
  }
  if (colIndex === colCount.value - 1 && colCount.value >= 4) {
    return {
      position: 'sticky',
      right: '0px',
      zIndex: isHeader ? 6 : 2,
    }
  }
  return undefined
}

const getHeaderClass = (_r: number, c: number) => {
  if (c === 1) return 'demo-sticky-shadow-right'
  if (c === colCount.value - 1 && colCount.value >= 4) return 'demo-sticky-shadow-left'
  return undefined
}

const getCellClass = (r: number, c: number) => {
  const classes: string[] = [r % 2 === 0 ? 'demo-row-odd' : 'demo-row-even']
  if (c === 1) classes.push('demo-sticky-shadow-right')
  if (c === colCount.value - 1 && colCount.value >= 4) classes.push('demo-sticky-shadow-left')
  if (selectedCell.value === `${r}:${c}`) classes.push('demo-cell-selected')
  return classes.join(' ')
}

const getHeaderText = (_r: number, c: number) => {
  if (c === 0) return '# 序号 (左固)'
  if (c === 1) return '主键 ID (左固)'
  if (c === colCount.value - 1 && colCount.value >= 4) return '操作 (右固)'
  return `字段 C${c}`
}

const getCellText = (r: number, c: number) => {
  if (c === 0) return r + 1
  if (c === 1) return `ROW-${String(r).padStart(6, '0')}`
  if (c === colCount.value - 1 && colCount.value >= 4) return '详情'
  return `R${r} · C${c}`
}

const cellMemoKey = (r: number, c: number) => selectedCell.value === `${r}:${c}`

const onCellClick = ({ rowIndex, columnIndex }: { rowIndex: number; columnIndex: number }) => {
  setSelectedCell(`${rowIndex}:${columnIndex}`)
}

const applyPreset = (rows: number, cols: number) => {
  rowCount.value = rows
  colCount.value = cols
}

const handleJump = () => {
  tableRef.value?.scrollTo({
    rowIndex: Math.min(rowCount.value - 1, Math.max(0, jumpRow.value)),
    columnIndex: Math.min(colCount.value - 1, Math.max(0, jumpCol.value)),
    logicalPosition: 'center',
    behavior: 'smooth',
  })
}
</script>

<template>
  <div class="demo-page">
    <header class="demo-toolbar">
      <div class="demo-title">
        <strong>@grid-table-vue/core + @einfach/vue</strong>
        <span class="demo-badge">
          {{ (rowCount * colCount).toLocaleString() }} 单元格 ({{ rowCount.toLocaleString() }} ×
          {{ colCount.toLocaleString() }})
        </span>
        <span class="demo-selected">当前选中 Atom: {{ selectedCell ?? '无' }}</span>
      </div>

      <div class="demo-actions">
        <button type="button" @click="applyPreset(1000, 1000)">100万格 (1k × 1k)</button>
        <button type="button" @click="applyPreset(100000, 50)">500万格 (100k × 50)</button>
        <button type="button" @click="applyPreset(0, 20)">空状态</button>
        <label class="demo-toggle">
          <input v-model="variableSize" type="checkbox" />
          可变行高/列宽
        </label>
        <label class="demo-toggle">
          <input v-model="loading" type="checkbox" />
          Loading
        </label>
        <span class="demo-jump">
          跳至 R<input v-model.number="jumpRow" type="number" min="0" /> C<input
            v-model.number="jumpCol"
            type="number"
            min="0"
          />
          <button type="button" @click="handleJump">定位</button>
        </span>
      </div>
    </header>

    <div class="demo-table-wrap">
      <VGridTable
        ref="tableRef"
        :row-count="rowCount"
        :column-count="colCount"
        :row-calc-size="calcRowSize"
        :column-calc-size="calcColSize"
        :column-stay-index-list="stickyCols"
        :size-version="variableSize ? 1 : 0"
        :loading="loading"
        :get-header-text="getHeaderText"
        :get-cell-text="getCellText"
        :get-header-extra-style="(_r, c) => getStickyExtraStyle(c, true)"
        :get-cell-extra-style="(_r, c) => getStickyExtraStyle(c, false)"
        :get-header-class="getHeaderClass"
        :get-cell-class="getCellClass"
        :cell-memo-key="cellMemoKey"
        @cell-click="onCellClick"
      />
    </div>
  </div>
</template>

<style scoped>
.demo-page {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  gap: 12px;
  box-sizing: border-box;
}

.demo-toolbar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
}

.demo-title {
  display: flex;
  align-items: center;
  gap: 12px;
  font-size: 14px;
}

.demo-badge {
  background: #eff6ff;
  color: #1d4ed8;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}

.demo-selected {
  color: #475569;
  font-size: 12px;
}

.demo-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}

.demo-actions button {
  padding: 5px 10px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  background: #fff;
  cursor: pointer;
}

.demo-actions button:hover {
  background: #f1f5f9;
}

.demo-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  cursor: pointer;
}

.demo-jump {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.demo-jump input {
  width: 64px;
  padding: 4px 6px;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
}

.demo-table-wrap {
  flex: 1;
  min-height: 0;
  background: #fff;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  overflow: hidden;
}

:deep(.v-grid-thead-cell) {
  background: #f1f5f9;
  color: #0f172a;
  font-weight: 600;
  font-size: 13px;
  padding: 0 10px;
  border-right: 1px solid #cbd5e1;
  border-bottom: 1px solid #cbd5e1;
}

:deep(.v-grid-tbody-cell) {
  font-size: 12px;
  color: #334155;
  padding: 0 10px;
  border-right: 1px solid #e2e8f0;
  border-bottom: 1px solid #e2e8f0;
  cursor: default;
  user-select: none;
}

:deep(.demo-row-odd) {
  background: #ffffff;
}

:deep(.demo-row-even) {
  background: #f8fafc;
}

:deep(.demo-sticky-shadow-right) {
  box-shadow: 3px 0 6px -2px rgba(15, 23, 42, 0.12);
}

:deep(.demo-sticky-shadow-left) {
  box-shadow: -3px 0 6px -2px rgba(15, 23, 42, 0.12);
}

:deep(.demo-cell-selected) {
  background: #dbeafe !important;
  outline: 2px solid #2563eb;
  outline-offset: -2px;
  z-index: 3;
}
</style>
