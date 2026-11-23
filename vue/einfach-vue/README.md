# @einfach/vue

Vue 3 reactive bindings for `@einfach/core` atomic state management.

## Usage

```ts
import { atom, provideStore, useAtom, useAtomValue, useSetAtom } from '@einfach/vue'

const countAtom = atom(0)
const doubledAtom = atom((get) => get(countAtom) * 2)

// Inside <script setup>:
provideStore()
const [count, setCount] = useAtom(countAtom)
const doubled = useAtomValue(doubledAtom)
```
