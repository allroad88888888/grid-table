<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue'
import type { EditMoveDirection } from './types'

const props = defineProps<{
  modelValue: unknown
  selectAll?: boolean
  error?: string
  align?: 'left' | 'center' | 'right'
  onUpdateDraft: (value: string) => void
  onCommit: (overrideValue?: string, moveDirection?: EditMoveDirection) => boolean
  onCancel: () => void
}>()

const inputRef = ref<HTMLInputElement | null>(null)
const localText = ref(props.modelValue == null ? '' : String(props.modelValue))
let isComposing = false
let settledByKey = false

watch(
  () => props.modelValue,
  (val) => {
    const next = val == null ? '' : String(val)
    if (next !== localText.value) {
      localText.value = next
    }
  },
)

onMounted(() => {
  void nextTick(() => {
    const el = inputRef.value
    if (!el) return
    el.focus()
    if (props.selectAll !== false) {
      el.select()
    } else {
      const len = el.value.length
      el.setSelectionRange(len, len)
    }
  })
})

const handleInput = (event: Event) => {
  const val = (event.target as HTMLInputElement).value
  localText.value = val
  props.onUpdateDraft(val)
}

const handleCompositionStart = () => {
  isComposing = true
}

const handleCompositionEnd = (event: CompositionEvent) => {
  isComposing = false
  const val = (event.target as HTMLInputElement | null)?.value ?? localText.value
  localText.value = val
  props.onUpdateDraft(val)
}

const handleKeyDown = (event: KeyboardEvent) => {
  // 严格保护 IME 输入法组合态（中文/日文/韩文选词期间回车不误提交）
  if (isComposing || event.isComposing || event.keyCode === 229) {
    return
  }

  if (event.key === 'Enter') {
    event.preventDefault()
    event.stopPropagation()
    settledByKey = true
    const ok = props.onCommit(localText.value, 'down')
    if (!ok) {
      settledByKey = false
    }
    return
  }

  if (event.key === 'Tab') {
    event.preventDefault()
    event.stopPropagation()
    settledByKey = true
    const ok = props.onCommit(localText.value, event.shiftKey ? 'left' : 'right')
    if (!ok) {
      settledByKey = false
    }
    return
  }

  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    settledByKey = true
    props.onCancel()
  }
}

const handleBlur = () => {
  if (settledByKey) {
    settledByKey = false
    return
  }
  if (isComposing) {
    return
  }
  props.onCommit(localText.value, 'none')
}
</script>

<template>
  <input
    ref="inputRef"
    type="text"
    data-gtv-inline-editor=""
    :value="localText"
    :aria-invalid="Boolean(error) || undefined"
    :title="error || undefined"
    :class="[
      'gtv-inline-editor-input',
      align ? `gtv-editor-align-${align}` : '',
      { 'gtv-inline-editor-error': Boolean(error) },
    ]"
    @input="handleInput"
    @compositionstart="handleCompositionStart"
    @compositionend="handleCompositionEnd"
    @keydown="handleKeyDown"
    @blur="handleBlur"
    @mousedown.stop
    @click.stop
    @dblclick.stop
    @copy.stop
    @paste.stop
  />
</template>
