<script setup lang="ts">
import { ref } from 'vue'
import BasicTableDemo from './BasicTableDemo.vue'
import Data100kDemo from './Data100kDemo.vue'
import MillionStickyDemo from './MillionStickyDemo.vue'
import TreeSelectDemo from './TreeSelectDemo.vue'
import ViewPluginsDemo from './ViewPluginsDemo.vue'

const activeTab = ref<'view' | 'basic' | 'tree' | '100k' | 'matrix'>('view')
</script>

<template>
  <div class="app-shell">
    <nav class="top-nav">
      <div class="brand">GridTable & GridTree Vue 3 Playground</div>
      <div class="nav-tabs">
        <button
          type="button"
          :class="['tab-btn', { active: activeTab === 'view' }]"
          @click="activeTab = 'view'"
        >
          🧩 高级插件表格 @grid-table-vue/view（选区 / 复制 / 合并 / 筛选 / 树表）
        </button>
        <button
          type="button"
          :class="['tab-btn', { active: activeTab === 'basic' }]"
          @click="activeTab = 'basic'"
        >
          📋 声明式高级表格 @grid-table-vue/basic（三级表头 / 固定列 / 拖拽列宽）
        </button>
        <button
          type="button"
          :class="['tab-btn', { active: activeTab === 'tree' }]"
          @click="activeTab = 'tree'"
        >
          🌲 10万节点虚拟树 & TreeSelect
        </button>
        <button
          type="button"
          :class="['tab-btn', { active: activeTab === '100k' }]"
          @click="activeTab = '100k'"
        >
          📊 底层 VGridTable 10万条自定义表
        </button>
        <button
          type="button"
          :class="['tab-btn', { active: activeTab === 'matrix' }]"
          @click="activeTab = 'matrix'"
        >
          ⚡ 500万单元格极限矩阵
        </button>
      </div>
    </nav>

    <main class="stage-body">
      <ViewPluginsDemo v-if="activeTab === 'view'" />
      <BasicTableDemo v-else-if="activeTab === 'basic'" />
      <TreeSelectDemo v-else-if="activeTab === 'tree'" />
      <Data100kDemo v-else-if="activeTab === '100k'" />
      <MillionStickyDemo v-else />
    </main>
  </div>
</template>

<style scoped>
.app-shell {
  display: flex;
  flex-direction: column;
  height: 100vh;
  background: #f1f5f9;
  padding: 12px 16px;
  gap: 10px;
  box-sizing: border-box;
}

.top-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
}

.brand {
  font-weight: 700;
  font-size: 16px;
  color: #0f172a;
}

.nav-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.tab-btn {
  padding: 7px 14px;
  border-radius: 8px;
  border: 1px solid #cbd5e1;
  background: #fff;
  color: #475569;
  font-size: 13px;
  cursor: pointer;
}

.tab-btn.active {
  background: #0f172a;
  color: #fff;
  border-color: #0f172a;
  font-weight: 600;
}

.stage-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
</style>
