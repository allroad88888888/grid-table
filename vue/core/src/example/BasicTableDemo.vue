<script setup lang="ts">
import GridTable, {
  type GridColumn,
  type GridTableExpose,
  type RowKeyValue,
  type SortState,
} from '@grid-table-vue/basic'
import { computed, ref, shallowRef } from 'vue'

interface FinancialRecord {
  id: number
  code: string
  accountName: string
  region: string
  owner: string
  q1: number
  q2: number
  q3: number
  q4: number
  totalRevenue: number
  yoyGrowth: number
  slaScore: number
  riskLevel: '低风险' | '关注' | '高优保障'
  updatedAt: string
}

const REGIONS = ['华东大区', '华北大区', '华南大区', '亚太国际', '西南大区', '欧洲分部']
const OWNERS = ['林哲远', '陈思源', '沈知秋', '顾言蹊', '周景行', '苏清河', '陆星河', '叶知微']
const ACCOUNTS = [
  '星海云原生集群',
  '量子金融核心网',
  '智行自动驾驶平台',
  '深蓝分布式数仓',
  '远景全球供应链',
  '天枢多模态算力池',
  '极光实时风控台',
  '苍穹物联网底座',
]
const RISKS: FinancialRecord['riskLevel'][] = ['低风险', '关注', '高优保障']

function generateFinancialRows(count: number): FinancialRecord[] {
  const rows = new Array<FinancialRecord>(count)
  for (let i = 0; i < count; i += 1) {
    const seed = (i * 48271 + 12345) % 2147483647
    const q1 = 120 + (seed % 880)
    const q2 = 150 + ((seed >> 3) % 920)
    const q3 = 180 + ((seed >> 5) % 960)
    const q4 = 210 + ((seed >> 7) % 1100)
    const totalRevenue = q1 + q2 + q3 + q4
    const yoyGrowth = Math.round((((seed % 900) - 220) / 10) * 10) / 10
    rows[i] = {
      id: i + 1,
      code: `ACC-${String(i + 1).padStart(6, '0')}`,
      accountName: `${ACCOUNTS[i % ACCOUNTS.length]} #${(i % 99) + 1}`,
      region: REGIONS[i % REGIONS.length],
      owner: OWNERS[i % OWNERS.length],
      q1,
      q2,
      q3,
      q4,
      totalRevenue,
      yoyGrowth,
      slaScore: 95 + Math.round((seed % 50) * 10) / 100,
      riskLevel: RISKS[i % RISKS.length],
      updatedAt: `2026-11-${String((i % 28) + 1).padStart(2, '0')} ${String(i % 24).padStart(2, '0')}:30`,
    }
  }
  return rows
}

const allData = shallowRef<FinancialRecord[]>(generateFinancialRows(100_000))
const keyword = ref('')
const riskFilter = ref<string>('ALL')
const selectedKeys = ref<RowKeyValue[]>([1, 3, 5])
const sortState = ref<SortState>({ columnKey: '', direction: null })
const striped = ref(true)
const bordered = ref(true)
const lastResizedInfo = ref('拖动表头列右边缘可自由调节列宽，双击分隔线复位默认列宽')

const filteredRows = computed(() => {
  const kw = keyword.value.trim().toLowerCase()
  const risk = riskFilter.value
  if (!kw && risk === 'ALL') return allData.value
  return allData.value.filter((row) => {
    if (risk !== 'ALL' && row.riskLevel !== risk) return false
    if (
      kw &&
      !row.code.toLowerCase().includes(kw) &&
      !row.accountName.toLowerCase().includes(kw) &&
      !row.owner.toLowerCase().includes(kw)
    ) {
      return false
    }
    return true
  })
})

