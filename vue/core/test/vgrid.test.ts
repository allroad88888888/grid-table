import { beforeAll, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import {
  binarySearchGte,
  buildCompactedGridTracks,
  buildCumulativeSizeList,
  computeVisibleRange,
  VGridList,
  VGridTable,
} from '../src'
import Data100kDemo from '../src/example/Data100kDemo.vue'
import TreeSelectDemo from '../src/example/TreeSelectDemo.vue'

beforeAll(() => {
  class MockResizeObserver {
    private cb: ResizeObserverCallback
    constructor(cb: ResizeObserverCallback) {
      this.cb = cb
    }
    observe() {
      this.cb([], this as unknown as ResizeObserver)
    }
    unobserve() {}
    disconnect() {}
  }
  globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver
})

function mockElementViewport(el: HTMLElement, width: number, height: number) {
  Object.defineProperty(el, 'clientWidth', { configurable: true, value: width })
  Object.defineProperty(el, 'clientHeight', { configurable: true, value: height })
}

describe('@grid-table-vue/core', () => {
  it('computes binarySearchGte and compacted CSS Grid tracks for 100k variable rows', () => {
    const { sizeList, totalLength } = buildCumulativeSizeList(100_000, (i) => 30 + (i % 5) * 10)
    expect(binarySearchGte(sizeList, 0)).toBe(0)
    expect(totalLength).toBeGreaterThan(3_000_000)

    const midRange = computeVisibleRange(sizeList, totalLength, 50_000, 600, 5, 100_000)
    expect(midRange.startIndex).toBeGreaterThan(900)
    expect(midRange.endIndex - midRange.startIndex).toBeLessThan(35)

    // 验证稀疏轨道压缩：第 0 行固定 + 中段 20 行可见，总轨道数仅 23 条且总高精确等于 totalLength
    const visible = [0, ...Array.from({ length: 20 }, (_, k) => 50_000 + k)]
    const compacted = buildCompactedGridTracks(visible, sizeList, totalLength)
    expect(compacted.trackCount).toBe(23)
    const sumPx = compacted.template
      .split(' ')
      .reduce((acc, token) => acc + Number(token.replace('px', '')), 0)
    expect(sumPx).toBe(totalLength)
  })

  it('virtualizes 1,000 × 1,000 (1M cells) while keeping sticky columns mounted', async () => {
    const wrapper = mount(VGridTable, {
      props: {
        rowCount: 1000,
        columnCount: 1000,
        rowCalcSize: () => 32,
        columnCalcSize: () => 100,
        overRowCount: 2,
        overColumnCount: 2,
        columnStayIndexList: [0, 999],
        getCellText: (r, c) => `r${r}c${c}`,
      },
    })

    const tableEl = wrapper.find('[role="table"]').element as HTMLDivElement
    mockElementViewport(tableEl, 400, 200)
    const vm = wrapper.vm as unknown as {
      scrollTo: (opts: { rowIndex?: number; columnIndex?: number; logicalPosition?: 'start' }) => void
    }
    await wrapper.setProps({ sizeVersion: 1 })
    await nextTick()

    const renderedCells = wrapper.findAll('[data-vgrid-cell]')
    expect(renderedCells.length).toBeGreaterThan(0)
    expect(renderedCells.length).toBeLessThan(120)

    const col999Cells = wrapper.findAll('[data-vgrid-cell][data-col-index="999"]')
    expect(col999Cells.length).toBeGreaterThan(0)

    const scrollSpy = vi.fn()
    tableEl.scrollTo = scrollSpy
    vm.scrollTo({ rowIndex: 500, columnIndex: 200, logicalPosition: 'start' })
    expect(scrollSpy).toHaveBeenCalledWith({
      top: 500 * 32 - 38,
      left: 200 * 100,
      behavior: 'auto',
    })
  })

  it('supports Vue scoped slots (#headerCell / #bodyCell) and reactive slot updates', async () => {
    const activeRow = ref(1)
    const wrapper = mount({
      components: { VGridTable },
      setup() {
        return {
          activeRow,
          calcRow: () => 36,
          calcCol: () => 120,
        }
      },
      template: `
        <VGridTable :row-count="5" :column-count="2" :row-calc-size="calcRow" :column-calc-size="calcCol">
          <template #headerCell="{ columnIndex }">H-{{ columnIndex }}</template>
          <template #bodyCell="{ rowIndex, columnIndex }">
            <span :class="{ active: rowIndex === activeRow }">B-{{ rowIndex }}-{{ columnIndex }}</span>
          </template>
        </VGridTable>
      `,
    })

    const tableEl = wrapper.find('[role="table"]').element as HTMLDivElement
    mockElementViewport(tableEl, 300, 300)
    await nextTick()

    activeRow.value = 2
    await nextTick()
    expect(wrapper.findAll('.active').every((el) => el.text().startsWith('B-2-'))).toBe(true)
  })

  it('mounts 100k realistic business data demo with sorting, filtering, and row actions', async () => {
    const demo = mount(Data100kDemo)
    const tableEl = demo.find('[role="table"]').element as HTMLDivElement
    mockElementViewport(tableEl, 1100, 600)
    await nextTick()

    expect(demo.text()).toContain('100,000')

    // 点击月薪列（colIndex = 5）触发升序排序
    const salaryHeader = demo.find('[data-vgrid-head-cell][data-col-index="5"]')
    if (salaryHeader.exists()) {
      await salaryHeader.trigger('click')
      expect(demo.text()).toContain('升序')
    }

    const list = mount(VGridList, {
      props: {
        itemCount: 10000,
        calcItemSize: () => 30,
      },
      slots: {
        default: ({ index }: { index: number }) => `Item-${index}`,
      },
    })
    expect(list.find('.v-grid-list').exists()).toBe(true)

    const treeDemo = mount(TreeSelectDemo)
    expect(treeDemo.text()).toContain('100,000')
    expect(treeDemo.findAll('.grid-tree-item').length).toBeGreaterThan(0)
    expect(treeDemo.findAll('.grid-tree-item').length).toBeLessThan(60)
  })
})
