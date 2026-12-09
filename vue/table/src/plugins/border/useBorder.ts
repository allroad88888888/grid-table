import { computed, toValue, type MaybeRefOrGetter } from 'vue'

export interface UseBorderOptions {
  showHorizontalBorder?: MaybeRefOrGetter<boolean | undefined>
  showVerticalBorder?: MaybeRefOrGetter<boolean | undefined>
  zebra?: MaybeRefOrGetter<boolean | undefined>
}

export function useBorder(options: UseBorderOptions = {}) {
  const borderClasses = computed<string[]>(() => {
    const classes: string[] = []
    const showH = toValue(options.showHorizontalBorder) ?? true
    const showV = toValue(options.showVerticalBorder) ?? true
    if (showH) classes.push('gtv-border-horizontal')
    if (showV) classes.push('gtv-border-vertical')
    if (toValue(options.zebra)) classes.push('gtv-zebra')
    return classes
  })

  return { borderClasses }
}
