/**
 * 获取 relation 中从根节点到指定层级的所有父节点 id（只包含有子节点的节点）
 */
export function getIdsByLevel(
  level: number,
  relation: Record<string, string[]>,
  root: string,
): string[] {
  if (level < 0 || !root || !relation[root]) return []
  const result: string[] = []

  const estimatedSize = Math.max(16, Math.min(Object.keys(relation).length, 100000))
  const queue: Array<{ id: string; lvl: number }> = new Array(estimatedSize)
  queue[0] = { id: root, lvl: 0 }
  let queueStart = 0
  let queueEnd = 1
  const visited = new Set<string>()

  while (queueStart < queueEnd) {
    const { id, lvl } = queue[queueStart++]
    if (visited.has(id)) continue
    visited.add(id)

    const children = relation[id]
    if (children && children.length > 0 && lvl <= level) {
      result.push(id)
    }

    if (lvl >= level) continue

    if (children && children.length > 0) {
      for (let i = 0; i < children.length; i += 1) {
        const child = children[i]
        if (!visited.has(child)) {
          if (queueEnd >= queue.length) {
            queue.length = queue.length * 2
          }
          queue[queueEnd++] = { id: child, lvl: lvl + 1 }
        }
      }
    }
  }

  return result
}
