<script setup lang="ts">
import type { CSSProperties } from 'vue'
import { computed, onBeforeUnmount, provide, ref, shallowRef } from 'vue'
import { atom, createStore, StoreKey, useAtom } from '@einfach/vue'
import VGridTable from '../Grid/VGridTable.vue'
import type { VGridTableExpose } from '../Grid/type'

interface EmployeeRecord {
  id: number
  empNo: string
  name: string
  dept: string
  city: string
  level: string
  levelNum: number
  salary: number
  score: number
  progress: number
  status: 'active' | 'probation' | 'leave'
  joinDate: string
  email: string
  project: string
  version: number
}

type SortKey = 'id' | 'levelNum' | 'salary' | 'score' | 'progress' | 'joinDate'
type SortDir = 'asc' | 'desc' | null

interface ColumnDef {
  key: string
  title: string
  width: number
  sticky?: 'left' | 'right'
  sortKey?: SortKey
  align?: 'left' | 'center' | 'right'
}

const DEPTS = ['基础架构部', '表格引擎组', 'AI 平台部', '前端体验部', '数据智能部', '云原生研发', '安全合规部']
const CITIES = ['上海', '杭州', '北京', '深圳', '成都', '广州', '苏州']
const SURNAMES = ['张', '李', '王', '赵', '陈', '杨', '周', '吴', '徐', '孙', '林', '何', '高', '梁', '宋', '唐']
const GIVEN_NAMES = ['明远', '思源', '子轩', '雨桐', '浩然', '欣怡', '嘉禾', '宇航', '若汐', '知行', '景行', '星河', '清扬', '云舒']
const PROJECTS = ['GridTable Next', 'Einfach Core', 'Sheet Engine', 'Pivot BI', 'Realtime Sync', 'Design Token', 'Cloud IDE']
const STATUS_LIST: readonly EmployeeRecord['status'][] = ['active', 'active', 'active', 'probation', 'leave']
const STATUS_LABEL: Record<EmployeeRecord['status'], string> = {
  active: '在职',
  probation: '试用期',
  leave: '休假中',
}

function generate100kRows(count: number = 100_000): { rows: EmployeeRecord[]; costMs: number } {
  const t0 = performance.now()
  const rows = new Array<EmployeeRecord>(count)
  for (let i = 0; i < count; i += 1) {
    const id = i + 1
    const levelNum = 5 + ((i * 7 + 3) % 7) // P5 ~ P11
    const salary = levelNum * 4500 + ((i * 131) % 12000)
    const score = Math.round((72 + ((i * 37) % 280) / 10) * 10) / 10
    const year = 2018 + (i % 9)
    const month = String((i % 12) + 1).padStart(2, '0')
    const day = String((i % 28) + 1).padStart(2, '0')
    const name = `${SURNAMES[i % SURNAMES.length]}${GIVEN_NAMES[(i * 3 + 5) % GIVEN_NAMES.length]}`

    rows[i] = {
      id,
      empNo: `EMP-${String(id).padStart(6, '0')}`,
      name,
      dept: DEPTS[i % DEPTS.length],
      city: CITIES[(i * 5) % CITIES.length],
      level: `P${levelNum}`,
      levelNum,
      salary,
      score,
      progress: 15 + ((i * 19) % 86),
      status: STATUS_LIST[i % STATUS_LIST.length],
      joinDate: `${year}-${month}-${day}`,
      email: `emp${id}@grid-table.dev`,
      project: PROJECTS[i % PROJECTS.length],
      version: 0,
    }
  }
  const costMs = Math.round((performance.now() - t0) * 10) / 10
  return { rows, costMs }
}

