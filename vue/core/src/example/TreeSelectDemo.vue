<script setup lang="ts">
import GridTree, {
  insertNodeInTree,
  removeNodeFromTree,
  type GridTreeExpose,
  type Relation,
} from '@grid-tree-vue/core'
import { TreeList, TreeSelect, type TreeNode } from '@grid-tree-vue/select'
import { computed, nextTick, onMounted, ref, shallowRef } from 'vue'

interface OrgDataset {
  nodes: TreeNode[]
  relation: Relation
  nodeMetaMap: Map<string, { label: string; badge: string; headcount: number; path: string }>
  parentMap: Record<string, string>
  totalCount: number
  deepSampleId: string
  genCostMs: number
}

const REGION_NAMES = [
  '亚太研发总部',
  '大中华区技术中心',
  '华东云原生基地',
  '华南智能制造中心',
  '华北基础架构院',
  '西南数据智能院',
  '欧洲工程研究院',
  '北美前沿实验室',
  '新加坡金融科技部',
  '东京体验设计中心',
]

const DEPT_NAMES = [
  '分布式存储部',
  '高性能计算部',
  '前端工程效率部',
  '云原生容器平台',
  '实时数仓引擎部',
  '多模态大模型组',
  '安全风控中台',
  '终端跨端引擎部',
  '可观测性平台组',
  '自动化测试平台',
]

const ROLE_TITLES = [
  '架构师',
  '高级工程师',
  '技术专家',
  '研发工程师',
  'SRE工程师',
  '算法工程师',
]

function generateLargeOrgTree(targetTotal: number): OrgDataset {
  const t0 = performance.now()
  const nodes: TreeNode[] = []
  const relation: Relation = { ROOT: [] }
  const parentMap: Record<string, string> = {}
  const nodeMetaMap = new Map<
    string,
    { label: string; badge: string; headcount: number; path: string }
  >()

  const regionCount = 20
  const deptPerRegion = 25
  const totalDepts = regionCount * deptPerRegion
  const parentCount = regionCount + totalDepts
  const leavesNeeded = Math.max(0, targetTotal - parentCount)
  const baseLeavesPerDept = Math.floor(leavesNeeded / totalDepts)
  const remainderLeaves = leavesNeeded % totalDepts

  let count = 0
  let deptSeq = 0
  let deepSampleId = ''

  for (let r = 0; r < regionCount; r += 1) {
    const regionId = `reg-${r + 1}`
    const regionLabel = `${REGION_NAMES[r % REGION_NAMES.length]} #${r + 1}`
    relation.ROOT.push(regionId)
    relation[regionId] = []
    count += 1

    const deptChildren: TreeNode[] = []
    let regionMembers = 0

    for (let d = 0; d < deptPerRegion; d += 1) {
      const leavesForThisDept = baseLeavesPerDept + (deptSeq < remainderLeaves ? 1 : 0)
      deptSeq += 1
      const deptId = `dept-${r + 1}-${d + 1}`
      const deptLabel = `${DEPT_NAMES[d % DEPT_NAMES.length]} (${r + 1}-${d + 1})`
      relation[regionId].push(deptId)
      parentMap[deptId] = regionId
      relation[deptId] = []
      count += 1

      const empChildren: TreeNode[] = []
      for (let e = 0; e < leavesForThisDept; e += 1) {
        count += 1
        const empId = `emp-${count}`
        const role = ROLE_TITLES[count % ROLE_TITLES.length]
        const empLabel = `员工-${String(count).padStart(6, '0')} · ${role}`
        const isDisabled = count % 37 === 0

        relation[deptId].push(empId)
        parentMap[empId] = deptId
        empChildren.push({
          id: empId,
          label: empLabel,
          disabled: isDisabled,
          role,
        })
        nodeMetaMap.set(empId, {
          label: empLabel,
          badge: isDisabled ? '冻结' : role,
          headcount: 1,
          path: `${regionLabel} / ${deptLabel}`,
        })

        if (r === 17 && d === 18 && e === Math.floor(leavesForThisDept / 2)) {
          deepSampleId = empId
        }
      }

      regionMembers += empChildren.length
      deptChildren.push({
        id: deptId,
        label: deptLabel,
        children: empChildren,
        headcount: empChildren.length,
      })
      nodeMetaMap.set(deptId, {
        label: deptLabel,
        badge: '部门',
        headcount: empChildren.length,
        path: regionLabel,
      })
    }

    nodes.push({
      id: regionId,
      label: regionLabel,
      children: deptChildren,
      headcount: regionMembers,
    })
    nodeMetaMap.set(regionId, {
      label: regionLabel,
      badge: '大区',
      headcount: regionMembers,
      path: '集团总部',
    })
  }

  if (!deepSampleId) {
    deepSampleId = `emp-${Math.max(1, count - 10)}`
  }

  return {
    nodes,
    relation,
    nodeMetaMap,
    parentMap,
    totalCount: count,
    deepSampleId,
    genCostMs: Math.round((performance.now() - t0) * 10) / 10,
  }
}

