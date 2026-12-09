<script setup lang="ts">
import type { CSSProperties } from 'vue'
import { computed, onBeforeUnmount, ref, useSlots, watch } from 'vue'
import { useAutoSizer } from '../AutoSizer/useAutoSizer'
import { buildCumulativeSizeList, useVScroll } from '../Basic/useVScroll'
import { buildCompactedGridTracks } from '../utils/compactedTracks'
import { computeAxisScrollOffset } from './hooks/scrollTo'
import type { ScrollToOptions } from './type'

const props = withDefaults(
  defineProps<{
    rowCount: number
    columnCount: number
    rowCalcSize: (index: number) => number
    columnCalcSize: (index: number) => number
    theadRowCount?: number
    theadRowCalcSize?: (index: number) => number
    overRowCount?: number
    overColumnCount?: number
    rowStayIndexList?: readonly number[]
    columnStayIndexList?: readonly number[]
    sizeVersion?: number
    /**
     * 按轴独立失效版本号（优先于 sizeVersion，避免改列宽触发全量行高重算）
     */
    rowSizeVersion?: number
    columnSizeVersion?: number
    speedThreshold?: number
    idleDelay?: number
    enableSpeedDelay?: boolean
    loading?: boolean
    theadClassName?: string
    /**
     * 纯文本快速渲染器（未传 #bodyCell 插槽时启用零插槽极速路径）
     */
    getCellText?: (rowIndex: number, columnIndex: number) => string | number
    getHeaderText?: (rowIndex: number, columnIndex: number) => string | number
    /**
     * 单元格附加样式与类名钩子（用于 sticky 偏移、斑马纹、行高亮等）
     */
    getCellExtraStyle?: (rowIndex: number, columnIndex: number) => CSSProperties | undefined
    getHeaderExtraStyle?: (rowIndex: number, columnIndex: number) => CSSProperties | undefined
    getCellClass?: (rowIndex: number, columnIndex: number) => string | undefined
    getHeaderClass?: (rowIndex: number, columnIndex: number) => string | undefined
    /**
     * 内部内容区 v-memo 依赖键：滚动时外层仅更新 gridRow/gridColumn 轨道号，
     * 内层插槽内容只要 cellMemoKey 未变即完全跳过插槽执行与 DOM diff！
     */
    cellMemoKey?: (rowIndex: number, columnIndex: number) => unknown
    tableRole?: 'table' | 'grid'
    ariaLabel?: string
    ariaRowcount?: number
    ariaColcount?: number
    ariaActivedescendant?: string
  }>(),
  {
    theadRowCount: 1,
    theadRowCalcSize: () => 38,
    overRowCount: 10,
    overColumnCount: 5,
    enableSpeedDelay: false,
    loading: false,
  },
)

const emit = defineEmits<{
  resize: [size: { width: number; height: number }]
  scroll: [
    payload: {
      scrollTop: number
      scrollLeft: number
      clientWidth: number
      scrollWidth: number
    },
  ]
  cellClick: [payload: { rowIndex: number; columnIndex: number; event: MouseEvent }]
  headerClick: [payload: { rowIndex: number; columnIndex: number; event: MouseEvent }]
}>()

const slots = useSlots()
const gridEl = ref<HTMLDivElement | null>(null)
const { width, height } = useAutoSizer(gridEl)

watch([width, height], ([w, h]) => {
  emit('resize', { width: w, height: h })
})

const theadInfo = computed(() => {
  void (props.rowSizeVersion ?? props.sizeVersion ?? 0)
  return buildCumulativeSizeList(props.theadRowCount, props.theadRowCalcSize)
})

const theadHeight = computed(() => theadInfo.value.totalLength)
const theadSizeList = computed(() => theadInfo.value.sizeList)

const tbodyViewportHeight = computed(() => Math.max(0, height.value - theadHeight.value))

const yScroll = useVScroll({
  itemCount: () => props.rowCount,
  viewportLength: tbodyViewportHeight,
  calcItemSize: (index) => props.rowCalcSize(index),
  sizeVersion: () => props.rowSizeVersion ?? props.sizeVersion ?? 0,
  overscanCount: () => props.overRowCount,
  direction: 'row',
  stayIndexList: () => props.rowStayIndexList,
  speedThreshold: () => props.speedThreshold,
  idleDelay: () => props.idleDelay,
  enableSpeedDelay: props.enableSpeedDelay,
})