const COLUMNS: ColumnDef[] = [
  { key: 'checkbox', title: '', width: 48, sticky: 'left', align: 'center' },
  { key: 'empNo', title: '工号', width: 125, sticky: 'left', sortKey: 'id' },
  { key: 'name', title: '姓名', width: 110, sticky: 'left' },
  { key: 'dept', title: '所属部门', width: 135 },
  { key: 'level', title: '职级', width: 90, sortKey: 'levelNum', align: 'center' },
  { key: 'salary', title: '月薪 (¥)', width: 130, sortKey: 'salary', align: 'right' },
  { key: 'score', title: '绩效分', width: 105, sortKey: 'score', align: 'right' },
  { key: 'progress', title: 'OKR 进度', width: 155, sortKey: 'progress' },
  { key: 'status', title: '状态', width: 100, align: 'center' },
  { key: 'project', title: '当前项目', width: 150 },
  { key: 'city', title: '城市', width: 85, align: 'center' },
  { key: 'joinDate', title: '入职日期', width: 120, sortKey: 'joinDate' },
  { key: 'email', title: '企业邮箱', width: 200 },
  { key: 'actions', title: '操作 (右固定)', width: 185, sticky: 'right', align: 'center' },
]

// 计算左右 sticky 偏移量
const stickyLeftOffsets = new Map<number, number>()
let accLeft = 0
for (let i = 0; i < COLUMNS.length; i += 1) {
  if (COLUMNS[i].sticky === 'left') {
    stickyLeftOffsets.set(i, accLeft)
    accLeft += COLUMNS[i].width
  }
}
const lastLeftStickyCol = 2
const firstRightStickyCol = COLUMNS.length - 1
const stickyColIndices = [0, 1, 2, firstRightStickyCol]

// 接入 @einfach/vue Store 管理交互状态
const demoStore = createStore()
provide(StoreKey, demoStore)
const activeRowIdAtom = atom<number | null>(1)
const checkedIdsAtom = atom<Set<number>>(new Set([1, 3, 5]))
const sortConfigAtom = atom<{ key: SortKey; dir: SortDir }>({ key: 'id', dir: null })

const [activeRowId, setActiveRowId] = useAtom(activeRowIdAtom, { store: demoStore })
const [checkedIds, setCheckedIds] = useAtom(checkedIdsAtom, { store: demoStore })
const [sortConfig, setSortConfig] = useAtom(sortConfigAtom, { store: demoStore })

const initData = generate100kRows(100_000)
/**
 * 核心要点：10 万条数据使用 shallowRef，绝不触发 Vue 递归 Proxy 包装
 */
const allRows = shallowRef<EmployeeRecord[]>(initData.rows)
const initCostMs = ref(initData.costMs)
const lastQueryCostMs = ref(0)
const dataMutationTick = ref(0)

// 筛选条件
const searchKeyword = ref('')
const filterDept = ref('ALL')
const filterStatus = ref<'ALL' | EmployeeRecord['status']>('ALL')
const jumpRowInput = ref(50000)
const detailDrawerRow = shallowRef<EmployeeRecord | null>(null)
const toastMessage = ref('')
let toastTimer: ReturnType<typeof setTimeout> | null = null

const showToast = (msg: string) => {
  toastMessage.value = msg
  if (toastTimer) clearTimeout(toastTimer)
  toastTimer = setTimeout(() => {
    toastMessage.value = ''
  }, 2400)
}

// 过滤 + 排序后的视图数据（10万条纯内存索引计算）
const displayRows = computed<EmployeeRecord[]>(() => {
  void dataMutationTick.value
  const t0 = performance.now()
  const kw = searchKeyword.value.trim().toLowerCase()
  const dept = filterDept.value
  const status = filterStatus.value
  const source = allRows.value

  let result: EmployeeRecord[]
  if (!kw && dept === 'ALL' && status === 'ALL') {
    result = source
  } else {
    result = []
    for (let i = 0; i < source.length; i += 1) {
      const r = source[i]
      if (dept !== 'ALL' && r.dept !== dept) continue
      if (status !== 'ALL' && r.status !== status) continue
      if (
        kw &&
        !r.name.toLowerCase().includes(kw) &&
        !r.empNo.toLowerCase().includes(kw) &&
        !r.project.toLowerCase().includes(kw)
      ) {
        continue
      }
      result.push(r)
    }
  }

  const { key, dir } = sortConfig.value
  if (dir) {
    const mul = dir === 'asc' ? 1 : -1
    const copied = result === source ? source.slice() : result
    copied.sort((a, b) => {
      const va = a[key]
      const vb = b[key]
      if (va === vb) return 0
      return (va < vb ? -1 : 1) * mul
    })
    result = copied
  }

  lastQueryCostMs.value = Math.round((performance.now() - t0) * 10) / 10
  return result
})