const columns = computed<GridColumn<FinancialRecord>[]>(() => [
  {
    key: 'code',
    title: '客户编号',
    dataIndex: 'code',
    width: 130,
    fixed: 'left',
    sorter: true,
  },
  {
    key: 'accountName',
    title: '重点客户 / 集群名称',
    dataIndex: 'accountName',
    width: 210,
    fixed: 'left',
  },
  {
    key: 'orgGroup',
    title: '归属与责任团队',
    children: [
      { key: 'region', title: '所属大区', dataIndex: 'region', width: 120 },
      { key: 'owner', title: '技术架构师', dataIndex: 'owner', width: 115 },
    ],
  },
  {
    key: 'revenueGroup',
    title: '2026 年度分季度营收明细（万元 · 三级合并表头）',
    children: [
      {
        key: 'h1Group',
        title: '上半年 (H1)',
        children: [
          { key: 'q1', title: 'Q1 营收', dataIndex: 'q1', width: 115, align: 'right', sorter: true },
          { key: 'q2', title: 'Q2 营收', dataIndex: 'q2', width: 115, align: 'right', sorter: true },
        ],
      },
      {
        key: 'h2Group',
        title: '下半年 (H2)',
        children: [
          { key: 'q3', title: 'Q3 营收', dataIndex: 'q3', width: 115, align: 'right', sorter: true },
          { key: 'q4', title: 'Q4 营收', dataIndex: 'q4', width: 115, align: 'right', sorter: true },
        ],
      },
      {
        key: 'totalRevenue',
        title: '全年合计',
        dataIndex: 'totalRevenue',
        width: 130,
        align: 'right',
        sorter: true,
        slotName: 'totalRevenue',
      },
    ],
  },
  {
    key: 'healthGroup',
    title: '运营健康度指标',
    children: [
      {
        key: 'yoyGrowth',
        title: '同比增速',
        dataIndex: 'yoyGrowth',
        width: 115,
        align: 'right',
        sorter: true,
        slotName: 'yoyGrowth',
      },
      {
        key: 'slaScore',
        title: 'SLA 可用性',
        dataIndex: 'slaScore',
        width: 120,
        align: 'center',
        sorter: true,
        render: ({ value }) => `${value.toFixed(2)}%`,
      },
      {
        key: 'updatedAt',
        title: '最后巡检时间',
        dataIndex: 'updatedAt',
        width: 155,
      },
    ],
  },
  {
    key: 'riskLevel',
    title: '保障等级',
    dataIndex: 'riskLevel',
    width: 110,
    align: 'center',
    fixed: 'right',
    slotName: 'riskLevel',
  },
  {
    key: 'actions',
    title: '操作',
    width: 120,
    align: 'center',
    fixed: 'right',
    resizable: false,
    slotName: 'actions',
  },
])

const tableRef = ref<GridTableExpose | null>(null)
const toastMessage = ref('')

const jumpToRow88888 = () => {
  tableRef.value?.scrollToRow(88_888, { logicalPosition: 'center', behavior: 'smooth' })
}

const jumpToQ4Col = () => {
  tableRef.value?.scrollToColumn('q4', { logicalPosition: 'center', behavior: 'smooth' })
}

const boostRecordQ4 = (record: FinancialRecord) => {
  const next = [...allData.value]
  const idx = record.id - 1
  if (next[idx]) {
    const updatedQ4 = next[idx].q4 + 100
    next[idx] = {
      ...next[idx],
      q4: updatedQ4,
      totalRevenue: next[idx].q1 + next[idx].q2 + next[idx].q3 + updatedQ4,
    }
    allData.value = next
    toastMessage.value = `已为 ${record.code} 追加 +100万 Q4 预算（当前全年合计 ¥${next[idx].totalRevenue.toLocaleString()}万）`
  }
}
</script>

