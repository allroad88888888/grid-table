import { describe, test, expect } from '@jest/globals'
import { render, fireEvent, act } from '@testing-library/react'
import { createStore, Provider } from '@einfach/react'
import {
  basicAtom,
  columnIdShowListAtom,
  columnIndexListAtom,
  columnSizeMapAtom,
} from '@grid-table/basic'
import { useSticky } from '../useSticky'
import { StickyColumn } from '../StickyColumn'
import { stickyLeftAtom, stickyRightAtom } from '../state'
import { columnContextMenuPositionAtom } from '../../theadContextMenu/state'

function StickyHarness({
  topIdList,
  bottomIdList,
}: {
  topIdList?: string[]
  bottomIdList?: string[]
}) {
  const { stayIndexList } = useSticky({
    topIdList,
    bottomIdList,
    direction: 'column',
  })
  return <div data-testid="stay">{stayIndexList.join(',')}</div>
}

describe('sticky plugin', () => {
  test('reorders right-fixed columns and computes reverse right offsets', () => {
    const store = createStore()
    store.setter(columnIndexListAtom, ['c1', 'c2', 'c3', 'c4'])
    store.setter(
      columnSizeMapAtom,
      new Map([
        ['c1', 100],
        ['c2', 120],
        ['c3', 150],
        ['c4', 80],
      ]),
    )

    const { rerender, getByTestId } = render(
      <Provider store={store}>
        <StickyHarness topIdList={['c1']} bottomIdList={[]} />
      </Provider>,
    )

    expect(store.getter(columnIdShowListAtom)).toEqual(['c1', 'c2', 'c3', 'c4'])
    expect(getByTestId('stay').textContent).toBe('0')

    // 动态添加右侧固定列（测试 realBottomIds 依赖更新与反向偏移计算）
    rerender(
      <Provider store={store}>
        <StickyHarness topIdList={['c1']} bottomIdList={['c2', 'c3']} />
      </Provider>,
    )

    expect(store.getter(columnIdShowListAtom)).toEqual(['c1', 'c4', 'c2', 'c3'])
    expect(getByTestId('stay').textContent).toBe('0,3,2')

    const { getColumnStateAtomById } = store.getter(basicAtom)
    const c2State = store.getter(getColumnStateAtomById('c2'))
    const c3State = store.getter(getColumnStateAtomById('c3'))
    expect(c3State.style.right).toBe(0)
    expect(c2State.style.right).toBe(150)
    expect(c2State.className.has('sticky-shadow-left')).toBe(true)
  })

  test('StickyColumn toggles between closed and open without violating rules of hooks', () => {
    const store = createStore()

    const { container, queryByText } = render(
      <Provider store={store}>
        <ul>
          <StickyColumn />
        </ul>
      </Provider>,
    )

    expect(container.querySelectorAll('li').length).toBe(0)

    act(() => {
      store.setter(columnContextMenuPositionAtom, {
        columnId: 'colA',
        x: 10,
        y: 20,
      })
    })

    const pinRightItem = queryByText('固定到右边')
    expect(pinRightItem).not.toBeNull()
    fireEvent.click(pinRightItem!)
    expect(store.getter(stickyRightAtom)).toEqual(['colA'])
    expect(store.getter(stickyLeftAtom)).toEqual([])

    act(() => {
      store.setter(columnContextMenuPositionAtom, undefined)
    })
    expect(container.querySelectorAll('li').length).toBe(0)
  })
})