const tableRef = ref<VGridTableExpose | null>(null)

const calcRowSize = () => 40
const calcColSize = (colIdx: number) => COLUMNS[colIdx].width

const getHeaderExtraStyle = (_r: number, c: number): CSSProperties | undefined => {
  if (stickyLeftOffsets.has(c)) {
    return {
      position: 'sticky',
      left: `${stickyLeftOffsets.get(c)}px`,
      zIndex: 7,
    }
  }
  if (c === firstRightStickyCol) {
    return {
      position: 'sticky',
      right: '0px',
      zIndex: 7,
    }
  }
  return undefined
}

const getCellExtraStyle = (_r: number, c: number): CSSProperties | undefined => {
  if (stickyLeftOffsets.has(c)) {
    return {
      position: 'sticky',
      left: `${stickyLeftOffsets.get(c)}px`,
      zIndex: 3,
    }
  }
  if (c === firstRightStickyCol) {
    return {
      position: 'sticky',
      right: '0px',
      zIndex: 3,
    }
  }
  return undefined
}

const getHeaderClass = (_r: number, c: number) => {
  const classes: string[] = []
  const col = COLUMNS[c]
  if (col.sortKey) classes.push('col-sortable')
  if (c === lastLeftStickyCol) classes.push('sticky-divider-right')
  if (c === firstRightStickyCol) classes.push('sticky-divider-left')
  return classes.join(' ')
}

const getCellClass = (r: number, c: number) => {
  const row = displayRows.value[r]
  if (!row) return ''
  const classes: string[] = [r % 2 === 0 ? 'row-odd' : 'row-even']
  if (activeRowId.value === row.id) classes.push('row-active')
  if (checkedIds.value.has(row.id)) classes.push('row-checked')
  if (c === lastLeftStickyCol) classes.push('sticky-divider-right')
  if (c === firstRightStickyCol) classes.push('sticky-divider-left')
  return classes.join(' ')
}

/**
 * 精准控制每个单元格内容何时重新执行插槽：
 * 只有该行 id、行版本号 version、或勾选态变化时才重跑该格插槽，滚动过程零重复渲染！
 */
const cellMemoKey = (r: number, c: number) => {
  const row = displayRows.value[r]
  if (!row) return 'empty'
  if (c === 0) {
    return `${row.id}:${checkedIds.value.has(row.id)}`
  }
  return `${row.id}:${row.version}`
}

// 表头点击排序
const onHeaderClick = ({ columnIndex }: { columnIndex: number }) => {
  const col = COLUMNS[columnIndex]
  if (!col.sortKey) return
  const prev = sortConfig.value
  let nextDir: SortDir = 'asc'
  if (prev.key === col.sortKey) {
    nextDir = prev.dir === 'asc' ? 'desc' : prev.dir === 'desc' ? null : 'asc'
  }
  setSortConfig({ key: col.sortKey, dir: nextDir })
}

// 单元格点击选中当前行
const onCellClick = ({ rowIndex }: { rowIndex: number }) => {
  const row = displayRows.value[rowIndex]
  if (row) {
    setActiveRowId(row.id)
  }
}

// 勾选单行
const toggleRowCheck = (rowId: number) => {
  const next = new Set(checkedIds.value)
  if (next.has(rowId)) {
    next.delete(rowId)
  } else {
    next.add(rowId)
  }
  setCheckedIds(next)
}

const isAllVisibleChecked = computed(() => {
  const rows = displayRows.value
  if (rows.length === 0) return false
  // 抽样检查前 200 条避免每次渲染全扫 10 万条，全选时完整写入 Set
  const sampleEnd = Math.min(rows.length, 200)
  for (let i = 0; i < sampleEnd; i += 1) {
    if (!checkedIds.value.has(rows[i].id)) return false
  }
  return checkedIds.value.size >= rows.length
})

const toggleCheckAll = () => {
  const rows = displayRows.value
  if (isAllVisibleChecked.value) {
    setCheckedIds(new Set())
    showToast('已清空全部勾选')
  } else {
    const next = new Set<number>()
    for (let i = 0; i < rows.length; i += 1) {
      next.add(rows[i].id)
    }
    setCheckedIds(next)
    showToast(`已全选当前 ${rows.length.toLocaleString()} 条记录`)
  }
}

