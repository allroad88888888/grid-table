import { mount } from '@vue/test-utils'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import GridTree, {
  format,
  getIdsByLevel,
  insertNodeInTree,
  removeNodeFromTree,
  type GridTreeExpose,
  type Relation,
} from '../src'

beforeAll(() => {
  class MockResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver
})

describe('@grid-tree-vue/core structure & virtualization', () => {
  it('formats hierarchy, getIdsByLevel, insertNodeInTree, and removeNodeFromTree accurately', () => {
    const relation: Relation = {
      ROOT: ['dept-1', 'dept-2'],
      'dept-1': ['team-1', 'team-2'],
      'team-1': ['member-1'],
      'dept-2': ['team-3'],
    }

    const formatted = format(relation, { root: 'ROOT', showRoot: false })
    expect(formatted.allIds).toEqual(['dept-1', 'team-1', 'member-1', 'team-2', 'dept-2', 'team-3'])
    expect(getIdsByLevel(1, relation, 'ROOT')).toEqual(['ROOT', 'dept-1', 'dept-2'])

    const inserted = insertNodeInTree({
      currentId: 'team-1',
      newId: 'member-0',
      position: 'child-first',
      relation,
      parentMap: formatted.idParentIdMap,
      root: 'ROOT',
    })
    expect(inserted.relation['team-1']).toEqual(['member-0', 'member-1'])

    const removed = removeNodeFromTree({
      nodeId: 'dept-1',
      relation: inserted.relation,
      parentMap: inserted.parentMap,
      root: 'ROOT',
      cascade: true,
    })
    expect(removed.relation.ROOT).toEqual(['dept-2'])
    expect(removed.relation['team-1']).toBeUndefined()
  })

  it('virtualizes 50,000 tree nodes while supporting expand/collapse, scoped slots, and scrollTo', async () => {
    const relation: Relation = { ROOT: [] }
    for (let d = 0; d < 50; d += 1) {
      const deptId = `dept-${d}`
      relation.ROOT.push(deptId)
      relation[deptId] = []
      for (let t = 0; t < 20; t += 1) {
        const teamId = `team-${d}-${t}`
        relation[deptId].push(teamId)
        relation[teamId] = []
        for (let m = 0; m < 49; m += 1) {
          relation[teamId].push(`emp-${d}-${t}-${m}`)
        }
      }
    }

    const wrapper = mount(GridTree, {
      props: {
        relation,
        expendLevel: 1,
        minLengthExpandAll: 100,
        size: 32,
        fallbackHeight: 320,
        stayIds: ['dept-49'],
      },
      slots: {
        default: ({ id, level }: { id: string; level: number }) => `[L${level}] ${id}`,
      },
    })

    const items = wrapper.findAll('.grid-tree-item')
    expect(items.length).toBeGreaterThan(0)
    expect(items.length).toBeLessThan(30)
    expect(wrapper.find('[data-tree-id="dept-0"]').text()).toContain('[L0] dept-0')
    expect(wrapper.find('[data-tree-id="dept-49"]').exists()).toBe(true)

    expect(wrapper.find('[data-tree-id="team-0-0"]').exists()).toBe(true)
    expect(wrapper.find('[data-tree-id="emp-0-0-0"]').exists()).toBe(false)

    await wrapper.find('[data-tree-id="team-0-0"] .grid-tree-arrow').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-tree-id="emp-0-0-0"]').exists()).toBe(true)

    await wrapper.find('[data-tree-id="dept-0"] .grid-tree-arrow').trigger('click')
    await nextTick()
    expect(wrapper.find('[data-tree-id="team-0-0"]').exists()).toBe(false)

    const scrollSpy = vi.fn()
    const scrollContainer = wrapper.find('.v-grid-list-container').element as HTMLDivElement
    scrollContainer.scrollTo = scrollSpy

    const vm = wrapper.vm as unknown as GridTreeExpose
    vm.scrollTo('emp-10-5-20', { logicalPosition: 'start' })
    await nextTick()
    expect(scrollSpy).toHaveBeenCalled()

    vm.collapseAll()
    await nextTick()
    expect(wrapper.find('[data-tree-id="team-0-0"]').exists()).toBe(false)
  })
})
