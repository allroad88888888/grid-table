import type { ViewColumn } from '@grid-table-vue/view'

export interface OrderRecord {
  id: number
  region: string
  city: string
  customer: string
  category: string
  amount: number
  margin: number
  status: string
  owner: string
  children?: OrderRecord[]
}

const REGIONS = ['华东大区', '华北大区', '华南大区', '西南大区', '西北大区']
const CITIES: Record<string, string[]> = {
  华东大区: ['上海', '杭州', '南京', '苏州'],
  华北大区: ['北京', '天津', '青岛', '济南'],
  华南大区: ['深圳', '广州', '厦门', '佛山'],
  西南大区: ['成都', '重庆', '昆明', '贵阳'],
  西北大区: ['西安', '兰州', '银川', '乌鲁木齐'],
}
const CATEGORIES = ['企业云', '数据中台', 'AI 平台', '安全审计', '工业互联']
const STATUSES = ['已签约', '执行中', '待回款', '已完成']
const OWNERS = ['林明', '周婷', '陈涛', '赵雪', '王凯', '吴凡']

export function buildFlatOrderRows(count: number): OrderRecord[] {
  const rows = new Array<OrderRecord>(count)
  for (let i = 0; i < count; i += 1) {
    const region = REGIONS[Math.floor(i / 15) % REGIONS.length]
    const cityList = CITIES[region]
    const city = cityList[i % cityList.length]
    const category = CATEGORIES[i % CATEGORIES.length]
    const status = STATUSES[i % STATUSES.length]
    const owner = OWNERS[i % OWNERS.length]
    rows[i] = {
      id: i + 1,
      region,
      city,
      customer: `${city}${category}客户-${String(i + 1).padStart(5, '0')}`,
      category,
      amount: 12000 + ((i * 7919) % 480000),
      margin: Number((18 + ((i * 37) % 450) / 10).toFixed(1)),
      status,
      owner,
    }
  }
  return rows
}

export function buildTreeOrderRows(): OrderRecord[] {
  let idSeq = 1
  return REGIONS.map((region) => {
    const cityNodes: OrderRecord[] = CITIES[region].map((city) => {
      const leafOrders: OrderRecord[] = Array.from({ length: 4 }, (_, k) => ({
        id: idSeq++,
        region,
        city,
        customer: `${city}核心订单 #${k + 1}`,
        category: CATEGORIES[(idSeq + k) % CATEGORIES.length],
        amount: 45000 + ((idSeq * 3571) % 180000),
        margin: Number((22 + ((idSeq * 19) % 350) / 10).toFixed(1)),
        status: STATUSES[idSeq % STATUSES.length],
        owner: OWNERS[idSeq % OWNERS.length],
      }))
      return {
        id: idSeq++,
        region: `${city}分部`,
        city,
        customer: `${city}业务汇总（${leafOrders.length} 笔）`,
        category: '区域汇总',
        amount: leafOrders.reduce((s, r) => s + r.amount, 0),
        margin: 32.5,
        status: '执行中',
        owner: OWNERS[idSeq % OWNERS.length],
        children: leafOrders,
      }
    })
    return {
      id: idSeq++,
      region,
      city: '大区总部',
      customer: `${region}总览（${cityNodes.length} 个城市）`,
      category: '大区汇总',
      amount: cityNodes.reduce((s, r) => s + r.amount, 0),
      margin: 34.2,
      status: '已签约',
      owner: '大区总监',
      children: cityNodes,
    }
  })
}

export const ORDER_DEMO_COLUMNS: ViewColumn<OrderRecord>[] = [
  {
    key: 'region',
    title: '大区（右键可固定/隐藏）',
    dataIndex: 'region',
    width: 150,
    fixed: 'left',
    sorter: true,
    filterType: 'select',
    enabledExpand: true,
  },
  {
    key: 'customer',
    title: '客户 / 订单名称',
    dataIndex: 'customer',
    width: 220,
    sorter: true,
    filterType: 'text',
  },
  {
    key: 'bizGroup',
    title: '业务维度',
    children: [
      { key: 'city', title: '城市', dataIndex: 'city', width: 100, sorter: true, filterType: 'select' },
      { key: 'category', title: '产品线', dataIndex: 'category', width: 120, sorter: true, filterType: 'select' },
      { key: 'owner', title: '负责人', dataIndex: 'owner', width: 100, sorter: true, filterType: 'text' },
    ],
  },
  {
    key: 'financeGroup',
    title: '财务指标',
    children: [
      {
        key: 'amount',
        title: '合同额 (¥)',
        dataIndex: 'amount',
        width: 130,
        align: 'right',
        sorter: true,
        filterType: 'number',
        valueParser: ({ rawValue, oldValue }) => {
          const parsed = Number(rawValue.replace(/,/g, ''))
          return Number.isFinite(parsed) ? parsed : oldValue
        },
      },
      {
        key: 'margin',
        title: '毛利率 (%)',
        dataIndex: 'margin',
        width: 110,
        align: 'right',
        sorter: true,
        filterType: 'number',
        valueParser: ({ rawValue, oldValue }) => {
          const parsed = Number(rawValue)
          return Number.isFinite(parsed) ? parsed : oldValue
        },
      },
    ],
  },
  {
    key: 'status',
    title: '状态',
    dataIndex: 'status',
    width: 110,
    align: 'center',
    fixed: 'right',
    filterType: 'select',
  },
]
