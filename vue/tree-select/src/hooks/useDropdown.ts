import {
  computed,
  onBeforeUnmount,
  ref,
  shallowRef,
  toValue,
  watch,
  type MaybeRefOrGetter,
} from 'vue'

export interface UseDropdownOptions {
  open?: MaybeRefOrGetter<boolean | undefined>
  defaultOpen?: boolean
  disabled?: MaybeRefOrGetter<boolean>
  readonly?: MaybeRefOrGetter<boolean>
  onVisibleChange?: (visible: boolean) => void
}

export function useDropdown(options: UseDropdownOptions = {}) {
  const internalVisible = shallowRef(options.defaultOpen ?? false)
  const containerRef = ref<HTMLDivElement | null>(null)
  const dropdownRef = ref<HTMLDivElement | null>(null)

  const visible = computed(() => {
    const controlled = toValue(options.open)
    return controlled !== undefined ? controlled : internalVisible.value
  })

  const setVisible = (nextVisible: boolean) => {
    if (toValue(options.disabled) || toValue(options.readonly)) {
      return
    }
    if (toValue(options.open) === undefined) {
      internalVisible.value = nextVisible
    }
    options.onVisibleChange?.(nextVisible)
  }

  const handleToggle = () => {
    setVisible(!visible.value)
  }

  const handleClose = () => {
    if (visible.value) {
      setVisible(false)
    }
  }

  const handleClickOutside = (event: MouseEvent) => {
    const target = event.target as Node | null
    if (!target) return
    if (containerRef.value?.contains(target)) return
    if (dropdownRef.value?.contains(target)) return
    handleClose()
  }

  const handleEscapeKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      handleClose()
    }
  }

  const detachGlobalListeners = () => {
    if (typeof document === 'undefined') return
    document.removeEventListener('mousedown', handleClickOutside)
    document.removeEventListener('keydown', handleEscapeKey)
  }

  watch(
    visible,
    (isOpen) => {
      if (typeof document === 'undefined') return
      if (isOpen) {
        document.addEventListener('mousedown', handleClickOutside)
        document.addEventListener('keydown', handleEscapeKey)
      } else {
        detachGlobalListeners()
      }
    },
    { immediate: true },
  )

  onBeforeUnmount(() => {
    detachGlobalListeners()
  })

  return {
    visible,
    setVisible,
    handleToggle,
    handleClose,
    containerRef,
    dropdownRef,
  }
}
