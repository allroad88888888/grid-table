import type { mount } from '@vue/test-utils'
import { nextTick } from 'vue'
import type { ViewColumn } from '../src'

export interface SheetRow {
  id: number
  region: string
  name: string
  amount: number
  locked?: boolean
  children?: SheetRow[]
}

const resizeCallbacks = new Set<ResizeObserverCallback>()

export function installMockResizeObserver() {
  class MockResizeObserver {
    private cb: ResizeObserverCallback
    constructor(cb: ResizeObserverCallback) {
      this.cb = cb
      resizeCallbacks.add(cb)
    }
    observe() {
      this.cb([], this as unknown as ResizeObserver)
    }
    unobserve() {}
    disconnect() {
      resizeCallbacks.delete(this.cb)
    }
  }
  globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver
}

export async function measureGrid(wrapper: ReturnType<typeof mount>, w = 800, h = 360) {
  const tableEl = wrapper.find('[data-vgrid-table]').element as HTMLDivElement
  Object.defineProperty(tableEl, 'clientWidth', { configurable: true, value: w })
  Object.defineProperty(tableEl, 'clientHeight', { configurable: true, value: h })
  Object.defineProperty(tableEl, 'scrollWidth', { configurable: true, value: w })
  resizeCallbacks.forEach((cb) => cb([], {} as ResizeObserver))
  await nextTick()
  await nextTick()
}

export function createPasteEvent(entries: Record<string, string>): ClipboardEvent {
  const event = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent
  Object.defineProperty(event, 'clipboardData', {
    value: {
      getData: (type: string) => entries[type] ?? '',
      files: [],
      items: [],
    },
  })
  return event
}

export const editableSheetColumns: ViewColumn<SheetRow>[] = [
  { key: 'region', title: '区域', dataIndex: 'region', width: 110, editable: false },
  {
    key: 'name',
    title: '客户名称',
    dataIndex: 'name',
    width: 150,
    sorter: true,
    editable: ({ record }) => !record.locked,
  },
  {
    key: 'amount',
    title: '金额',
    dataIndex: 'amount',
    width: 120,
    align: 'right',
    sorter: true,
    valueParser: ({ rawValue }) => {
      const n = Number(rawValue)
      return Number.isNaN(n) ? rawValue : n
    },
    validateEdit: ({ value }) => {
      if (typeof value !== 'number' || value < 0) return '金额必须为非负数字'
      return true
    },
  },
]

export function makeSheetRows(): SheetRow[] {
  return [
    { id: 1, region: '华东', name: '星辰科技', amount: 100 },
    { id: 2, region: '华北', name: '云海数据', amount: 200 },
    { id: 3, region: '华南', name: '锁定客户', amount: 300, locked: true },
  ]
}
