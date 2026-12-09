# @grid-table-vue/view

基于 `@grid-table-vue/core` 与 `@einfach/vue` 打造的 Vue 3 插件化企业级虚拟表格组件（对标 React 侧 `@grid-table/view`），开箱支持：

- **区域选区（`areaSelected`）**：鼠标拖拽框选、Shift 扩选、点击表头选中整列、拖拽边缘自动滚动、超大选区防内存溢出保护
- **Excel 兼容复制（`copy`）**：`Ctrl/Cmd+C` 复制选区为标准 TSV，支持自定义单元格导出格式化与虚线复制高亮边框
- **行内编辑与 Undo/Redo 历史栈（`enableEdit`）**：双击 / 单击 / `F2` / `Enter` 进入编辑，完整支持中文 IME 组合态防护、`Enter`/`Tab`/`Shift+Tab`/`Escape`/失焦提交、列级 `editable` / `valueFormatter` / `valueParser` / `validateEdit`、自定义 `#editor` / `editorSlotName` / `editorComponent`、不可变 `v-model:data-source` 与 10 万行 `mutateRecord` 模式，以及基于 `@einfach/vue` 原子的 `Ctrl/Cmd+Z` 撤销与 `Ctrl/Cmd+Shift+Z` / `Ctrl+Y` 重做
- **区域粘贴（`enablePaste`）**：集成 `@grid-table-vue/paste`，支持 Excel / WPS HTML 表格与多行引号 TSV/CSV 粘贴、单格填充多格选区、异步 `pasteFormatter` 与 `beforePaste` 拦截、自动跳过系统列与只读列、不拦截原生输入框粘贴，并将整次粘贴作为原子批次纳入 Undo/Redo 历史栈
- **单元格合并 Overlay 架构（`mergeCells`）**：独立 Merge Overlay 层避免虚拟滚动中段空白，超高纵向合并自动启用内部 Sticky 粘性吸附，兼顾固定列与多级表头
- **多列排序（`sort`）**：支持 `Shift+Click` 或 `enableMultiSort` 多列优先级排序、自定义循环顺序与 $O(N)$ 键预提取
- **列筛选（`filter`）**：内置文本（包含/等于/前缀/后缀）、数值（= / ≠ / > / ≥ / < / ≤ / 区间）、多选枚举筛选及交互式筛选弹层
- **表头右键菜单（`contextMenu`）**：动态左固定/右固定/取消固定、隐藏列、恢复隐藏列、自动适配列宽与 `locale` 多语言
- **键盘导航与 ARIA（`keyboard`）**：方向键、Shift+方向键扩选、Home/End、Ctrl+Home/End、PageUp/PageDown、Escape 清理与自动滚动跟随
- **树形表格（`tree`）**：支持嵌套 `children` 或 `relation` 树形行展开/收起与缩进
- **基础增强**：多级分组表头、列宽拖拽与双击复位、`autoColumnsSize()`、序号列、单选/多选行勾选、边框与斑马纹配置