<template>
  <div class="basic-demo-shell">
    <header class="control-bar">
      <div class="left-controls">
        <span class="tag-badge">📋 @grid-table-vue/basic</span>
        <input
          v-model="keyword"
          type="text"
          class="search-input"
          placeholder="搜索客户编号 / 集群 / 架构师..."
        />
        <select v-model="riskFilter" class="filter-select">
          <option value="ALL">全部等级 ({{ allData.length.toLocaleString() }})</option>
          <option value="高优保障">高优保障</option>
          <option value="关注">关注</option>
          <option value="低风险">低风险</option>
        </select>

        <label class="chk-label">
          <input v-model="bordered" type="checkbox" /> 网格边框
        </label>
        <label class="chk-label">
          <input v-model="striped" type="checkbox" /> 斑马纹
        </label>
      </div>

      <div class="right-controls">
        <button type="button" class="btn primary" @click="jumpToRow88888">
          🚀 跳至 #88,888 行
        </button>
        <button type="button" class="btn" @click="jumpToQ4Col">↔️ 定位 Q4 列</button>
        <button type="button" class="btn" @click="tableRef?.resetColumnWidths()">
          重置列宽
        </button>
        <button
          v-if="sortState.direction"
          type="button"
          class="btn"
          @click="tableRef?.clearSort()"
        >
          清除排序 ({{ sortState.columnKey }} {{ sortState.direction }})
        </button>
      </div>
    </header>

    <div class="status-strip">
      <span>
        当前展示：<strong>{{ filteredRows.length.toLocaleString() }}</strong> 行 ×
        <strong>3 层分组合并表头</strong>（左固定 4 列 + 右固定 2 列，横向滚动观察动态固定列阴影）
      </span>
      <span>已勾选：<strong>{{ selectedKeys.length.toLocaleString() }}</strong> 行</span>
      <span class="hint-text">{{ toastMessage || lastResizedInfo }}</span>
    </div>

    <div class="table-stage">
      <GridTable
        ref="tableRef"
        v-model:selected-row-keys="selectedKeys"
        v-model:sort-state="sortState"
        :columns="columns"
        :data-source="filteredRows"
        row-key="id"
        :row-number="{ title: '序号', width: 66 }"
        :row-selection="{ width: 46 }"
        :bordered="bordered"
        :striped="striped"
        :row-height="38"
        :header-row-height="36"
        @column-resize="(key, w) => (lastResizedInfo = `列 [${key}] 宽度已拖拽调整为 ${w}px（双击手柄可复位）`)"
      >
        <template #totalRevenue="{ value }">
          <strong class="revenue-num">¥{{ value.toLocaleString() }}</strong>
        </template>

        <template #yoyGrowth="{ value }">
          <span :class="['growth-pill', value >= 0 ? 'up' : 'down']">
            {{ value >= 0 ? `+${value}%` : `${value}%` }}
          </span>
        </template>

        <template #riskLevel="{ value }">
          <span
            :class="[
              'risk-badge',
              value === '高优保障' ? 'vip' : value === '关注' ? 'warn' : 'ok',
            ]"
          >
            {{ value }}
          </span>
        </template>

        <template #actions="{ record }">
          <button type="button" class="cell-link-btn" @click.stop="boostRecordQ4(record)">
            +100万预算
          </button>
        </template>
      </GridTable>
    </div>
  </div>
</template>

<style scoped>
.basic-demo-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  gap: 8px;
}

.control-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 10px 14px;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
}

.left-controls,
.right-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.tag-badge {
  background: #eff6ff;
  color: #1d4ed8;
  border: 1px solid #bfdbfe;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 600;
}

.search-input {
  width: 220px;
  height: 30px;
  padding: 0 10px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  font-size: 13px;
  outline: none;
}

.search-input:focus {
  border-color: #2563eb;
}

.filter-select {
  height: 30px;
  padding: 0 8px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  font-size: 13px;
  background: #fff;
}

.chk-label {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 12.5px;
  color: #475569;
  cursor: pointer;
  user-select: none;
}

.btn {
  height: 30px;
  padding: 0 11px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background: #fff;
  color: #334155;
  font-size: 12.5px;
  cursor: pointer;
}

.btn:hover {
  border-color: #2563eb;
  color: #2563eb;
}

.btn.primary {
  background: #2563eb;
  border-color: #2563eb;
  color: #fff;
}

.status-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  padding: 4px 12px;
  font-size: 12px;
  color: #475569;
}

.hint-text {
  color: #2563eb;
}

.table-stage {
  flex: 1;
  min-height: 0;
}

.revenue-num {
  color: #0f172a;
  font-variant-numeric: tabular-nums;
}

.growth-pill {
  font-size: 12px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.growth-pill.up {
  color: #16a34a;
}

.growth-pill.down {
  color: #dc2626;
}

.risk-badge {
  display: inline-block;
  padding: 1px 8px;
  border-radius: 999px;
  font-size: 11.5px;
  font-weight: 500;
}

.risk-badge.vip {
  background: #dbeafe;
  color: #1d4ed8;
}

.risk-badge.warn {
  background: #fef3c7;
  color: #b45309;
}

.risk-badge.ok {
  background: #dcfce7;
  color: #15803d;
}

.cell-link-btn {
  padding: 2px 8px;
  border-radius: 4px;
  border: 1px solid #bfdbfe;
  background: #eff6ff;
  color: #2563eb;
  font-size: 12px;
  cursor: pointer;
}

.cell-link-btn:hover {
  background: #2563eb;
  color: #fff;
}
</style>
