import type { Mys } from '#interface'

class ListData {
  data_type: string
  count: number
  data_name: string

  constructor(data: Mys.Monthly['month_data']['list'][number]) {
    this.data_type = data.data_type
    this.count = data.count
    this.data_name = data.data_name
  }

}

class IncomeComponents {
  action: string
  num: number
  percent: number

  constructor(data: Mys.Monthly['month_data']['income_components'][number]) {
    this.action = data.action
    this.num = data.num
    this.percent = data.percent
  }

  get name() {
    switch (this.action) {
      case 'daily_activity_rewards':
        return '日常活跃奖励'
      case 'growth_rewards':
        return '成长奖励'
      case 'event_rewards':
        return '活动奖励'
      case 'hollow_rewards':
        return '迷宫&空洞奖励'
      case 'shiyu_rewards':
        return '式舆&危局奖励'
      case 'mail_rewards':
        return '邮件奖励'
      case 'other_rewards':
        return '其他奖励'
      default:
        return '未知奖励'
    }
  }

}

class MonthData {
  list: ListData[]
  income_components: IncomeComponents[]

  constructor(data: Mys.Monthly['month_data']) {
    this.list = (data.list ?? []).map(item => new ListData(item))
    this.income_components = (data.income_components ?? []).map(
      item => new IncomeComponents(item)
    )
  }

  get overview() {
    return {
      poly:
        this.list.find(item => item.data_type === 'PolychromesData')?.count ||
        0,
      tape:
        this.list.find(item => item.data_type === 'MatserTapeData')?.count || 0,
      boopon:
        this.list.find(item => item.data_type === 'BooponsData')?.count || 0,
    }
  }

}

export class Monthly {
  uid: string
  region: string
  current_month: string
  data_month: string
  month_data: MonthData
  optional_month: string[]

  constructor(data: Mys.Monthly) {
    this.uid = data.uid
    this.region = data.region
    this.current_month = data.current_month
    this.data_month = data.data_month
    this.month_data = new MonthData(data.month_data)
    this.optional_month = data.optional_month
  }

  get query_month() {
    const month = +this.data_month.slice(-2)
    return `${month}月`
  }

  get query_full_date() {
    return `${this.data_month.slice(0, 4)}年${this.query_month}`
  }

}

/** 收入来源在各月的顺序不同，按 action 对齐，缺少的项目与实际为零的项目分开显示。 */
export function buildMonthlySummary(records: Mys.Monthly[]) {
  const totals = { poly: 0, tape: 0, boopon: 0 }
  const categories = new Map<string, { action: string, name: string, amount: number }>()
  const months = records.filter(record => record?.month_data && record.data_month)
    .sort((a, b) => Number(b.data_month) - Number(a.data_month))
    .map(record => {
      const data = new MonthData(record.month_data)
      const income = data.overview
      totals.poly += income.poly
      totals.tape += income.tape
      totals.boopon += income.boopon
      const components = new Map<string, IncomeComponents>()
      for (const item of data.income_components) {
        const { action, name, num } = item
        components.set(action, item)
        const category = categories.get(action) ?? { action, name, amount: 0 }
        category.amount += num
        categories.set(action, category)
      }
      const date = record.data_month.slice(0, 4) + '.' + record.data_month.slice(-2)
      return { date, ...income, components }
    })
  if (!months.length) return null

  const sources = [...categories.values()].sort((a, b) => b.amount - a.amount)
  const peak = Math.max(...months.map(item => item.poly))
  const rows = months.map(({ components, ...month }) => ({
    ...month,
    width: peak > 0 ? month.poly / peak * 100 : 0,
    sources: sources.map(source => components.get(source.action) ?? null)
  }))
  const range = rows.length === 1 ? rows[0].date : rows.at(-1)!.date + ' – ' + rows[0].date
  return { totals, range, sources, rows }
}
