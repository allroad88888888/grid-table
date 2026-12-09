export type NavigationDirection =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'home'
  | 'end'
  | 'ctrlHome'
  | 'ctrlEnd'
  | 'pageUp'
  | 'pageDown'

export interface FocusPosition {
  rowIndex: number
  columnIndex: number
  region: 'thead' | 'tbody'
}

export type KeyboardAction = { type: 'navigate'; direction: NavigationDirection } | { type: 'handled' }

export type KeyboardHandler = (
  event: KeyboardEvent,
  focus: FocusPosition | null,
) => KeyboardAction | void