// 单行局部操作：涨薪 +¥1,500
const raiseRowSalary = (row: EmployeeRecord) => {
  row.salary += 1500
  row.version += 1
  if (sortConfig.value.dir && sortConfig.value.key === 'salary') {
    dataMutationTick.value += 1
  }
  showToast(`已为 ${row.name} (${row.empNo}) 调薪 +¥1,500 → ¥${row.salary.toLocaleString()}`)
}

// 单行局部操作：循环切换状态
const cycleRowStatus = (row: EmployeeRecord) => {
  const order: EmployeeRecord['status'][] = ['active', 'probation', 'leave']
  const nextStatus = order[(order.indexOf(row.status) + 1) % order.length]
  row.status = nextStatus
  row.version += 1
  if (filterStatus.value !== 'ALL') {
    dataMutationTick.value += 1
  }
  showToast(`${row.name} 状态已更新为「${STATUS_LABEL[nextStatus]}」`)
}

// 批量给已勾选员工调薪
const batchRaiseChecked = () => {
  const ids = checkedIds.value
  if (ids.size === 0) {
    showToast('请先勾选至少一名员工')
    return
  }
  const source = allRows.value
  let updated = 0
  for (let i = 0; i < source.length; i += 1) {
    if (ids.has(source[i].id)) {
      source[i].salary += 2000
      source[i].version += 1
      updated += 1
    }
  }
  if (sortConfig.value.dir && sortConfig.value.key === 'salary') {
    dataMutationTick.value += 1
  }
  showToast(`批量调薪完成：共 ${updated.toLocaleString()} 人月薪 +¥2,000`)
}

// 模拟实时高频行情跳动（每 120ms 随机刷新可见区附近与全局共 30 行）
const liveTickerOn = ref(false)
let tickerTimer: ReturnType<typeof setInterval> | null = null

const toggleLiveTicker = () => {
  liveTickerOn.value = !liveTickerOn.value
  if (liveTickerOn.value) {
    tickerTimer = setInterval(() => {
      const visible = tableRef.value?.visibleRowIndices ?? []
      const rows = displayRows.value
      for (let i = 0; i < visible.length; i += 3) {
        const r = rows[visible[i]]
        if (r) {
          r.progress = ((r.progress + 3) % 100) + 1
          r.score = Math.round((70 + ((r.score * 10 + 7) % 300) / 10) * 10) / 10
          r.version += 1
        }
      }
    }, 150)
  } else if (tickerTimer) {
    clearInterval(tickerTimer)
    tickerTimer = null
  }
}

onBeforeUnmount(() => {
  if (tickerTimer) clearInterval(tickerTimer)
  if (toastTimer) clearTimeout(toastTimer)
})

const jumpToRow = (targetOneBased: number) => {
  const total = displayRows.value.length
  if (total === 0) return
  const clampedIdx = Math.min(total - 1, Math.max(0, targetOneBased - 1))
  jumpRowInput.value = clampedIdx + 1
  tableRef.value?.scrollTo({
    rowIndex: clampedIdx,
    logicalPosition: 'center',
  })
  setActiveRowId(displayRows.value[clampedIdx].id)
}

const openDetail = (row: EmployeeRecord) => {
  detailDrawerRow.value = row
}

const saveDrawerEdit = () => {
  const row = detailDrawerRow.value
  if (!row) return
  row.version += 1
  dataMutationTick.value += 1
  showToast(`已保存 ${row.name} 的修改`)
}
</script>

