<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch, type CSSProperties } from 'vue'
import type { DropdownProps } from './types'

const props = withDefaults(
  defineProps<
    DropdownProps & {
      setDropdownEl?: (el: HTMLDivElement | null) => void
    }
  >(),
  {
    dropdownMatchSelectWidth: true,
    estimatedMaxHeight: 320,
    renderInline: false,
  },
)

const emit = defineEmits<{
  visibleChange: [visible: boolean]
}>()

const triggerRef = ref<HTMLDivElement | null>(null)
const overlayEl = ref<HTMLDivElement | null>(null)
const placement = ref<'bottom' | 'top'>('bottom')
const position = ref({ top: 0, left: 0, width: 0 })

/**
 * 视口碰撞检测定位：
 * - 下方空间不足且上方空间更大时自动向上翻转（flip -> placement = 'top'）
 * - 右侧超出窗口宽度时自动向左回拉（shift）
 */
const updatePosition = () => {
  if (!triggerRef.value || props.renderInline || typeof window === 'undefined') return
  const rect = triggerRef.value.getBoundingClientRect()
  const scrollTop = window.pageYOffset || document.documentElement.scrollTop || 0
  const scrollLeft = window.pageXOffset || document.documentElement.scrollLeft || 0
  const viewportH = window.innerHeight || document.documentElement.clientHeight || 800
  const viewportW = window.innerWidth || document.documentElement.clientWidth || 1200

  const measuredHeight = overlayEl.value?.offsetHeight || props.estimatedMaxHeight
  const measuredWidth = Math.max(rect.width, overlayEl.value?.offsetWidth || rect.width)

  const spaceBelow = viewportH - rect.bottom
  const spaceAbove = rect.top
  const shouldFlipTop = spaceBelow < measuredHeight + 12 && spaceAbove > spaceBelow

  placement.value = shouldFlipTop ? 'top' : 'bottom'

  const rawTop = shouldFlipTop
    ? rect.top + scrollTop - measuredHeight - 4
    : rect.bottom + scrollTop + 4

  let clampedLeft = rect.left + scrollLeft
  const maxLeft = scrollLeft + Math.max(8, viewportW - measuredWidth - 8)
  if (clampedLeft > maxLeft) {
    clampedLeft = maxLeft
  }
  if (clampedLeft < scrollLeft + 8) {
    clampedLeft = scrollLeft + 8
  }

  position.value = {
    top: rawTop,
    left: clampedLeft,
    width: rect.width,
  }
}

let rafId: number | null = null
let overlayObserver: ResizeObserver | null = null

const handleViewportChange = () => {
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
  }
  rafId = requestAnimationFrame(() => {
    rafId = null
    updatePosition()
  })
}

const detachViewportListeners = () => {
  if (typeof window === 'undefined') return
  window.removeEventListener('scroll', handleViewportChange, true)
  window.removeEventListener('resize', handleViewportChange)
  if (rafId !== null) {
    cancelAnimationFrame(rafId)
    rafId = null
  }
  if (overlayObserver) {
    overlayObserver.disconnect()
    overlayObserver = null
  }
}

watch(
  () => [props.visible, props.renderInline] as const,
  ([isVisible, isInline]) => {
    detachViewportListeners()
    if (!isVisible || isInline || typeof window === 'undefined') return
    updatePosition()
    void nextTick(() => {
      updatePosition()
      if (overlayEl.value && typeof ResizeObserver !== 'undefined') {
        overlayObserver = new ResizeObserver(() => {
          updatePosition()
        })
        overlayObserver.observe(overlayEl.value)
      }
    })
    window.addEventListener('scroll', handleViewportChange, { passive: true, capture: true })
    window.addEventListener('resize', handleViewportChange, { passive: true })
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  detachViewportListeners()
})

const popupTarget = computed(() => {
  if (props.getPopupContainer) {
    return props.getPopupContainer()
  }
  return 'body'
})

const portalDropdownStyle = computed<CSSProperties>(() => ({
  position: 'absolute',
  top: `${position.value.top}px`,
  left: `${position.value.left}px`,
  ...(props.dropdownMatchSelectWidth
    ? { width: `${position.value.width}px` }
    : { minWidth: `${position.value.width}px` }),
  ...props.style,
}))

const inlineDropdownStyle = computed<CSSProperties>(() => ({
  position: 'relative',
  width: '100%',
  ...props.style,
}))

const bindDropdownRef = (el: unknown) => {
  const domEl = (el as HTMLDivElement | null) ?? null
  overlayEl.value = domEl
  props.setDropdownEl?.(domEl)
}

const onTriggerClick = (event: MouseEvent) => {
  const target = event.target as Element | null
  if (event.target === event.currentTarget || target?.closest('.tree-select-selector')) {
    emit('visibleChange', !props.visible)
  }
}
</script>

<template>
  <div
    :class="[
      'tree-select-dropdown-wrapper',
      { 'tree-select-dropdown-wrapper-inline': renderInline },
    ]"
  >
    <div ref="triggerRef" @click="onTriggerClick">
      <slot />
    </div>

    <div
      v-if="visible && renderInline"
      :ref="bindDropdownRef"
      :class="['tree-select-dropdown', 'tree-select-dropdown-inline', className]"
      :style="inlineDropdownStyle"
    >
      <slot name="overlay" />
    </div>

    <Teleport v-if="visible && !renderInline" :to="popupTarget">
      <div
        :ref="bindDropdownRef"
        :data-placement="placement"
        :class="[
          'tree-select-dropdown',
          { 'tree-select-dropdown-placement-top': placement === 'top' },
          className,
        ]"
        :style="portalDropdownStyle"
      >
        <slot name="overlay" />
      </div>
    </Teleport>
  </div>
</template>