const xScroll = useVScroll({
  itemCount: () => props.columnCount,
  viewportLength: width,
  calcItemSize: (index) => props.columnCalcSize(index),
  sizeVersion: () => props.columnSizeVersion ?? props.sizeVersion ?? 0,
  overscanCount: () => props.overColumnCount,
  direction: 'column',
  stayIndexList: () => props.columnStayIndexList,
  speedThreshold: () => props.speedThreshold,
  idleDelay: () => props.idleDelay,
  enableSpeedDelay: props.enableSpeedDelay,
})

const handleNativeScroll = (event: Event) => {
  xScroll.onScroll(event)
  yScroll.onScroll(event)
  const el = event.currentTarget as HTMLElement | null
  if (el) {
    emit('scroll', {
      scrollTop: el.scrollTop,
      scrollLeft: el.scrollLeft,
      clientWidth: el.clientWidth,
      scrollWidth: el.scrollWidth,
    })
  }
}

watch(
  gridEl,
  (el, prevEl) => {
    prevEl?.removeEventListener('scroll', handleNativeScroll)
    el?.addEventListener('scroll', handleNativeScroll, { passive: true })
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  gridEl.value?.removeEventListener('scroll', handleNativeScroll)
})

const theadRowIndexList = computed(() =>
  Array.from({ length: props.theadRowCount }, (_, index) => index),
)

/**
 * 稀疏压缩轨道：thead 与 tbody 共用完全一致的列轨道模板，百万行也仅生成数十条轨道
 */
const compactedCols = computed(() =>
  buildCompactedGridTracks(
    xScroll.showIndexList.value,
    xScroll.sizeList.value,
    xScroll.totalLength.value,
  ),
)

const compactedHeadRows = computed(() =>
  buildCompactedGridTracks(theadRowIndexList.value, theadSizeList.value, theadHeight.value),
)

const compactedBodyRows = computed(() =>
  buildCompactedGridTracks(
    yScroll.showIndexList.value,
    yScroll.sizeList.value,
    yScroll.totalLength.value,
  ),
)

const getTheadCellStyle = (rowIndex: number, columnIndex: number): CSSProperties => {
  const colLine = compactedCols.value.lineStartMap.get(columnIndex) ?? 1
  const rowLine = compactedHeadRows.value.lineStartMap.get(rowIndex) ?? 1
  const baseStyle: CSSProperties = {
    gridColumnStart: colLine,
    gridColumnEnd: colLine + 1,
    gridRowStart: rowLine,
    gridRowEnd: rowLine + 1,
  }
  const extra = props.getHeaderExtraStyle?.(rowIndex, columnIndex)
  return extra ? { ...baseStyle, ...extra } : baseStyle
}

const getTheadSpanCellStyle = (
  rowStart: number,
  rowSpan: number,
  colStart: number,
  colSpan: number,
): CSSProperties => {
  const colStartLine = compactedCols.value.lineStartMap.get(colStart) ?? 1
  const colEndIdx = Math.max(colStart, colStart + colSpan - 1)
  const colEndLine = (compactedCols.value.lineStartMap.get(colEndIdx) ?? colStartLine) + 1
  const rowStartLine = compactedHeadRows.value.lineStartMap.get(rowStart) ?? 1
  const rowEndIdx = Math.max(rowStart, rowStart + rowSpan - 1)
  const rowEndLine = (compactedHeadRows.value.lineStartMap.get(rowEndIdx) ?? rowStartLine) + 1
  return {
    gridColumnStart: colStartLine,
    gridColumnEnd: colEndLine,
    gridRowStart: rowStartLine,
    gridRowEnd: rowEndLine,
  }
}

const getTbodyCellStyle = (rowIndex: number, columnIndex: number): CSSProperties => {
  const colLine = compactedCols.value.lineStartMap.get(columnIndex) ?? 1
  const rowLine = compactedBodyRows.value.lineStartMap.get(rowIndex) ?? 1
  const baseStyle: CSSProperties = {
    gridColumnStart: colLine,
    gridColumnEnd: colLine + 1,
    gridRowStart: rowLine,
    gridRowEnd: rowLine + 1,
  }
  const extra = props.getCellExtraStyle?.(rowIndex, columnIndex)
  return extra ? { ...baseStyle, ...extra } : baseStyle
}

