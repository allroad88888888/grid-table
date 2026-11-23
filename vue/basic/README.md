# @grid-table-vue/basic

基于 `@grid-table-vue/core` 封装的声明式高性能 Vue 3 虚拟表格组件 `<GridTable>`，开箱支持：
- 声明式 `columns` 与嵌套路径 `dataIndex`
- 多级分组表头合并（自动计算 `colSpan` / `rowSpan` 并与稀疏虚拟轨道精准对齐）
- 左右固定列（`fixed: 'left' | 'right'`）与滚动感知渐变阴影
- 表头拖拽调整列宽（辅助参考线 + 双击自适应复位）与剩余空间 `flexGrow` 自适应分配
- 十万行 $O(N)$ 预提取键极速排序、序号列（`rowNumber`）与全选/半选多选列（`rowSelection`）