const scaleCount = ref<number>(100_000)
const dataset = shallowRef<OrgDataset>(generateLargeOrgTree(100_000))
const treeRef = ref<GridTreeExpose | null>(null)
const treeStageEl = ref<HTMLDivElement | null>(null)
const mountedDomCount = ref(0)

const activeNodeId = ref<string>('dept-1-1')
const isTiling = ref(false)
let customSeed = 1

// 右侧各场景 TreeSelect 绑定状态
const singleValue = ref<string>('emp-8')
const multiAdaptiveValue = ref<string[]>(['dept-1-1', 'emp-8', 'emp-9', 'emp-10', 'emp-11'])
const selectorWidthPx = ref<number>(360)
const confirmMultiValue = ref<string[]>(['emp-8', 'emp-9'])
const cascadeTransferValue = ref<string[]>(['emp-8', 'emp-12'])
const inlineListValue = ref<string[]>(['dept-1-2'])
const asyncLazyValue = ref<string>('')
const asyncLazyTree = ref<TreeNode[]>([
  { id: 'cloud-cn', label: '🌐 中国区云资源池（点击箭头异步拉取可用区）', isLeaf: false },
  { id: 'cloud-eu', label: '🌐 欧洲区云资源池（点击箭头异步拉取可用区）', isLeaf: false },
  { id: 'cloud-us', label: '🌐 美东区云资源池（点击箭头异步拉取可用区）', isLeaf: false },
])

const mockLoadCloudZones = async (node: TreeNode): Promise<TreeNode[]> => {
  await new Promise((resolve) => setTimeout(resolve, 420))
  const level = node.id.split('-').length
  if (level >= 3) {
    return [
      { id: `${node.id}-pod-1`, label: `🚀 生产集群 Pod-A (${node.id})`, isLeaf: true },
      { id: `${node.id}-pod-2`, label: `🛡️ 灾备集群 Pod-B (${node.id})`, isLeaf: true },
    ]
  }
  return [
    { id: `${node.id}-az1`, label: `可用区 AZ-1 (${node.id})`, isLeaf: false },
    { id: `${node.id}-az2`, label: `可用区 AZ-2 (${node.id})`, isLeaf: false },
  ]
}

const refreshDomCount = () => {
  void nextTick(() => {
    mountedDomCount.value = treeStageEl.value?.querySelectorAll('.grid-tree-item').length ?? 0
  })
}

const switchScale = (nextCount: number) => {
  scaleCount.value = nextCount
  dataset.value = generateLargeOrgTree(nextCount)
  activeNodeId.value = 'dept-1-1'
  refreshDomCount()
}

const jumpToDeepNode = () => {
  const targetId = dataset.value.deepSampleId
  activeNodeId.value = targetId
  treeRef.value?.scrollTo(targetId, { logicalPosition: 'center', behavior: 'smooth' })
  setTimeout(refreshDomCount, 120)
}

const handleExpandAll = () => {
  treeRef.value?.expandAll()
  refreshDomCount()
}

const handleCollapseAll = () => {
  treeRef.value?.collapseAll()
  refreshDomCount()
}

const handleInsertChild = () => {
  const targetId = activeNodeId.value || 'dept-1-1'
  const newId = `new-node-${customSeed++}`
  const label = `动态新增节点 #${customSeed - 1}`

  const { relation: nextRel, parentMap: nextParent } = insertNodeInTree({
    currentId: targetId,
    newId,
    position: 'child-first',
    relation: dataset.value.relation,
    parentMap: dataset.value.parentMap,
    root: 'ROOT',
  })

  dataset.value.nodeMetaMap.set(newId, {
    label,
    badge: '新增',
    headcount: 1,
    path: `挂载于 ${targetId}`,
  })

  dataset.value = {
    ...dataset.value,
    relation: nextRel,
    parentMap: nextParent,
    totalCount: dataset.value.totalCount + 1,
  }
  treeRef.value?.expandItem(targetId)
  activeNodeId.value = newId
  refreshDomCount()
}

