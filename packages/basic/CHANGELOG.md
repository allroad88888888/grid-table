# @grid-table/basic

## 0.6.72

### Patch Changes

- 修复多处 Hooks 调用顺序违规、固定列重排与边框依赖漏传、虚拟滚动重复代码与监听清理，以及 createAtomFamily 基础类型键释放问题。
- Updated dependencies
  - @grid-table/core@0.6.72

## 0.6.71

### Patch Changes

- 7fa3df2: - 修正 `headerRowSizeMaAtom` 拼写为 `headerRowSizeMapAtom`（旧名为 typo，与 `columnSizeMapAtom` / `rowSizeMapAtom` 命名风格统一）
  - 超大选区（>100k cells）不再物化 cellId 矩阵，避免内存爆炸；超额时 copy 拒绝执行并 warn，避免触发二次 OOM
  - `@grid-table/paste` 顶层导出 `useTablePasteWithFormatter` 及 `ColumnFormatter` / `UseTablePasteWithFormatterResult` 类型
  - @grid-table/core@0.6.71

## 0.6.70

### Patch Changes

- 6b5b57d: windows下缩放列错位
- Updated dependencies [6b5b57d]
  - @grid-table/core@0.6.70

## 0.6.69

### Patch Changes

- Updated dependencies [e89bc1a]
  - @grid-table/core@0.6.69

## 0.6.68

### Patch Changes

- Fix sticky merge overlay behavior across fixed columns.

  This release improves large merged cell rendering by keeping sticky merge content visible
  without covering following cells, restoring fixed-column shadow classes on merge overlays,
  and tightening related regression coverage.

- Updated dependencies
  - @grid-table/core@0.6.68

## 0.6.67

### Patch Changes

- @grid-table/core@0.6.67

## 0.6.66

### Patch Changes

- Updated dependencies
  - @grid-table/core@0.6.66

## 0.6.65

### Patch Changes

- @grid-table/core@0.6.65

## 0.6.64

## 0.6.63

### Patch Changes

- @grid-table/core@0.6.63

## 0.6.62

### Patch Changes

- @grid-table/core@0.6.62

## 0.6.61

### Patch Changes

- @grid-table/core@0.6.61

## 0.6.60

### Patch Changes

- @grid-table/core@0.6.60

## 0.6.59

### Patch Changes

- @grid-table/core@0.6.59

## 0.6.58

### Patch Changes

- @grid-table/core@0.6.58

## 0.6.55

### Patch Changes

- onColumnResize
- Updated dependencies
  - @grid-table/core@0.6.55

## 0.6.54

### Patch Changes

- Updated dependencies
  - @grid-table/core@0.6.54

## 0.6.53

### Patch Changes

- Updated dependencies
  - @grid-table/core@0.6.53

## 0.6.49

### Patch Changes

- Updated dependencies
  - @grid-table/core@0.6.49

## 0.6.48

### Patch Changes

- Updated dependencies
  - @grid-table/core@0.6.48

## 0.6.47

### Patch Changes

- Updated dependencies
  - @grid-table/core@0.6.47

## 0.6.46

### Patch Changes

- Updated dependencies
  - @grid-table/core@0.6.46

## 0.6.45

### Patch Changes

- useSticky error
- Updated dependencies
  - @grid-table/core@0.6.45

## 0.6.44

### Patch Changes

- ColumnResizeCallBack
- Updated dependencies
  - @grid-table/core@0.6.44

## 0.6.43

### Patch Changes

- @grid-table/core@0.6.43

## 0.6.42

### Patch Changes

- Updated dependencies
  - @grid-table/core@0.6.42

## 0.6.41

### Patch Changes

- Updated dependencies
  - @grid-table/core@0.6.41

## 0.6.40

### Patch Changes

- Updated dependencies
  - @grid-table/core@0.6.40

## 0.6.39

### Patch Changes

- @grid-table/core@0.6.39

## 0.6.38

### Patch Changes

- 修复表头多列，高度没有正确被设置
  - @grid-table/core@0.6.38

## 0.6.37

### Patch Changes

- @grid-table/core@0.6.37

## 0.6.36

### Patch Changes

- Updated dependencies
  - @grid-table/core@0.6.36

## 0.6.35

### Patch Changes

- Updated dependencies
  - @grid-table/core@0.6.35

## 0.6.34

### Patch Changes

- Updated dependencies
  - @grid-table/core@0.6.34

## 0.6.33

### Patch Changes

- Updated dependencies
  - @grid-table/core@0.6.33

## 0.6.32

### Patch Changes

- @grid-table/core@0.6.32

## 0.6.31

### Patch Changes

- @grid-table/core@0.6.31

## 0.6.30

### Patch Changes

- @grid-table/core@0.6.30

## 0.6.29

### Patch Changes

- @grid-table/core@0.6.29

## 0.6.28

### Patch Changes

- @grid-table/core@0.6.28

## 0.6.27

### Patch Changes

- @grid-table/core@0.6.27

## 0.6.26

### Patch Changes

- @grid-table/core@0.6.26

## 0.6.25

### Patch Changes

- @grid-table/core@0.6.25

## 0.6.24

### Patch Changes

- @grid-table/core@0.6.24

## 0.6.23

### Patch Changes

- @grid-table/core@0.6.23

## 0.6.22

### Patch Changes

- @grid-table/core@0.6.22

## 0.6.21

### Patch Changes

- @grid-table/core@0.6.21

## 0.6.20

### Patch Changes

- @grid-table/core@0.6.20

## 0.6.19

### Patch Changes

- 选中区域支持thead
  - @grid-table/core@0.6.19

## 0.6.18

### Patch Changes

- @grid-table/core@0.6.18

## 0.6.17

### Patch Changes

- @grid-table/core@0.6.17

## 0.6.16

### Patch Changes

- @grid-table/core@0.6.16

## 0.6.15

### Patch Changes

- @grid-table/core@0.6.15

## 0.6.14

### Patch Changes

- @grid-table/core@0.6.14

## 0.6.13

### Patch Changes

- @grid-table/core@0.6.13

## 0.6.12

### Patch Changes

- @grid-table/core@0.6.12

## 0.6.11

### Patch Changes

- @grid-table/core@0.6.11

## 0.6.10

### Patch Changes

- @grid-table/core@0.6.10

## 0.5.2

### Patch Changes

- fixed 支持双击自适应列宽
- Updated dependencies
  - @grid-table/core@0.6.7

## 0.5.1

### Patch Changes

- 移除module
- Updated dependencies
  - @grid-table/core@0.5.3
