# @grid-table-vue/paste

Vue 3 剪贴板粘贴解析与表格格式化工具库，对标 `@grid-table/paste`，原生适配 Excel / WPS / 网页 HTML 表格、RFC 4180 多行引号 TSV/CSV 解析与异步列格式化进度反馈。

## 安装

```bash
pnpm add @grid-table-vue/paste
```

## 快速上手

```vue
<script setup lang="ts">
import { useTablePasteData, useTablePasteWithFormatter } from '@grid-table-vue/paste'

const handleSimplePaste = useTablePasteData((matrix) => {
  console.log('粘贴矩阵:', matrix)
})

const { handlePaste, isLoading, progress, data, cancel } = useTablePasteWithFormatter({
  columns: [
    { formatter: (v) => v.trim() },
    { formatter: async (v) => v.toUpperCase() },
  ],
  onComplete: (formatted) => {
    console.log('格式化完成:', formatted)
  },
})
</script>

<template>
  <div tabindex="0" @paste="handlePaste">
    <p v-if="isLoading">处理中 {{ progress }}%</p>
    <pre>{{ data }}</pre>
    <button type="button" @click="cancel">取消</button>
  </div>
</template>
```

## 核心导出

- 表格矩阵解析：`parseClipboardToMatrix`、`parseHtmlTable`、`parseTsvMatrix`、`parseDelimitedMatrix`、`parseTextToMatrix`、`formatToTsv`、`convertToTsv`、`extractAndConvertToTsv`
- Vue 3 Composables：`useTablePaste`、`useTablePasteTsv`、`useTablePasteData`、`useTablePasteWithFormatter`、`isEditableEventTarget`
- 通用剪贴板提取：`extractTextData`、`extractHtmlData`、`collectImages`、`resolveImages`、`collectNonImageFiles`、`detectSpecialFormat`