const theadGridStyle = computed<CSSProperties>(() => ({
  display: 'grid',
  position: 'sticky',
  top: '0px',
  zIndex: 5,
  width: `${xScroll.totalLength.value}px`,
  height: `${theadHeight.value}px`,
  gridTemplateRows: compactedHeadRows.value.template,
  gridTemplateColumns: compactedCols.value.template,
}))

const tbodyGridStyle = computed<CSSProperties>(() => ({
  display: 'grid',
  width: `${xScroll.totalLength.value}px`,
  height: `${yScroll.totalLength.value}px`,
  gridTemplateRows: compactedBodyRows.value.template,
  gridTemplateColumns: compactedCols.value.template,
}))

const handleDelegatedClick = (event: MouseEvent) => {
  const el = event.target as HTMLElement | null
  const bodyCell = el?.closest<HTMLElement>('[data-vgrid-cell]')
  if (bodyCell) {
    const r = Number(bodyCell.dataset.rowIndex)
    const c = Number(bodyCell.dataset.colIndex)
    if (!Number.isNaN(r) && !Number.isNaN(c)) {
      emit('cellClick', { rowIndex: r, columnIndex: c, event })
    }
    return
  }

  const headCell = el?.closest<HTMLElement>('[data-vgrid-head-cell]')
  if (headCell) {
    const r = Number(headCell.dataset.rowIndex)
    const c = Number(headCell.dataset.colIndex)
    if (!Number.isNaN(r) && !Number.isNaN(c)) {
      emit('headerClick', { rowIndex: r, columnIndex: c, event })
    }
  }
}

let fallbackEpoch = 0
const hasCustomBodySlot = computed(() => Boolean(slots.bodyCell))
const getInnerContentMemoDeps = (rowIndex: number, columnIndex: number) => {
  if (props.cellMemoKey) {
    return [rowIndex, columnIndex, props.cellMemoKey(rowIndex, columnIndex)]
  }
  if (!hasCustomBodySlot.value) {
    return [rowIndex, columnIndex, props.getCellText?.(rowIndex, columnIndex)]
  }
  fallbackEpoch += 1
  return [fallbackEpoch]
}

const scrollTo = (options: ScrollToOptions) => {
  const el = gridEl.value
  if (!el) return
  const logical = options.logicalPosition ?? 'nearest'
  let nextTop = el.scrollTop
  let nextLeft = el.scrollLeft

  if (options.rowIndex !== undefined) {
    nextTop = computeAxisScrollOffset(
      yScroll.sizeList.value,
      options.rowIndex,
      el.clientHeight,
      el.scrollTop,
      theadHeight.value,
      logical,
    )
  }
  if (options.columnIndex !== undefined) {
    nextLeft = computeAxisScrollOffset(
      xScroll.sizeList.value,
      options.columnIndex,
      el.clientWidth,
      el.scrollLeft,
      0,
      logical,
    )
  }

  if (typeof el.scrollTo === 'function') {
    el.scrollTo({
      top: nextTop,
      left: nextLeft,
      behavior: options.behavior ?? 'auto',
    })
  } else {
    el.scrollTop = nextTop
    el.scrollLeft = nextLeft
  }
}

defineExpose({
  gridEl,
  scrollTo,
  visibleRowIndices: computed(() => yScroll.showIndexList.value),
  visibleColumnIndices: computed(() => xScroll.showIndexList.value),
  rowSizeList: computed(() => yScroll.sizeList.value),
  columnSizeList: computed(() => xScroll.sizeList.value),
  theadSizeList,
  theadHeight,
  tbodyViewportHeight,
})
</script>