<template>
  <div class="biz-demo">
    <!-- 顶部筛选与动作工作台 -->
    <div class="control-bar">
      <div class="filter-group">
        <input
          v-model="searchKeyword"
          type="text"
          class="search-input"
          placeholder="搜索 10万条 姓名 / 工号 / 项目..."
        />

        <select v-model="filterDept" class="dept-select">
          <option value="ALL">全部部门 (7)</option>
          <option v-for="d in DEPTS" :key="d" :value="d">{{ d }}</option>
        </select>

        <div class="status-pills">
          <button
            type="button"
            :class="['pill', { active: filterStatus === 'ALL' }]"
            @click="filterStatus = 'ALL'"
          >
            全部
          </button>
          <button
            type="button"
            :class="['pill', { active: filterStatus === 'active' }]"
            @click="filterStatus = 'active'"
          >
            在职
          </button>
          <button
            type="button"
            :class="['pill', { active: filterStatus === 'probation' }]"
            @click="filterStatus = 'probation'"
          >
            试用期
          </button>
          <button
            type="button"
            :class="['pill', { active: filterStatus === 'leave' }]"
            @click="filterStatus = 'leave'"
          >
            休假中
          </button>
        </div>
      </div>

      <div class="action-group">
        <button type="button" class="btn-primary" @click="batchRaiseChecked">
          批量涨薪 +¥2k ({{ checkedIds.size.toLocaleString() }})
        </button>
        <button
          type="button"
          :class="['btn-live', { running: liveTickerOn }]"
          @click="toggleLiveTicker"
        >
          {{ liveTickerOn ? '⏸ 停止实时跳动' : '▶ 实时刷新压测' }}
        </button>

        <div class="jump-group">
          <button type="button" @click="jumpToRow(1)">顶部 #1</button>
          <button type="button" @click="jumpToRow(50000)">中段 #50,000</button>
          <button type="button" @click="jumpToRow(displayRows.length)">末尾 #100k</button>
          <input v-model.number="jumpRowInput" type="number" min="1" :max="displayRows.length" />
          <button type="button" @click="jumpToRow(jumpRowInput)">跳行</button>
        </div>
      </div>
    </div>

    <!-- 实时性能指标条 -->
    <div class="metrics-bar">
      <span>
        总数据量：<strong>{{ allRows.length.toLocaleString() }}</strong> 条（生成耗时
        <strong>{{ initCostMs }}ms</strong>，`shallowRef` 零递归代理）
      </span>
      <span>
        当前匹配：<strong>{{ displayRows.length.toLocaleString() }}</strong> 条（筛选/排序耗时
        <strong>{{ lastQueryCostMs }}ms</strong>）
      </span>
      <span v-if="sortConfig.dir">
        当前排序：<strong>{{ sortConfig.key }} ({{ sortConfig.dir === 'asc' ? '升序 ↑' : '降序 ↓' }})</strong>
        <a href="#" @click.prevent="setSortConfig({ key: 'id', dir: null })">重置</a>
      </span>
      <span v-else class="hint-text">💡 点击带 ⇅ 的表头可对 10 万条数据实时排序，点击行内按钮可局部刷新单行</span>
    </div>

    <!-- 主体表格 + 右侧详情抽屉 -->
    <div class="main-stage">
      <div class="table-card">
        <VGridTable
          ref="tableRef"
          :row-count="displayRows.length"
          :column-count="COLUMNS.length"
          :row-calc-size="calcRowSize"
          :column-calc-size="calcColSize"
          :thead-row-calc-size="() => 42"
          :column-stay-index-list="stickyColIndices"
          :get-header-extra-style="getHeaderExtraStyle"
          :get-cell-extra-style="getCellExtraStyle"
          :get-header-class="getHeaderClass"
          :get-cell-class="getCellClass"
          :cell-memo-key="cellMemoKey"
          @header-click="onHeaderClick"
          @cell-click="onCellClick"
        >
          <!-- 表头插槽 -->
          <template #headerCell="{ columnIndex }">
            <div
              v-if="COLUMNS[columnIndex].key === 'checkbox'"
              class="cell-center"
              @click.stop
            >
              <input
                type="checkbox"
                :checked="isAllVisibleChecked"
                @change="toggleCheckAll"
              />
            </div>
            <div
              v-else
              :class="[
                'header-content',
                COLUMNS[columnIndex].align ? `align-${COLUMNS[columnIndex].align}` : '',
              ]"
            >
              <span>{{ COLUMNS[columnIndex].title }}</span>
              <span v-if="COLUMNS[columnIndex].sortKey" class="sort-indicator">
                <template v-if="sortConfig.key === COLUMNS[columnIndex].sortKey && sortConfig.dir === 'asc'">
                  ▲
                </template>
                <template v-else-if="sortConfig.key === COLUMNS[columnIndex].sortKey && sortConfig.dir === 'desc'">
                  ▼
                </template>
                <template v-else>⇅</template>
              </span>
            </div>
          </template>

          <!-- 表体单元格插槽（配合内层 v-memo，滚动时未变行零插槽重跑） -->
          <template #bodyCell="{ rowIndex, columnIndex }">
            <template v-if="displayRows[rowIndex]">
              <!-- 0: Checkbox -->
              <div
                v-if="COLUMNS[columnIndex].key === 'checkbox'"
                class="cell-center"
                @click.stop
              >
                <input
                  type="checkbox"
                  :checked="checkedIds.has(displayRows[rowIndex].id)"
                  @change="toggleRowCheck(displayRows[rowIndex].id)"
                />
              </div>

              <!-- 1: 工号 -->
              <span v-else-if="COLUMNS[columnIndex].key === 'empNo'" class="mono-code">
                {{ displayRows[rowIndex].empNo }}
              </span>

              <!-- 2: 姓名 -->
              <span v-else-if="COLUMNS[columnIndex].key === 'name'" class="emp-name">
                {{ displayRows[rowIndex].name }}
              </span>

              <!-- 3: 部门 -->
              <span v-else-if="COLUMNS[columnIndex].key === 'dept'" class="dept-tag">
                {{ displayRows[rowIndex].dept }}
              </span>

              <!-- 4: 职级 -->
              <div v-else-if="COLUMNS[columnIndex].key === 'level'" class="cell-center">
                <span class="level-badge">{{ displayRows[rowIndex].level }}</span>
              </div>

              <!-- 5: 月薪 -->
              <div v-else-if="COLUMNS[columnIndex].key === 'salary'" class="cell-right salary-num">
                ¥{{ displayRows[rowIndex].salary.toLocaleString() }}
              </div>

              <!-- 6: 绩效分 -->
              <div
                v-else-if="COLUMNS[columnIndex].key === 'score'"
                :class="[
                  'cell-right',
                  'score-val',
                  displayRows[rowIndex].score >= 90 ? 'score-high' : '',
                ]"
              >
                {{ displayRows[rowIndex].score.toFixed(1) }}
              </div>

              <!-- 7: OKR 进度条 -->
              <div v-else-if="COLUMNS[columnIndex].key === 'progress'" class="progress-wrap">
                <div class="progress-bar">
                  <div
                    class="progress-fill"
                    :style="{ width: `${displayRows[rowIndex].progress}%` }"
                  />
                </div>
                <span class="progress-text">{{ displayRows[rowIndex].progress }}%</span>
              </div>

              <!-- 8: 状态标签 -->
              <div v-else-if="COLUMNS[columnIndex].key === 'status'" class="cell-center">
                <span :class="['status-tag', `status-${displayRows[rowIndex].status}`]">
                  {{ STATUS_LABEL[displayRows[rowIndex].status] }}
                </span>
              </div>

              <!-- 9: 当前项目 -->
              <span v-else-if="COLUMNS[columnIndex].key === 'project'">
                {{ displayRows[rowIndex].project }}
              </span>

              <!-- 10: 城市 -->
              <div v-else-if="COLUMNS[columnIndex].key === 'city'" class="cell-center">
                {{ displayRows[rowIndex].city }}
              </div>

              <!-- 11: 入职日期 -->
              <span v-else-if="COLUMNS[columnIndex].key === 'joinDate'" class="muted-text">
                {{ displayRows[rowIndex].joinDate }}
              </span>

              <!-- 12: 邮箱 -->
              <span v-else-if="COLUMNS[columnIndex].key === 'email'" class="muted-text">
                {{ displayRows[rowIndex].email }}
              </span>

              <!-- 13: 操作按钮列 -->
              <div
                v-else-if="COLUMNS[columnIndex].key === 'actions'"
                class="row-actions"
                @click.stop
              >
                <button type="button" class="link-btn" @click="raiseRowSalary(displayRows[rowIndex])">
                  +涨薪
                </button>
                <button type="button" class="link-btn" @click="cycleRowStatus(displayRows[rowIndex])">
                  状态
                </button>
                <button type="button" class="link-btn" @click="openDetail(displayRows[rowIndex])">
                  编辑
                </button>
              </div>
            </template>
          </template>

          <template #empty>
            <div class="empty-box">
              没有匹配的记录（共检索 100,000 条数据），请调整筛选条件
            </div>
          </template>
        </VGridTable>
      </div>

      <!-- 右侧员工快速编辑面板 -->
      <aside v-if="detailDrawerRow" class="detail-panel">
        <div class="detail-header">
          <strong>员工编辑 ({{ detailDrawerRow.empNo }})</strong>
          <button type="button" class="close-btn" @click="detailDrawerRow = null">✕</button>
        </div>
        <div class="detail-form">
          <label>
            姓名
            <input v-model="detailDrawerRow.name" type="text" @input="saveDrawerEdit" />
          </label>
          <label>
            部门
            <select v-model="detailDrawerRow.dept" @change="saveDrawerEdit">
              <option v-for="d in DEPTS" :key="d" :value="d">{{ d }}</option>
            </select>
          </label>
          <label>
            月薪 (¥)
            <input v-model.number="detailDrawerRow.salary" type="number" step="500" @input="saveDrawerEdit" />
          </label>
          <label>
            OKR 进度 ({{ detailDrawerRow.progress }}%)
            <input
              v-model.number="detailDrawerRow.progress"
              type="range"
              min="0"
              max="100"
              @input="saveDrawerEdit"
            />
          </label>
          <p class="drawer-tip">修改上方字段会递增该行 version，表格对应单元格实时局部同步更新。</p>
        </div>
      </aside>
    </div>

    <div v-if="toastMessage" class="floating-toast">{{ toastMessage }}</div>
  </div>
