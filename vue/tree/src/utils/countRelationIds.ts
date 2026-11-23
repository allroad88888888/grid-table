/**
 * 获取 relation 中所有唯一 id 的数量
 */
export function countRelationIds(relation: Record<string, string[]>): number {
  const idSet = new Set<string>()
  for (const [id, children] of Object.entries(relation)) {
    idSet.add(id)
    for (let i = 0; i < children.length; i += 1) {
      idSet.add(children[i])
    }
  }
  return idSet.size
}