<template>
  <div
    ref="gridEl"
    :role="tableRole ?? 'table'"
    :aria-label="ariaLabel"
    :aria-rowcount="ariaRowcount"
    :aria-colcount="ariaColcount"
    :aria-activedescendant="ariaActivedescendant"
    data-vgrid-table=""
    tabindex="0"
    class="v-grid-table"
    @click="handleDelegatedClick"
  >
    <slot />

    <div
      v-if="theadRowCount > 0"
      role="rowgroup"
      data-vgrid-thead=""
      :class="['v-grid-thead', theadClassName]"
      :style="theadGridStyle"
    >
      <slot
        v-if="$slots.theadCells"
        name="theadCells"
        :row-index-list="theadRowIndexList"
        :column-index-list="xScroll.showIndexList.value"
        :column-size-list="xScroll.sizeList.value"
        :thead-size-list="theadSizeList"
        :get-cell-style-by-index="getTheadCellStyle"
        :get-span-head-style="getTheadSpanCellStyle"
      />
      <template v-else>
        <template v-for="rIdx in theadRowIndexList" :key="`hr-${rIdx}`">
          <div
            v-for="cIdx in xScroll.showIndexList.value"
            :key="`hc-${rIdx}-${cIdx}`"
            role="columnheader"
            data-vgrid-head-cell=""
            :class="['v-grid-thead-cell', getHeaderClass?.(rIdx, cIdx)]"
            :style="getTheadCellStyle(rIdx, cIdx)"
            :data-row-index="rIdx"
            :data-col-index="cIdx"
          >
            <slot
              v-if="$slots.headerCell"
              name="headerCell"
              :row-index="rIdx"
              :column-index="cIdx"
              :style="getTheadCellStyle(rIdx, cIdx)"
            />
            <template v-else>
              {{ getHeaderText ? getHeaderText(rIdx, cIdx) : `Col ${cIdx}` }}
            </template>
          </div>
        </template>
      </template>
      <slot name="theadChildren" />
    </div>

    <div v-if="loading" class="v-grid-loading">
      <slot name="loading">Loading...</slot>
    </div>
    <div
      v-else-if="yScroll.showIndexList.value.length === 0 || xScroll.showIndexList.value.length === 0"
      class="v-grid-empty"
    >
      <slot name="empty">No Data</slot>
    </div>
    <div
      v-else
      role="rowgroup"
      data-vgrid-tbody=""
      class="v-grid-tbody"
      :style="tbodyGridStyle"
    >
      <slot name="tbodyChildren" />
      <slot
        v-if="$slots.tbodyCells"
        name="tbodyCells"
        :row-index-list="yScroll.showIndexList.value"
        :column-index-list="xScroll.showIndexList.value"
        :row-size-list="yScroll.sizeList.value"
        :column-size-list="xScroll.sizeList.value"
        :thead-height="theadHeight"
        :tbody-viewport-height="tbodyViewportHeight"
        :get-cell-style-by-index="getTbodyCellStyle"
      />
      <template v-else>
        <template v-for="rIdx in yScroll.showIndexList.value" :key="`br-${rIdx}`">
          <div
            v-for="cIdx in xScroll.showIndexList.value"
            :key="`bc-${rIdx}-${cIdx}`"
            role="gridcell"
            data-vgrid-cell=""
            :class="['v-grid-tbody-cell', getCellClass?.(rIdx, cIdx)]"
            :style="getTbodyCellStyle(rIdx, cIdx)"
            :data-row-index="rIdx"
            :data-col-index="cIdx"
          >
            <div v-memo="getInnerContentMemoDeps(rIdx, cIdx)" class="v-grid-cell-inner">
              <slot
                v-if="$slots.bodyCell"
                name="bodyCell"
                :row-index="rIdx"
                :column-index="cIdx"
                :style="getTbodyCellStyle(rIdx, cIdx)"
              />
              <template v-else>
                {{ getCellText ? getCellText(rIdx, cIdx) : '' }}
              </template>
            </div>
          </div>
        </template>
      </template>
    </div>
  </div>
</template>

<style>
.v-grid-table {
  overflow: auto;
  overflow-anchor: none;
  box-sizing: border-box;
  position: relative;
  width: 100%;
  height: 100%;
  outline: none;
}

.v-grid-table * {
  box-sizing: border-box;
}

.v-grid-thead-cell,
.v-grid-tbody-cell {
  display: flex;
  align-items: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.v-grid-cell-inner {
  display: flex;
  align-items: center;
  width: 100%;
  height: 100%;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