</template>

<style scoped>
.biz-demo {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
  gap: 10px;
  position: relative;
}

.control-bar {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  padding: 10px 14px;
  background: #fff;
  border: 1px solid #e2e8f0;
  border-radius: 8px;
}

.filter-group,
.action-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.search-input {
  width: 220px;
  padding: 6px 10px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  font-size: 13px;
}

.dept-select {
  padding: 6px 8px;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  font-size: 13px;
  background: #fff;
}

.status-pills {
  display: inline-flex;
  background: #f1f5f9;
  padding: 2px;
  border-radius: 6px;
}

.pill {
  border: none;
  background: transparent;
  padding: 4px 10px;
  border-radius: 5px;
  font-size: 12px;
  color: #475569;
  cursor: pointer;
}

.pill.active {
  background: #fff;
  color: #0f172a;
  font-weight: 600;
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}

.btn-primary {
  padding: 6px 12px;
  background: #2563eb;
  color: #fff;
  border: none;
  border-radius: 6px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
}

.btn-primary:hover {
  background: #1d4ed8;
}

.btn-live {
  padding: 6px 12px;
  background: #f8fafc;
  color: #0f172a;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  font-size: 12px;
  cursor: pointer;
}

.btn-live.running {
  background: #ecfdf5;
  color: #047857;
  border-color: #6ee7b7;
  font-weight: 600;
}

