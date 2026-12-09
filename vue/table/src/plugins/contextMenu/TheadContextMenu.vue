<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import type { ColumnFixed, TableLocale } from '../../types'
import type { HeaderContextMenuState } from './types'

const props = withDefaults(
  defineProps<{
    menu: HeaderContextMenuState | null
    hiddenCount: number
    canHideColumn?: boolean
    locale: TableLocale
  }>(),
  {
    canHideColumn: true,
  },
)

const emit = defineEmits<{
  close: []
  pin: [columnKey: string, fixed: ColumnFixed | undefined]
  hide: [columnKey: string]
  showAllHidden: []
  autoFit: []
  resetWidths: []
}>()

const onGlobalPointerDown = (event: MouseEvent) => {
  const target = event.target as HTMLElement | null
  if (target?.closest('.gtv-context-menu')) return
  emit('close')
}

const onGlobalKeyDown = (event: KeyboardEvent) => {
  if (event.key === 'Escape') {
    emit('close')
  }
}

const detach = () => {
  if (typeof document === 'undefined') return
  document.removeEventListener('mousedown', onGlobalPointerDown)
  document.removeEventListener('keydown', onGlobalKeyDown)
}

watch(
  () => props.menu,
  (val) => {
    detach()
    if (val && typeof document !== 'undefined') {
      document.addEventListener('mousedown', onGlobalPointerDown)
      document.addEventListener('keydown', onGlobalKeyDown)
    }
  },
  { immediate: true },
)

onBeforeUnmount(detach)

const choosePin = (fixed: ColumnFixed | undefined) => {
  if (!props.menu) return
  emit('pin', props.menu.columnKey, fixed)
  emit('close')
}

const chooseHide = () => {
  if (!props.menu || !props.canHideColumn) return
  emit('hide', props.menu.columnKey)
  emit('close')
}
</script>

<template>
  <ul
    v-if="menu"
    role="menu"
    class="gtv-context-menu"
    :style="{ left: `${menu.x}px`, top: `${menu.y}px` }"
    @contextmenu.prevent
  >
    <li class="gtv-context-menu-header">{{ menu.columnTitle }}</li>
    <li
      v-if="menu.fixed !== 'left'"
      role="menuitem"
      class="gtv-context-menu-item"
      @click="choosePin('left')"
    >
      📌 {{ locale.stickyLeft }}
    </li>
    <li
      v-if="menu.fixed !== 'right'"
      role="menuitem"
      class="gtv-context-menu-item"
      @click="choosePin('right')"
    >
      📌 {{ locale.stickyRight }}
    </li>
    <li
      v-if="menu.fixed"
      role="menuitem"
      class="gtv-context-menu-item"
      @click="choosePin(undefined)"
    >
      ✕ {{ locale.unstick }}
    </li>
    <li class="gtv-context-menu-divider" />
    <li
      role="menuitem"
      :aria-disabled="!canHideColumn || undefined"
      :class="['gtv-context-menu-item', { 'gtv-context-menu-item-disabled': !canHideColumn }]"
      @click="chooseHide"
    >
      👁️‍🗨️ {{ locale.hideColumn }}
    </li>
    <li
      v-if="hiddenCount > 0"
      role="menuitem"
      class="gtv-context-menu-item"
      @click="
        () => {
          emit('showAllHidden')
          emit('close')
        }
      "
    >
      ↺ {{ locale.showHiddenColumns }} ({{ hiddenCount }})
    </li>
    <li class="gtv-context-menu-divider" />
    <li
      role="menuitem"
      class="gtv-context-menu-item"
      @click="
        () => {
          emit('autoFit')
          emit('close')
        }
      "
    >
      ↔ {{ locale.autoFitColumns }}
    </li>
    <li
      role="menuitem"
      class="gtv-context-menu-item"
      @click="
        () => {
          emit('resetWidths')
          emit('close')
        }
      "
    >
      ⟲ {{ locale.resetColumnWidths }}
    </li>
  </ul>
</template>
