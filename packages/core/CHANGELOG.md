# @grid-table/core

## 0.6.72

### Patch Changes

- 修复多处 Hooks 调用顺序违规、固定列重排与边框依赖漏传、虚拟滚动重复代码与监听清理，以及 createAtomFamily 基础类型键释放问题。

## 0.6.71

## 0.6.70

### Patch Changes

- 6b5b57d: windows下缩放列错位

## 0.6.69

### Patch Changes

- e89bc1a: fix(core): useIntersectionRender 改用回调 ref 处理元素延迟挂载

  将基于 `useEffect` 的观察建立改为回调 ref，使元素挂载/卸载时立即建立或释放 IntersectionObserver。修复初次提交后元素才被附加（如合并格 overlay 切换到普通态）时观察未建立、内容无法渲染的问题。

## 0.6.68

### Patch Changes

- Fix sticky merge overlay behavior across fixed columns.

  This release improves large merged cell rendering by keeping sticky merge content visible
  without covering following cells, restoring fixed-column shadow classes on merge overlays,
  and tightening related regression coverage.

## 0.6.67

## 0.6.66

### Patch Changes

- fix: scroll direction switch causing render freeze on Windows

## 0.6.65

## 0.6.64

## 0.6.63

### Patch Changes

- perf: replace findIndex O(n) with binarySearchGte O(log n) in useVScroll/useDelayScroll virtual scroll — 3745x speedup at 100k items

## 0.6.62

## 0.6.61

## 0.6.60

## 0.6.59

## 0.6.58

## 0.6.55

### Patch Changes

- onColumnResize

## 0.6.54

### Patch Changes

- fixed:scroll

## 0.6.53

### Patch Changes

- 修复父div display none 高度宽度变为0，导致列宽被重置

## 0.6.49

### Patch Changes

- feat:添加cell 延迟渲染

## 0.6.48

### Patch Changes

- fixed:切换为setTimput

## 0.6.47

### Patch Changes

- fixed:调整滚动方案

## 0.6.46

### Patch Changes

- fixed:移除vscroll 自身的一些延迟加载

## 0.6.45

### Patch Changes

- useSticky error

## 0.6.44

### Patch Changes

- ColumnResizeCallBack

## 0.6.43

## 0.6.42

### Patch Changes

- selectrows支持禁用ids

## 0.6.41

### Patch Changes

- useSticky 支持store

## 0.6.40

### Patch Changes

- fixed：修复列宽初始值没有监听columns

## 0.6.39

## 0.6.38

## 0.6.37

## 0.6.36

### Patch Changes

- 修复0的时候 也要计算 比如loading 切换为false的时候，这里时候length为0 不计算，导致空被渲染

## 0.6.35

### Patch Changes

- 如果数据在laoding 不处理

## 0.6.34

### Patch Changes

- 不做全局loading了

## 0.6.33

### Patch Changes

- 支持奇数行 偶数行

## 0.6.32

## 0.6.31

## 0.6.30

## 0.6.29

## 0.6.28

## 0.6.27

## 0.6.26

## 0.6.25

## 0.6.24

## 0.6.23

## 0.6.22

## 0.6.21

## 0.6.20

## 0.6.19

## 0.6.18

## 0.6.17

## 0.6.16

## 0.6.15

## 0.6.14

## 0.6.13

## 0.6.12

## 0.6.11

## 0.6.10

## 0.6.9

### Patch Changes

- remove log

## 0.6.8

### Patch Changes

- 优化useAutoSizer 修复父容器 自动列宽

## 0.6.7

### Patch Changes

- fixed 支持双击自适应列宽

## 0.6.6

### Patch Changes

- 移除debugger

## 0.6.5

### Patch Changes

- 自动调整宽度

## 0.6.4

### Patch Changes

- 修复🚢columns 改变宽度

## 0.6.1

### Patch Changes

- 修复类型异常

## 0.6.0

### Minor Changes

- 支持scrollTo

## 0.5.3

### Patch Changes

- 移除module

## 0.5.2

### Patch Changes

- 类型
