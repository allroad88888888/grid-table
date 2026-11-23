<script setup lang="ts">
import type { CSSProperties } from 'vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useAutoSizer } from '../AutoSizer/useAutoSizer'
import { useVScroll } from '../Basic/useVScroll'
import { buildCompactedGridTracks } from '../utils/compactedTracks'
import { computeAxisScrollOffset } from './hooks/scrollTo'
import type { ScrollLogicalPosition } from './type'

const props = withDefaults(
  defineProps<{
    itemCount: number
    calcItemSize: (index: number) => number
    overscanCount?: number
    stayIndexList?: readonly number[]
    sizeVersion?: number
    tag?: string
    /**
     * 是否使用外层 div 包裹每一项 slot（默认 true）。
     * 当子组件自身就是语义化列表项（如 ul > li）并直接绑定 style 时，可设为 false。
     */
    itemWrapper?: boolean
    /**
     * 容器尚未完成首次尺寸测量（height === 0）时的兜底视口高度
     */
    fallbackHeight?: number
  }>(),
  {
    overscanCount: 10,
    tag: 'div',
    itemWrapper: true,
    fallbackHeight: 0,
  },
)

const containerEl = ref<HTMLDivElement | null>(null)
const { height } = useAutoSizer(containerEl)

const effectiveViewportHeight = computed(() =>
  height.value > 0 ? height.value : props.fallbackHeight,
)

const vScroll = useVScroll({
  itemCount: () => props.itemCount,
  viewportLength: effectiveViewportHeight,
  calcItemSize: (index) => props.calcItemSize(index),
  sizeVersion: () => props.sizeVersion ?? 0,
  overscanCount: () => props.overscanCount,
  direction: 'row',
  stayIndexList: () => props.stayIndexList,
})

watch(
  containerEl,
  (el, prevEl) => {
    prevEl?.removeEventListener('scroll', vScroll.onScroll)
    el?.addEventListener('scroll', vScroll.onScroll, { passive: true })
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  containerEl.value?.removeEventListener('scroll', vScroll.onScroll)
})

const compactedRows = computed(() =>
  buildCompactedGridTracks(
    vScroll.showIndexList.value,
    vScroll.sizeList.value,
    vScroll.totalLength.value,
  ),
)

const listGridStyle = computed<CSSProperties>(() => ({
  display: 'grid',
  height: `${vScroll.totalLength.value}px`,
  gridTemplateRows: compactedRows.value.template,
}))

const getItemStyle = (index: number): CSSProperties => {
  const rowLine = compactedRows.value.lineStartMap.get(index) ?? 1
  return {
    gridColumnStart: 1,
    gridColumnEnd: 2,
    gridRowStart: rowLine,
    gridRowEnd: rowLine + 1,
  }
}

const scrollTo = (
  index: number,
  optionsOrPosition:
    | ScrollLogicalPosition
    | { behavior?: ScrollBehavior; logicalPosition?: ScrollLogicalPosition } = 'nearest',
) => {
  const el = containerEl.value
  if (!el || index < 0 || index >= props.itemCount) return

  const logicalPosition =
    typeof optionsOrPosition === 'string'
      ? optionsOrPosition
      : (optionsOrPosition.logicalPosition ?? 'nearest')
  const behavior =
    typeof optionsOrPosition === 'object' ? (optionsOrPosition.behavior ?? 'auto') : 'auto'

  const viewportH = el.clientHeight || props.fallbackHeight
  const nextTop = computeAxisScrollOffset(
    vScroll.sizeList.value,
    index,
    viewportH,
    el.scrollTop,
    0,
    logicalPosition,
  )
  if (typeof el.scrollTo === 'function') {
    el.scrollTo({ top: nextTop, behavior })
  } else {
    el.scrollTop = nextTop
  }
}

const scroll = (
  left?: number,
  top?: number,
  options?: { behavior?: ScrollBehavior },
) => {
  const el = containerEl.value
  if (!el) return
  const nextLeft = left ?? el.scrollLeft
  const nextTop = top ?? el.scrollTop
  if (typeof el.scrollTo === 'function') {
    el.scrollTo({ left: nextLeft, top: nextTop, behavior: options?.behavior ?? 'auto' })
  } else {
    el.scrollLeft = nextLeft
    el.scrollTop = nextTop
  }
}

defineExpose({
  containerEl,
  scrollTo,
  scroll,
  visibleIndices: computed(() => vScroll.showIndexList.value),
})
</script>

<template>
  <div ref="containerEl" class="v-grid-list-container">
    <component :is="tag" class="v-grid-list" :style="listGridStyle">
      <template v-if="itemWrapper">
        <div
          v-for="idx in vScroll.showIndexList.value"
          :key="idx"
          :style="getItemStyle(idx)"
          :data-index="idx"
        >
          <slot :index="idx" :style="getItemStyle(idx)" />
        </div>
      </template>
      <template v-else>
        <template v-for="idx in vScroll.showIndexList.value" :key="idx">
          <slot :index="idx" :style="getItemStyle(idx)" />
        </template>
      </template>
    </component>
  </div>
</template>

<style>
.v-grid-list-container {
  overflow: auto;
  overflow-anchor: none;
  width: 100%;
  height: 100%;
}
</style>