const handleRemoveActive = () => {
  const targetId = activeNodeId.value
  if (!targetId) return
  const { relation: nextRel, parentMap: nextParent } = removeNodeFromTree({
    nodeId: targetId,
    relation: dataset.value.relation,
    parentMap: dataset.value.parentMap,
    root: 'ROOT',
    cascade: true,
  })
  dataset.value = {
    ...dataset.value,
    relation: nextRel,
    parentMap: nextParent,
    totalCount: Math.max(0, dataset.value.totalCount - 1),
  }
  activeNodeId.value = 'reg-1'
  refreshDomCount()
}

// 为搜索与级联演示提供一个 5,000 节点的轻量切片与 100,000 节点全量切换开关
const useFull100kInSelect = ref(true)
const selectTreeData = computed(() =>
  useFull100kInSelect.value ? dataset.value.nodes : dataset.value.nodes.slice(0, 3),
)

onMounted(() => {
  refreshDomCount()
})
</script>

<template>
  <div class="tree-demo-layout">
    <!-- 顶部指标栏 -->
    <header class="metrics-bar">
      <div class="metrics-left">
        <span class="badge-pill">🌲 Vue 3 Virtual Tree + TreeSelect</span>
        <span>
          当前节点总数：<strong>{{ dataset.totalCount.toLocaleString() }}</strong> 个
        </span>
        <span>
          建树耗时：<strong>{{ dataset.genCostMs }} ms</strong>
        </span>
        <span>
          实际挂载 DOM 行：<strong>{{ mountedDomCount }}</strong> 个（CSS Grid 稀疏轨道压缩）
        </span>
      </div>

      <div class="scale-group">
        <span>数据规模：</span>
        <button
          v-for="cnt in [5000, 50000, 100000]"
          :key="cnt"
          type="button"
          :class="['mini-btn', { active: scaleCount === cnt }]"
          @click="switchScale(cnt)"
        >
          {{ (cnt / 10000 >= 1 ? `${cnt / 10000}万` : `${cnt}`) }}节点
        </button>
      </div>
    </header>

    <div class="main-columns">
      <!-- 左栏：@grid-tree-vue/core 10万级虚拟树操作台 -->
      <section class="panel left-panel">
        <div class="panel-header">
          <div>
            <h3>@grid-tree-vue/core 虚拟树引擎</h3>
            <p>支持十万节点秒级展开/折叠、深层自动展开定位、动态增删节点与作用域插槽</p>
          </div>
          <div class="toolbar-actions">
            <button type="button" class="action-btn primary" @click="jumpToDeepNode">
              🎯 定位深层节点 ({{ dataset.deepSampleId }})
            </button>
            <button type="button" class="action-btn" @click="handleExpandAll">全部展开</button>
            <button type="button" class="action-btn" @click="handleCollapseAll">全部折叠</button>
            <button type="button" class="action-btn" @click="handleInsertChild">
              ➕ 插入子节点
            </button>
            <button type="button" class="action-btn danger" @click="handleRemoveActive">
              🗑️ 删除选中子树
            </button>
            <label class="inline-toggle">
              <input v-model="isTiling" type="checkbox" />
              平铺模式
            </label>
          </div>
        </div>

        <div ref="treeStageEl" class="tree-viewport" @scroll.passive="refreshDomCount">
          <GridTree
            ref="treeRef"
            :relation="dataset.relation"
            root="ROOT"
            :expend-level="1"
            :min-length-expand-all="50"
            :is-tiling="isTiling"
            :size="34"
            :level-size="22"
            :align-leaf-indent="true"
            style="height: 100%"
          >
            <template #default="{ id, level, isCollapse }">
              <div
                :class="['custom-tree-row', { selected: activeNodeId === id }]"
                @click="activeNodeId = id"
              >
                <span class="row-icon">
                  {{ isCollapse === undefined ? '👤' : isCollapse ? '📁' : '📂' }}
                </span>
                <span class="row-title">
                  {{ dataset.nodeMetaMap.get(id)?.label ?? id }}
                </span>
                <span class="row-level-tag">L{{ level }}</span>
                <span
                  :class="[
                    'row-badge',
                    {
                      dept: dataset.nodeMetaMap.get(id)?.badge === '部门',
                      region: dataset.nodeMetaMap.get(id)?.badge === '大区',
                      added: dataset.nodeMetaMap.get(id)?.badge === '新增',
                    },
                  ]"
                >
                  {{ dataset.nodeMetaMap.get(id)?.badge ?? '节点' }}
                </span>
              </div>
            </template>
          </GridTree>
        </div>
      </section>

      <!-- 右栏：@grid-tree-vue/select 全场景交互矩阵 -->
      <section class="panel right-panel">
        <div class="panel-header">
          <div>
            <h3>@grid-tree-vue/select 树形选择器矩阵</h3>
            <p>Teleport 浮层 / 搜索过滤 / 自适应 +N 标签 / 确定取消模式 / 双栏级联穿梭</p>
          </div>
          <label class="inline-toggle">
            <input v-model="useFull100kInSelect" type="checkbox" />
            下拉直连 {{ dataset.totalCount.toLocaleString() }} 全量节点
          </label>
        </div>

        <div class="select-cards">
          <!-- 1. 单选 + 搜索过滤 -->
          <div class="demo-card">
            <div class="card-title">
              <span>1️⃣ 单选 + 实时关键词搜索（十万节点下拉秒开）</span>
              <code>v-model="{{ singleValue || '未选择' }}"</code>
            </div>
            <TreeSelect
              v-model="singleValue"
              :data="selectTreeData"
              show-search
              allow-clear
              placeholder="点击选择负责人（支持按姓名/编号/部门搜索）..."
              :dropdown-max-height="280"
              :tree-props="{ expendLevel: 1, minLengthExpandAll: 50 }"
            />
          </div>

          <!-- 2. 多选 + 自适应标签宽度折叠 -->
          <div class="demo-card">
            <div class="card-title">
              <span>2️⃣ 多选 + 宽度自适应折叠标签 (<code>autoMaxTagCount</code>)</span>
              <label class="slider-label">
                容器宽度 {{ selectorWidthPx }}px
                <input
                  v-model.number="selectorWidthPx"
                  type="range"
                  min="200"
                  max="520"
                  step="10"
                />
              </label>
            </div>
            <div :style="{ width: `${selectorWidthPx}px`, maxWidth: '100%' }">
              <TreeSelect
                v-model="multiAdaptiveValue"
                :data="selectTreeData"
                multiple
                auto-max-tag-count
                :max-tag-count="6"
                show-search
                placeholder="多选成员，拖动上方滑块观察 +N 自适应折叠..."
                :dropdown-max-height="260"
                :tree-props="{ expendLevel: 1, minLengthExpandAll: 50 }"
              />
            </div>
          </div>

          <!-- 3. 多选确认提交模式 (confirmSelect) -->
          <div class="demo-card">
            <div class="card-title">
              <span>3️⃣ 多选确认模式（点击“确定”才提交，点击“取消”自动回滚）</span>
              <code>已确认 {{ confirmMultiValue.length }} 项</code>
            </div>
            <TreeSelect
              v-model="confirmMultiValue"
              :data="selectTreeData"
              multiple
              confirm-select
              show-search
              placeholder="勾选后需点底部【确定】才生效..."
              :dropdown-max-height="250"
              :tree-props="{ expendLevel: 1, minLengthExpandAll: 50 }"
            />
          </div>

          <!-- 4. 双栏穿梭已选面板 + 父子级联全选/半选 -->
          <div class="demo-card">
            <div class="card-title">
              <span>4️⃣ 双栏已选穿梭面板 + 父子级联勾选 (<code>:check-strictly="false"</code>)</span>
              <code>级联已选 {{ cascadeTransferValue.length.toLocaleString() }} 人</code>
            </div>
            <TreeSelect
              v-model="cascadeTransferValue"
              :data="selectTreeData"
              multiple
              :check-strictly="false"
              show-selected-panel
              selected-panel-title="已选人员（虚拟列表保护）"
              show-search
              :max-tag-count="3"
              placeholder="试试直接勾选整栋研发大区（数千人瞬间勾选不卡顿）..."
              :dropdown-max-height="280"
              :tree-props="{ expendLevel: 1, minLengthExpandAll: 50 }"
            />
          </div>

          <!-- 5. 独立平铺/内嵌 TreeList 组件 + 自定义 #item 插槽 -->
          <div class="demo-card">
            <div class="card-title">
              <span>5️⃣ 独立 <code>&lt;TreeList&gt;</code> 组件 + 自定义 <code>#item</code> 作用域插槽</span>
              <code>已选 {{ inlineListValue.length }} 项</code>
            </div>
            <TreeList
              v-model="inlineListValue"
              :data="selectTreeData"
              multiple
              show-search
              search-placeholder="在独立 TreeList 中检索部门或员工..."
              :max-height="200"
              :tree-props="{ expendLevel: 1, minLengthExpandAll: 50 }"
            >
              <template #item="{ node, isSelected, disabled }">
                <div
                  :class="[
                    'slot-item-row',
                    { selected: isSelected, disabled },
                  ]"
                >
                  <span class="slot-check">{{ isSelected ? '☑️' : '⬜' }}</span>
                  <span class="slot-label">{{ node.label }}</span>
                  <span v-if="node.headcount" class="slot-count">{{ node.headcount }}人</span>
                </div>
              </template>
            </TreeList>
          </div>

          <!-- 6. 异步懒加载 loadData + 键盘无障碍导航 + 底部自动向上翻转 -->
          <div class="demo-card">
            <div class="card-title">
              <span>6️⃣ 异步懒加载 (<code>loadData</code>) + 键盘导航 (<code>↑↓←→/Enter</code>) + 底部自动向上翻转</span>
              <code>{{ asyncLazyValue || '未选择' }}</code>
            </div>
            <TreeSelect
              v-model="asyncLazyValue"
              :data="asyncLazyTree"
              :load-data="mockLoadCloudZones"
              placeholder="位于页面底部自动向上翻转！聚焦后可按 ↑ ↓ → ← Enter 纯键盘展开选择..."
              :dropdown-max-height="240"
            />
          </div>
        </div>
      </section>
    </div>
  </div>