.jump-group {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.jump-group button {
  padding: 5px 8px;
  border: 1px solid #cbd5e1;
  background: #fff;
  border-radius: 5px;
  font-size: 12px;
  cursor: pointer;
}

.jump-group button:hover {
  background: #f1f5f9;
}

.jump-group input {
  width: 72px;
  padding: 4px 6px;
  border: 1px solid #cbd5e1;
  border-radius: 5px;
  font-size: 12px;
}

.metrics-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 18px;
  align-items: center;
  font-size: 12px;
  color: #475569;
  padding: 0 4px;
}

.metrics-bar strong {
  color: #0f172a;
}

.hint-text {
  color: #64748b;
}

.main-stage {
  display: flex;
  flex: 1;
  min-height: 0;
  gap: 12px;
}

.table-card {
  flex: 1;
  min-width: 0;
  background: #fff;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  overflow: hidden;
}

:deep(.v-grid-thead-cell) {
  background: #f8fafc;
  color: #0f172a;
  font-weight: 600;
  font-size: 13px;
  padding: 0 10px;
  border-right: 1px solid #e2e8f0;
  border-bottom: 1px solid #cbd5e1;
  user-select: none;
}

:deep(.col-sortable) {
  cursor: pointer;
}

:deep(.col-sortable:hover) {
  background: #f1f5f9;
}

