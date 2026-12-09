/**
 * 二分查找：返回有序数组 arr 中第一个 >= target 的元素索引。
 * 若所有元素均 < target，返回 arr.length。
 */
export function binarySearchGte(arr: readonly number[], target: number): number {
  let lo = 0
  let hi = arr.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (arr[mid] < target) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return lo
}

/**
 * 二分查找：返回有序数组 arr 中第一个 > target 的元素索引。
 * 若所有元素均 <= target，返回 arr.length。
 */
export function binarySearchGt(arr: readonly number[], target: number): number {
  let lo = 0
  let hi = arr.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (arr[mid] <= target) {
      lo = mid + 1
    } else {
      hi = mid
    }
  }
  return lo
}
