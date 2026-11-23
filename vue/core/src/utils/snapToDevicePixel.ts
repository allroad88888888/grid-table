export function getDevicePixelRatio(): number {
  if (typeof window === 'undefined') {
    return 1
  }
  const dpr = window.devicePixelRatio
  return typeof dpr === 'number' && Number.isFinite(dpr) && dpr > 0 ? dpr : 1
}

export function snapToDevicePixel(value: number, dpr: number = getDevicePixelRatio()): number {
  return Math.round(value * dpr) / dpr
}
