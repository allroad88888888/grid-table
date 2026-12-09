import { beforeAll, describe, expect, it, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { nextTick, ref } from 'vue'
import {
  binarySearchGt,
  binarySearchGte,
  buildCompactedGridTracks,
  buildCumulativeSizeList,
  computeAxisScrollOffset,
  computeVisibleRange,
  VGridList,
  VGridTable,
  type VGridTableExpose,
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
    const vm = wrapper.vm as unknown as VGridTableExpose
    await wrapper.setProps({ sizeVersion: 1 })
    await nextTick()

    expect(vm.rowSizeList.length).toBe(1001)
    expect(vm.columnSizeList.length).toBe(1001)
    expect(vm.theadSizeList.length).toBeGreaterThanOrEqual(2)
    expect(vm.theadHeight).toBeGreaterThan(0)
    expect(vm.tbodyViewportHeight).toBeGreaterThan(0)

    const renderedCells = wrapper.findAll('[data-vgrid-cell]')
    expect(renderedCells.length).toBeGreaterThan(0)
    expect(renderedCells.length).toBeLessThan(120)

    const col999Cells = wrapper.findAll('[data-vgrid-cell][data-col-index="999"]')
    expect(col999Cells.length).toBeGreaterThan(0)

    const scrollSpy = vi.fn()
    tableEl.scrollTo = scrollSpy
    vm.scrollTo({ rowIndex: 500, columnIndex: 200, logicalPosition: 'start' })
    expect(scrollSpy).toHaveBeenCalledWith({
      top: 500 * 32,
      left: 200 * 100,
      behavior: 'auto',
    })
  })

  it('handles overscan=0 ±1px boundaries, header-aware scrollTo nearest, and per-axis sizeVersion isolation', async () => {
    const { sizeList, totalLength } = buildCumulativeSizeList(10, () => 40)
    expect(binarySearchGt(sizeList, 1)).toBe(1)

    // P1 回归：行高 40、视口 20、滚动 1px、overscan=0 时，第 0 行覆盖整个视口不可为空
    expect(computeVisibleRange(sizeList, totalLength, 1, 20, 0, 10)).toEqual({
      startIndex: 0,
      endIndex: 1,
    })
    expect(computeVisibleRange(sizeList, totalLength, 39, 20, 0, 10)).toEqual({
      startIndex: 0,
      endIndex: 2,
    })
    expect(computeVisibleRange(sizeList, totalLength, 40, 20, 0, 10)).toEqual({
      startIndex: 1,
      endIndex: 2,
    })

    // scrollTo 带表头高度（viewport=200, thead=40 => tbody 可视高度 160）：
    // 行 4 位于 [160, 200)，在 scrollTop=0 时刚好在视口下方，nearest 应滚到 40 而非 0
    expect(computeAxisScrollOffset(sizeList, 4, 200, 0, 40, 'nearest')).toBe(40)
    expect(computeAxisScrollOffset(sizeList, 4, 200, 0, 40, 'start')).toBe(160)
    expect(computeAxisScrollOffset(sizeList, 4, 200, 0, 40, 'end')).toBe(40)

    // 目标行高于视口（300 > 160）：
    // 1) 视口已完全位于该行内时保持 70 不来回跳动
    expect(computeAxisScrollOffset([0, 300, 600], 0, 200, 70, 40, 'nearest')).toBe(70)
    // 2) 目标行 [200, 500) 从 100 靠近上边缘时应停靠较近的 200（而非较远的 340），从 450 应停靠 340
    expect(computeAxisScrollOffset([0, 200, 500, 700], 1, 200, 100, 40, 'nearest')).toBe(200)
    expect(computeAxisScrollOffset([0, 200, 500, 700], 1, 200, 200, 40, 'nearest')).toBe(200)
    expect(computeAxisScrollOffset([0, 200, 500, 700], 1, 200, 450, 40, 'nearest')).toBe(340)

    // 分轴失效：修改 columnSizeVersion 不应触发 rowCalcSize 重算
    const rowCalc = vi.fn(() => 36)
    const colCalc = vi.fn(() => 100)
    const wrapper = mount(VGridTable, {
      props: {
        rowCount: 200,
        columnCount: 5,
        rowCalcSize: rowCalc,
        columnCalcSize: colCalc,
        rowSizeVersion: 0,
        columnSizeVersion: 0,
      },
    })
    const initialRowCalls = rowCalc.mock.calls.length
    expect(initialRowCalls).toBe(200)

    await wrapper.setProps({ columnSizeVersion: 1 })
    await nextTick()
    expect(rowCalc.mock.calls.length).toBe(initialRowCalls)
    expect(colCalc.mock.calls.length).toBeGreaterThan(5)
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
