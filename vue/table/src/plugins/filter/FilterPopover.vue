<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import type { TableLocale } from '../../types'
import type {
  FilterOption,
  FilterValue,
  NumberFilterOperator,
  TextFilterOperator,
} from './types'

export interface ActiveFilterPopover {
  columnKey: string
  columnTitle: string
  filterType: 'text' | 'number' | 'select'
  options?: FilterOption[]
  x: number
  y: number
  maxHeight?: number
}

const props = defineProps<{
  popover: ActiveFilterPopover | null
  currentValue?: FilterValue
  locale: TableLocale
}>()

const emit = defineEmits<{
  apply: [columnKey: string, value: FilterValue | null]
  close: []
}>()

const textOp = ref<TextFilterOperator>('contains')
const textVal = ref('')

const numOp = ref<NumberFilterOperator>('gte')
const numVal = ref('')
const numMaxVal = ref('')

const selectedValues = ref<unknown[]>([])

watch(
  () => [props.popover, props.currentValue] as const,
  ([pop, cur]) => {
    if (!pop) return
    if (pop.filterType === 'text') {
      if (cur && cur.type === 'text') {
        textOp.value = cur.operator
        textVal.value = cur.value
      } else {
        textOp.value = 'contains'
        textVal.value = ''
      }
    } else if (pop.filterType === 'number') {
      if (cur && cur.type === 'number') {
        numOp.value = cur.operator
        if (Array.isArray(cur.value)) {
          numVal.value = String(cur.value[0] ?? '')
          numMaxVal.value = String(cur.value[1] ?? '')
        } else {
          numVal.value = String(cur.value ?? '')
          numMaxVal.value = ''
        }
      } else {
        numOp.value = 'gte'
        numVal.value = ''
        numMaxVal.value = ''
      }
    } else if (pop.filterType === 'select') {
      selectedValues.value = cur && cur.type === 'select' ? [...cur.value] : []
    }
  },
  { immediate: true },
)

const onGlobalPointerDown = (event: MouseEvent) => {
  const target = event.target as HTMLElement | null
  if (target?.closest('.gtv-filter-popover') || target?.closest('.gtv-filter-trigger')) return
  emit('close')
}

const detach = () => {
  if (typeof document === 'undefined') return
  document.removeEventListener('mousedown', onGlobalPointerDown)
}

watch(
  () => props.popover,
  (val) => {
    detach()
    if (val && typeof document !== 'undefined') {
      document.addEventListener('mousedown', onGlobalPointerDown)
    }
  },
  { immediate: true },
)

onBeforeUnmount(detach)

const toggleSelectOption = (val: unknown) => {
  const idx = selectedValues.value.indexOf(val)
  if (idx >= 0) {
    selectedValues.value.splice(idx, 1)
  } else {
    selectedValues.value.push(val)
  }
}

const handleApply = () => {
  const pop = props.popover
  if (!pop) return

  if (pop.filterType === 'text') {
    const trimmed = textVal.value.trim()
    emit(
      'apply',
      pop.columnKey,
      trimmed ? { type: 'text', operator: textOp.value, value: trimmed } : null,
    )
  } else if (pop.filterType === 'number') {
    if (numOp.value === 'between') {
      const a = Number(numVal.value)
      const b = Number(numMaxVal.value)
      if (numVal.value !== '' && numMaxVal.value !== '' && !Number.isNaN(a) && !Number.isNaN(b)) {
        emit('apply', pop.columnKey, { type: 'number', operator: 'between', value: [a, b] })
      } else {
        emit('apply', pop.columnKey, null)
      }
    } else {
      const n = Number(numVal.value)
      if (numVal.value !== '' && !Number.isNaN(n)) {
        emit('apply', pop.columnKey, { type: 'number', operator: numOp.value, value: n })
      } else {
        emit('apply', pop.columnKey, null)
      }
    }
  } else {
    emit(
      'apply',
      pop.columnKey,
      selectedValues.value.length > 0
        ? { type: 'select', operator: 'include', value: [...selectedValues.value] }
        : null,
    )
  }
  emit('close')
}

const handleReset = () => {
  if (!props.popover) return
  emit('apply', props.popover.columnKey, null)
  emit('close')
}
</script>

<template>
  <div
    v-if="popover"
    class="gtv-filter-popover"
    :style="{
      left: `${popover.x}px`,
      top: `${popover.y}px`,
      maxHeight: popover.maxHeight ? `${popover.maxHeight}px` : undefined,
    }"
    @click.stop
    @mousedown.stop
  >
    <div class="gtv-filter-popover-title">{{ popover.columnTitle }}</div>

    <!-- 文本筛选 -->
    <div v-if="popover.filterType === 'text'" class="gtv-filter-body">
      <select v-model="textOp" class="gtv-filter-select">
        <option value="contains">包含</option>
        <option value="equals">等于</option>
        <option value="startsWith">开头是</option>
        <option value="endsWith">结尾是</option>
      </select>
      <input
        v-model="textVal"
        type="text"
        class="gtv-filter-input"
        :placeholder="locale.filterPlaceholder"
        @keydown.enter.prevent="handleApply"
      />
    </div>

    <!-- 数值筛选 -->
    <div v-else-if="popover.filterType === 'number'" class="gtv-filter-body">
      <select v-model="numOp" class="gtv-filter-select">
        <option value="gte">≥ 大于等于</option>
        <option value="gt">&gt; 大于</option>
        <option value="lte">≤ 小于等于</option>
        <option value="lt">&lt; 小于</option>
        <option value="eq">= 等于</option>
        <option value="ne">≠ 不等于</option>
        <option value="between">区间 [min, max]</option>
      </select>
      <div v-if="numOp === 'between'" class="gtv-filter-range">
        <input
          v-model="numVal"
          type="number"
          class="gtv-filter-input"
          placeholder="最小值"
          @keydown.enter.prevent="handleApply"
        />
        <span>~</span>
        <input
          v-model="numMaxVal"
          type="number"
          class="gtv-filter-input"
          placeholder="最大值"
          @keydown.enter.prevent="handleApply"
        />
      </div>
      <input
        v-else
        v-model="numVal"
        type="number"
        class="gtv-filter-input"
        :placeholder="locale.filterPlaceholder"
        @keydown.enter.prevent="handleApply"
      />
    </div>

    <!-- 多选枚举筛选 -->
    <div v-else class="gtv-filter-options">
      <div v-if="!popover.options || popover.options.length === 0" class="gtv-filter-empty">
        暂无可选项
      </div>
      <label
        v-for="opt in popover.options ?? []"
        :key="String(opt.value)"
        class="gtv-filter-option-row"
      >
        <input
          type="checkbox"
          :checked="selectedValues.includes(opt.value)"
          @change="toggleSelectOption(opt.value)"
        />
        <span>{{ opt.label }}</span>
      </label>
    </div>

    <div class="gtv-filter-actions">
      <button type="button" class="gtv-filter-btn-reset" @click="handleReset">
        {{ locale.filterReset }}
      </button>
      <button type="button" class="gtv-filter-btn-apply" @click="handleApply">
        {{ locale.filterConfirm }}
      </button>
    </div>
  </div>
</template>
