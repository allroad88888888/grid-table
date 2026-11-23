# @grid-table-vue/core

High-performance CSS Grid virtual scrolling engine (`VGridTable`, `VGridList`) for Vue 3.

## Quick Start

```bash
pnpm --filter @grid-table-vue/core dev
```

## Features

- Row & column virtualization powered by `binarySearchGte` ($O(\log N)$) and speed-aware scroll coalescing
- Native Vue 3 `.vue` SFC render loop with `v-memo` slot/cell diff skipping
- Sticky columns & rows via `columnStayIndexList` / `rowStayIndexList`
- Automatic CSS Grid explicit track scaling for million-cell / ultra-wide tables
