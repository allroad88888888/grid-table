<script setup lang="ts">
import type { CSSProperties } from 'vue'
import { useItem } from '../hooks'

const props = defineProps<{
  index: number
  style: CSSProperties
}>()

// VGridList 以 :key="idx" 挂载每一行，props.index 在实例生命周期内恒定，直接走静态单 Atom 零 GC 快速路径
const { snapshot, viewOptions, onExpandOrCollapseClick } = useItem(props.index)

const handleToggle = () => {
  const id = snapshot.value.id
  if (id !== undefined && !snapshot.value.isLoading) {
    Promise.resolve(onExpandOrCollapseClick(id)).catch(() => {
      // 阻止 UI 点击触发 loadData 拒绝时产生未处理的 Promise rejection；调用方主动 await toggleItem 仍可捕获异常
    })
  }
}
</script>

<template>
  <component
    :is="viewOptions.itemTag"
    v-if="snapshot.id !== undefined"
    role="treeitem"
    :aria-level="snapshot.level + 1"
    :aria-expanded="
      snapshot.isCollapse === undefined ? undefined : !snapshot.isCollapse
    "
    :style="style"
    :class="['grid-tree-item', viewOptions.itemClassName]"
    :data-tree-id="snapshot.id"
  >
    <span
      class="grid-tree-indent"
      :style="{
        width: `${snapshot.level * viewOptions.levelSize}px`,
      }"
    />
    <span
      v-if="snapshot.isCollapse !== undefined"
      class="grid-tree-arrow"
      @click.stop="handleToggle"
    >
      <span v-if="snapshot.isLoading" class="grid-tree-loading-spinner" />
      <i
        v-else
        :class="
          snapshot.isCollapse ? 'grid-tree-arrow-collapse' : 'grid-tree-arrow-expand'
        "
      />
    </span>
    <span
      v-else-if="viewOptions.alignLeafIndent"
      class="grid-tree-arrow-placeholder"
    />

    <div class="grid-tree-content">
      <slot
        :id="snapshot.id"
        :level="snapshot.level"
        :is-collapse="snapshot.isCollapse"
        :is-loading="snapshot.isLoading"
        :toggle="handleToggle"
      >
        <component
          :is="viewOptions.contentComponent"
          v-if="viewOptions.contentComponent"
          :id="snapshot.id"
          :level="snapshot.level"
          :is-collapse="snapshot.isCollapse"
        />
        <span v-else>{{ snapshot.id }}</span>
      </slot>
    </div>
  </component>
</template>