.header-content {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  gap: 4px;
}

.align-center {
  justify-content: center;
}

.align-right {
  justify-content: flex-end;
}

.sort-indicator {
  font-size: 11px;
  color: #64748b;
}

:deep(.v-grid-tbody-cell) {
  font-size: 13px;
  color: #1e293b;
  padding: 0 10px;
  border-right: 1px solid #f1f5f9;
  border-bottom: 1px solid #f1f5f9;
}

:deep(.row-odd) {
  background: #ffffff;
}

:deep(.row-even) {
  background: #fcfdff;
}

:deep(.row-checked) {
  background: #f0f9ff !important;
}

:deep(.row-active) {
  background: #eff6ff !important;
}

:deep(.sticky-divider-right) {
  box-shadow: 4px 0 8px -4px rgba(15, 23, 42, 0.14);
  border-right: 1px solid #cbd5e1 !important;
}

:deep(.sticky-divider-left) {
  box-shadow: -4px 0 8px -4px rgba(15, 23, 42, 0.14);
  border-left: 1px solid #cbd5e1;
}

.cell-center {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
}

.cell-right {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  width: 100%;
  font-variant-numeric: tabular-nums;
}

.mono-code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 12px;
  color: #475569;
}

.emp-name {
  font-weight: 600;
  color: #0f172a;
}

.dept-tag {
  color: #334155;
}

.level-badge {
  background: #eef2ff;
  color: #4338ca;
  font-weight: 600;
  font-size: 11px;
  padding: 2px 7px;
  border-radius: 4px;
}

.salary-num {
  font-weight: 600;
  color: #0f172a;
}

.score-val {
  color: #475569;
}

.score-high {
  color: #059669;
  font-weight: 700;
}

.progress-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
}

.progress-bar {
  flex: 1;
  height: 6px;
  background: #e2e8f0;
  border-radius: 999px;
  overflow: hidden;
}

.progress-fill {
  height: 100%;
  background: linear-gradient(90deg, #3b82f6, #2563eb);
  border-radius: 999px;
}

.progress-text {
  font-size: 11px;
  color: #64748b;
  width: 32px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.status-tag {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
  font-weight: 500;
}

.status-active {
  background: #dcfce7;
  color: #15803d;
}

.status-probation {
  background: #fef3c7;
  color: #b45309;
}

.status-leave {
  background: #f1f5f9;
  color: #64748b;
}

.muted-text {
  color: #64748b;
  font-size: 12px;
}

.row-actions {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  width: 100%;
}

.link-btn {
  border: 1px solid #e2e8f0;
  background: #fff;
  color: #2563eb;
  border-radius: 4px;
  padding: 2px 6px;
  font-size: 11px;
  cursor: pointer;
}

.link-btn:hover {
  background: #eff6ff;
  border-color: #bfdbfe;
}

.empty-box {
  padding: 48px;
  text-align: center;
  color: #64748b;
  font-size: 14px;
}

.detail-panel {
  width: 270px;
  background: #fff;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.detail-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 14px;
  border-bottom: 1px solid #f1f5f9;
  padding-bottom: 8px;
}

.close-btn {
  border: none;
  background: transparent;
  cursor: pointer;
  color: #64748b;
  font-size: 14px;
}

.detail-form {
  display: flex;
  flex-direction: column;
  gap: 10px;
  font-size: 12px;
  color: #334155;
}

.detail-form label {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.detail-form input[type='text'],
.detail-form input[type='number'],
.detail-form select {
  padding: 6px 8px;
  border: 1px solid #cbd5e1;
  border-radius: 5px;
  font-size: 13px;
}

.drawer-tip {
  margin: 4px 0 0;
  color: #64748b;
  line-height: 1.5;
}

.floating-toast {
  position: fixed;
  bottom: 24px;
  right: 24px;
  background: #0f172a;
  color: #fff;
  padding: 10px 16px;
  border-radius: 8px;
  font-size: 13px;
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.22);
  z-index: 50;
}
</style>