</template>

<style scoped>
.tree-demo-layout {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  gap: 10px;
}

.metrics-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 10px 14px;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  font-size: 13px;
  color: #334155;
}

.metrics-left {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 14px;
}

.badge-pill {
  background: #ecfdf5;
  color: #047857;
  border: 1px solid #a7f3d0;
  padding: 2px 8px;
  border-radius: 999px;
  font-weight: 600;
  font-size: 12px;
}

.scale-group {
  display: flex;
  align-items: center;
  gap: 6px;
}

.mini-btn {
  padding: 4px 10px;
  font-size: 12px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #f8fafc;
  color: #475569;
  cursor: pointer;
}

.mini-btn.active {
  background: #0f172a;
  color: #fff;
  border-color: #0f172a;
  font-weight: 600;
}

.main-columns {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(420px, 1.05fr) minmax(420px, 1fr);
  gap: 12px;
}

.panel {
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  min-height: 0;
  gap: 10px;
}

.panel-header {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.panel-header h3 {
  margin: 0;
  font-size: 15px;
  color: #0f172a;
}

.panel-header p {
  margin: 2px 0 0;
  font-size: 12px;
  color: #64748b;
}

.toolbar-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.action-btn {
  padding: 5px 10px;
  font-size: 12px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #fff;
  color: #334155;
  cursor: pointer;
}

.action-btn:hover {
  border-color: #3b82f6;
  color: #2563eb;
}

.action-btn.primary {
  background: #2563eb;
  border-color: #2563eb;
  color: #fff;
}

.action-btn.primary:hover {
  background: #1d4ed8;
  color: #fff;
}

.action-btn.danger:hover {
  border-color: #ef4444;
  color: #dc2626;
}

.inline-toggle {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12px;
  color: #475569;
  cursor: pointer;
  user-select: none;
}

.tree-viewport {
  flex: 1;
  min-height: 0;
}

.custom-tree-row {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  padding: 3px 8px;
  border-radius: 5px;
  cursor: pointer;
  font-size: 13px;
}

.custom-tree-row.selected {
  background: #eff6ff;
  color: #1d4ed8;
  font-weight: 600;
}

.row-icon {
  font-size: 13px;
  flex-shrink: 0;
}

.row-title {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.row-level-tag {
  font-size: 11px;
  color: #94a3b8;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
}

.row-badge {
  font-size: 11px;
  padding: 1px 6px;
  border-radius: 4px;
  background: #f1f5f9;
  color: #475569;
}

.row-badge.region {
  background: #ede9fe;
  color: #6d28d9;
}

.row-badge.dept {
  background: #e0f2fe;
  color: #0369a1;
}

.row-badge.added {
  background: #dcfce7;
  color: #15803d;
}

.right-panel {
  overflow-y: auto;
}

.select-cards {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.demo-card {
  border: 1px solid #f1f5f9;
  background: #f8fafc;
  border-radius: 8px;
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.card-title {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 12.5px;
  font-weight: 600;
  color: #1e293b;
}

.card-title code {
  font-weight: 500;
  font-size: 11.5px;
  background: #e2e8f0;
  color: #0f172a;
  padding: 1px 6px;
  border-radius: 4px;
}

.slider-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-weight: normal;
  color: #475569;
}

.slot-item-row {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 3px 8px;
  border-radius: 4px;
  font-size: 13px;
  cursor: pointer;
}

.slot-item-row:hover {
  background: #f1f5f9;
}

.slot-item-row.selected {
  background: #eff6ff;
  color: #2563eb;
  font-weight: 500;
}

.slot-item-row.disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.slot-label {
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.slot-count {
  font-size: 11px;
  color: #0284c7;
  background: #e0f2fe;
  padding: 1px 6px;
  border-radius: 999px;
}
</style>
