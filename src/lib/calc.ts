/**
 * Výpočty controllingu. Čisté funkce bez přístupu k databázi, aby šly testovat.
 *
 * Pravidla:
 * - Výnos T&M = hodiny × sazba (projektu, jinak prodejní sazba člověka).
 * - Výnos fixní ceny = cena × hodiny v období / max(rozpočet hodin, odpracováno celkem).
 * - Mzda HPP se počítá celá (platí se i bez hodin), OSVČ a DPP podle hodin.
 * - Aktuální měsíc se počítá poměrně do dneška (kapacita, mzdy, pravidelné náklady).
 */
import { addMonths, monthRange, workdays } from './calendar'
import type { Budget, Cost, Employee, Invoice, Milestone, MonthlyHours, Org, Project } from './types'

export interface Data {
  org: Pick<Org, 'levy_pct' | 'target_util_pct'>
  employees: Employee[]
  projects: Project[]
  budgets: Budget[]
  hours: MonthlyHours[]
  costs: Cost[]
  invoices: Invoice[]
  milestones: Milestone[]
  today: string
}

const ym = (s: string) => s.slice(0, 7)
const n = (v: unknown) => Number(v) || 0

export const isInternal = (p?: Project) => !p || p.type === 'internal'
export const isHPP = (e: Employee) => e.contract === 'HPP'

export function activeIn(e: Employee, m: string) {
  return (!e.start_date || ym(e.start_date) <= m) && (!e.end_date || ym(e.end_date) >= m)
}

/** Podíl měsíce, který už proběhl: minulé 1, budoucí 0, aktuální podle pracovních dnů. */
export function monthFraction(m: string, today: string) {
  const cur = ym(today)
  if (m < cur) return 1
  if (m > cur) return 0
  const all = workdays(m)
  return all ? workdays(m, today) / all : 1
}

export const monthlyCost = (e: Employee, levyPct: number) => n(e.salary) * (1 + levyPct / 100) + n(e.benefits)

export function costRate(e: Employee, levyPct: number) {
  if (!isHPP(e)) return n(e.hour_cost)
  return monthlyCost(e, levyPct) / Math.max(1, (n(e.week_hours || 40) * 52) / 12)
}

/** Plná kapacita měsíce v hodinách (pro plánování). */
export const fullCapacity = (e: Employee, m: string) => (activeIn(e, m) ? (workdays(m) * n(e.week_hours || 40)) / 5 : 0)

export function costInMonth(c: Cost, m: string) {
  const cm = ym(c.start_date)
  const um = c.end_date ? ym(c.end_date) : ''
  if (m < cm || (um && m > um)) return 0
  if (c.recurrence === 'month') return n(c.amount)
  if (c.recurrence === 'year') return n(c.amount) / 12
  return m === cm ? n(c.amount) : 0
}

export class Ctx {
  emp = new Map<string, Employee>()
  proj = new Map<string, Project>()
  budget = new Map<string, number>()
  budgetByDisc = new Map<string, Map<string, number>>()
  lifeHours = new Map<string, number>()
  lifeCost = new Map<string, number>()
  constructor(public d: Data) {
    d.employees.forEach((e) => this.emp.set(e.id, e))
    d.projects.forEach((p) => this.proj.set(p.id, p))
    for (const b of d.budgets) {
      this.budget.set(b.project_id, (this.budget.get(b.project_id) || 0) + n(b.hours))
      if (!this.budgetByDisc.has(b.project_id)) this.budgetByDisc.set(b.project_id, new Map())
      this.budgetByDisc.get(b.project_id)!.set(b.discipline_id, n(b.hours))
    }
    for (const h of d.hours) {
      const e = this.emp.get(h.employee_id)
      this.lifeHours.set(h.project_id, (this.lifeHours.get(h.project_id) || 0) + n(h.hours))
      this.lifeCost.set(h.project_id, (this.lifeCost.get(h.project_id) || 0) + n(h.hours) * (e ? this.rateCost(e) : 0))
    }
  }
  levy() { return n(this.d.org.levy_pct) }
  rateCost(e: Employee) { return costRate(e, this.levy()) }
  sellRate(p: Project, e?: Employee) { return n(p.rate) || n(e?.bill_rate) }
  budgetH(p: Project) { return this.budget.get(p.id) || 0 }
  frac(m: string) { return monthFraction(m, this.d.today) }
  capacity(e: Employee, m: string) { return fullCapacity(e, m) * this.frac(m) }
  /** Výnos z hodin `h` člověka `e` na projektu `p`. */
  revenue(p: Project, e: Employee | undefined, h: number) {
    if (isInternal(p)) return 0
    if (p.type === 'tm') return h * this.sellRate(p, e)
    const base = Math.max(this.budgetH(p), this.lifeHours.get(p.id) || 0)
    return base ? (n(p.value) * h) / base : 0
  }
}

export interface MonthAgg { rev: number; pers: number; dir: number; ovh: number; bill: number; cap: number }
export interface Summary {
  months: string[]
  mon: Record<string, MonthAgg>
  emp: Record<string, { hours: number; bill: number; abs: number; internal: number; cap: number }>
  proj: Record<string, { hours: number; cost: number; rev: number; dir: number; disc: Record<string, number>; emp: Record<string, number> }>
  disc: Record<string, number>
  cat: Record<string, number>
  tot: {
    rev: number; pers: number; dir: number; ovh: number; bill: number; cap: number; lab: number
    cost: number; profit: number; util: number; realRate: number; breakEven: number
  }
}

export function summarize(d: Data, from: string, to: string): Summary {
  const c = new Ctx(d)
  const months = monthRange(from, to)
  const S: Summary = {
    months, mon: {}, emp: {}, proj: {}, disc: {}, cat: {},
    tot: { rev: 0, pers: 0, dir: 0, ovh: 0, bill: 0, cap: 0, lab: 0, cost: 0, profit: 0, util: NaN, realRate: 0, breakEven: 0 },
  }
  for (const m of months) S.mon[m] = { rev: 0, pers: 0, dir: 0, ovh: 0, bill: 0, cap: 0 }
  for (const p of d.projects) S.proj[p.id] = { hours: 0, cost: 0, rev: 0, dir: 0, disc: {}, emp: {} }
  for (const e of d.employees) {
    const r = (S.emp[e.id] = { hours: 0, bill: 0, abs: 0, internal: 0, cap: 0 })
    for (const m of months) {
      const cap = c.capacity(e, m)
      r.cap += cap
      if (e.kind !== 'admin') S.mon[m].cap += cap
      if (isHPP(e) && activeIn(e, m)) S.mon[m].pers += monthlyCost(e, c.levy()) * c.frac(m)
    }
  }
  for (const h of d.hours) {
    const m = ym(h.month)
    const mo = S.mon[m]
    if (!mo) continue
    const p = c.proj.get(h.project_id), e = c.emp.get(h.employee_id), hrs = n(h.hours)
    const cr = e ? c.rateCost(e) : 0
    const re = S.emp[h.employee_id]
    if (re) {
      re.hours += hrs
      if (p && !isInternal(p)) re.bill += hrs
      else if (p?.is_absence) re.abs += hrs
      else re.internal += hrs
    }
    if (e && !isHPP(e)) mo.pers += hrs * cr
    if (!p) continue
    const rp = S.proj[p.id]
    const dk = h.discipline_id || '—'
    rp.hours += hrs
    rp.cost += hrs * cr
    rp.disc[dk] = (rp.disc[dk] || 0) + hrs
    rp.emp[h.employee_id] = (rp.emp[h.employee_id] || 0) + hrs
    if (!isInternal(p)) {
      S.disc[dk] = (S.disc[dk] || 0) + hrs
      mo.bill += hrs
      S.tot.lab += hrs * cr
      const rv = c.revenue(p, e, hrs)
      rp.rev += rv
      mo.rev += rv
    }
  }
  for (const cost of d.costs) {
    for (const m of months) {
      const v = costInMonth(cost, m) * (cost.recurrence === 'none' ? 1 : c.frac(m))
      if (!v) continue
      const k = cost.category_id || '—'
      S.cat[k] = (S.cat[k] || 0) + v
      const p = cost.project_id ? c.proj.get(cost.project_id) : undefined
      if (p && !isInternal(p)) { S.mon[m].dir += v; S.proj[p.id].dir += v } else S.mon[m].ovh += v
    }
  }
  const t = S.tot
  for (const m of months) {
    const o = S.mon[m]
    t.rev += o.rev; t.pers += o.pers; t.dir += o.dir; t.ovh += o.ovh; t.bill += o.bill; t.cap += o.cap
  }
  t.cost = t.pers + t.dir + t.ovh
  t.profit = t.rev - t.cost
  t.util = t.cap ? t.bill / t.cap : NaN
  t.realRate = t.bill ? t.rev / t.bill : 0
  t.breakEven = t.bill ? t.cost / t.bill : 0
  return S
}

export type HealthTag = 'ok' | 'watch' | 'over' | 'lowmargin' | 'done' | 'offer'
export interface Health {
  budgetH: number; hours: number; cost: number; direct: number; spent: number; progress: number
  revenue: number; eac: number; margin: number; tag: HealthTag; invoiced: number; earned: number; unbilled: number
}

/** Stav projektu za celou dobu trvání. */
export function projectHealth(d: Data, p: Project, c = new Ctx(d)): Health {
  const bh = c.budgetH(p)
  const hours = c.lifeHours.get(p.id) || 0
  const cost = c.lifeCost.get(p.id) || 0
  const spent = bh ? hours / bh : NaN
  const progress = n(p.progress_pct) / 100
  const cur = ym(d.today)
  const direct = d.costs.filter((x) => x.project_id === p.id)
    .reduce((s, x) => s + monthRange(ym(x.start_date), cur).reduce((a, m) => a + costInMonth(x, m), 0), 0)
  let revenue = 0
  if (p.type === 'tm') for (const h of d.hours) { if (h.project_id === p.id) revenue += n(h.hours) * c.sellRate(p, c.emp.get(h.employee_id)) }
  else revenue = n(p.value)
  const eac = p.type === 'tm' ? cost + direct : progress > 0 ? (cost + direct) / progress : NaN
  const margin = p.type === 'tm'
    ? (revenue ? (revenue - cost - direct) / revenue : NaN)
    : (n(p.value) && Number.isFinite(eac) ? (n(p.value) - eac) / n(p.value) : NaN)
  let tag: HealthTag = 'ok'
  if (p.status === 'done') tag = 'done'
  else if (p.status === 'offer') tag = 'offer'
  else if (p.type === 'fixed' && Number.isFinite(spent) && (spent > 1 || spent - progress > 0.15)) tag = 'over'
  else if (p.type === 'fixed' && Number.isFinite(spent) && spent - progress > 0.05) tag = 'watch'
  else if (Number.isFinite(margin) && margin < 0.1) tag = 'lowmargin'
  const invoiced = d.invoices.filter((i) => i.project_id === p.id).reduce((s, i) => s + n(i.amount), 0)
  const earned = p.type === 'tm' ? revenue : n(p.value) * Math.min(1, bh ? hours / Math.max(bh, hours) : progress)
  return { budgetH: bh, hours, cost, direct, spent, progress, revenue, eac, margin, tag, invoiced, earned, unbilled: earned - invoiced }
}

export const TAG_LABEL: Record<HealthTag, [string, string]> = {
  ok: ['t-ok', 'V pořádku'], watch: ['t-w', 'Sledovat'], over: ['t-r', 'Překročení'],
  lowmargin: ['t-w', 'Nízká marže'], done: ['t-n', 'Dokončeno'], offer: ['t-n', 'Nabídka'],
}

export interface BillItem { project: Project; what: string; amount: number; date: string; period?: string; milestoneId?: string; current?: boolean }

/** Co je potřeba vyfakturovat: nevyfakturované milníky a odvedená práce za poslední měsíce. */
export function billingPlan(d: Data, c = new Ctx(d)): BillItem[] {
  const cur = ym(d.today)
  const out: BillItem[] = []
  for (const p of d.projects) {
    if (isInternal(p) || p.status === 'offer') continue
    if (p.billing === 'monthly') {
      for (const m of monthRange(addMonths(cur, -3), cur)) {
        let a = 0
        for (const h of d.hours) if (h.project_id === p.id && ym(h.month) === m) a += c.revenue(p, c.emp.get(h.employee_id), n(h.hours))
        a -= d.invoices.filter((i) => i.project_id === p.id && i.period && ym(i.period) === m).reduce((s, i) => s + n(i.amount), 0)
        const [y, mm] = m.split('-').map(Number)
        const last = new Date(y, mm, 0).getDate()
        if (a > 500) out.push({ project: p, what: 'Práce za měsíc', amount: Math.round(a), date: `${m}-${last}`, period: m, current: m === cur })
      }
    } else {
      for (const ms of d.milestones) if (ms.project_id === p.id && !ms.invoice_id)
        out.push({ project: p, what: ms.name, amount: n(ms.amount), date: ms.due_date || '', milestoneId: ms.id })
    }
  }
  return out.sort((a, b) => (a.date || '9').localeCompare(b.date || '9'))
}

export type PeriodKey = 'm' | 'pm' | 'q' | 'ytd' | '12' | 'c'
export const PERIODS: [PeriodKey, string][] = [
  ['m', 'Tento měsíc'], ['pm', 'Minulý měsíc'], ['q', 'Toto čtvrtletí'], ['ytd', 'Od začátku roku'], ['12', 'Posledních 12 měsíců'], ['c', 'Vlastní'],
]
export function periodRange(key: string, today: string, from?: string, to?: string): [string, string] {
  const cur = ym(today), y = cur.slice(0, 4)
  switch (key) {
    case 'm': return [cur, cur]
    case 'pm': { const m = addMonths(cur, -1); return [m, m] }
    case 'q': { const q = Math.floor((+cur.slice(5) - 1) / 3) * 3 + 1; const s = `${y}-${String(q).padStart(2, '0')}`; return [s, addMonths(s, 2)] }
    case '12': return [addMonths(cur, -11), cur]
    case 'c': if (from && to && /^\d{4}-\d{2}$/.test(from) && /^\d{4}-\d{2}$/.test(to)) return from <= to ? [from, to] : [to, from]; return [cur, cur]
    default: return [`${y}-01`, cur]
  }
}

/* ───────────────────────── Reporting ───────────────────────── */

/**
 * Jeden řádek „datové kostky“ pro reporty: hodiny člověka na projektu v měsíci
 * (s výnosem a nákladem práce), nebo přímý náklad projektu v měsíci.
 */
export interface Fact {
  month: string
  employee_id: string | null
  project_id: string | null
  discipline_id: string | null
  category_id: string | null
  client: string | null
  ptype: Project['type'] | null
  pm_id: string | null
  h: number // hodiny
  bh: number // fakturovatelné hodiny
  rev: number // výnos
  lab: number // náklad práce
  dir: number // přímé náklady projektu
}

/** Všechna data za období rozložená na fakta. Režie a mzdy bez hodin sem nepatří (nejsou přiřaditelné). */
export function facts(d: Data, from: string, to: string, c = new Ctx(d)): Fact[] {
  const out: Fact[] = []
  for (const h of d.hours) {
    const m = ym(h.month)
    if (m < from || m > to) continue
    const p = c.proj.get(h.project_id), e = c.emp.get(h.employee_id), hrs = n(h.hours)
    const billable = !!p && !isInternal(p)
    out.push({
      month: m, employee_id: h.employee_id, project_id: h.project_id, discipline_id: h.discipline_id, category_id: null,
      client: p?.client_name || null, ptype: p?.type ?? null, pm_id: p?.pm_id ?? null,
      h: hrs, bh: billable ? hrs : 0, rev: p ? c.revenue(p, e, hrs) : 0, lab: hrs * (e ? c.rateCost(e) : 0), dir: 0,
    })
  }
  for (const cost of d.costs) {
    const p = cost.project_id ? c.proj.get(cost.project_id) : undefined
    if (!p || isInternal(p)) continue
    for (const m of monthRange(from, to)) {
      const v = costInMonth(cost, m) * (cost.recurrence === 'none' ? 1 : c.frac(m))
      if (!v) continue
      out.push({
        month: m, employee_id: null, project_id: p.id, discipline_id: null, category_id: cost.category_id,
        client: p.client_name || null, ptype: p.type, pm_id: p.pm_id, h: 0, bh: 0, rev: 0, lab: 0, dir: v,
      })
    }
  }
  return out
}

export type Dim = 'project' | 'client' | 'employee' | 'discipline' | 'ptype' | 'pm' | 'month' | 'quarter' | 'year' | 'category'
export const DIMS: [Dim, string][] = [
  ['project', 'Projekt'], ['client', 'Klient'], ['employee', 'Člověk'], ['discipline', 'Disciplína'], ['ptype', 'Typ zakázky'],
  ['pm', 'Vedoucí projektu'], ['month', 'Měsíc'], ['quarter', 'Čtvrtletí'], ['year', 'Rok'], ['category', 'Kategorie přímého nákladu'],
]
export type Metric = 'h' | 'bh' | 'rev' | 'lab' | 'dir' | 'contrib' | 'margin' | 'rate' | 'billshare'
/** [klíč, název, jednotka] */
export const METRICS: [Metric, string, 'h' | 'kc' | 'pct' | 'kch'][] = [
  ['h', 'Hodiny celkem', 'h'], ['bh', 'Fakturovatelné hodiny', 'h'], ['rev', 'Výnos', 'kc'], ['lab', 'Náklad práce', 'kc'],
  ['dir', 'Přímé náklady', 'kc'], ['contrib', 'Příspěvek (výnos − práce − přímé)', 'kc'], ['margin', 'Marže projektu %', 'pct'],
  ['rate', 'Realizovaná sazba (Kč/h)', 'kch'], ['billshare', 'Podíl fakturovatelných hodin', 'pct'],
]

export const dimKey = (f: Fact, dim: Dim): string => {
  switch (dim) {
    case 'project': return f.project_id ?? '—'
    case 'client': return f.client ?? '—'
    case 'employee': return f.employee_id ?? '—'
    case 'discipline': return f.discipline_id ?? '—'
    case 'ptype': return f.ptype ?? '—'
    case 'pm': return f.pm_id ?? '—'
    case 'month': return f.month
    case 'quarter': return `${f.month.slice(0, 4)} Q${Math.floor((+f.month.slice(5, 7) - 1) / 3) + 1}`
    case 'year': return f.month.slice(0, 4)
    case 'category': return f.category_id ?? '—'
  }
}

export interface Agg { h: number; bh: number; rev: number; lab: number; dir: number }
const zero = (): Agg => ({ h: 0, bh: 0, rev: 0, lab: 0, dir: 0 })
const add = (a: Agg, f: Agg) => { a.h += f.h; a.bh += f.bh; a.rev += f.rev; a.lab += f.lab; a.dir += f.dir }

/** Hodnota metriky ze součtů. Poměrové metriky se počítají až ze součtů, ne průměrem řádků. */
export function metricValue(a: Agg, m: Metric): number {
  switch (m) {
    case 'contrib': return a.rev - a.lab - a.dir
    case 'margin': return a.rev ? (a.rev - a.lab - a.dir) / a.rev : NaN
    case 'rate': return a.bh ? a.rev / a.bh : NaN
    case 'billshare': return a.h ? a.bh / a.h : NaN
    default: return a[m]
  }
}

export type Filters = Partial<Record<Dim, string>>
export interface Pivot {
  cols: string[]
  rows: { key: string; cells: Record<string, Agg>; total: Agg }[]
  colTotals: Record<string, Agg>
  total: Agg
}

/** Kontingenční tabulka: řádky podle `row`, volitelně sloupce podle `col`, s filtry. */
export function pivot(fs: Fact[], row: Dim, col: Dim | null, filters: Filters = {}): Pivot {
  const flt = Object.entries(filters).filter(([, v]) => v) as [Dim, string][]
  const rows = new Map<string, { key: string; cells: Record<string, Agg>; total: Agg }>()
  const colSet = new Set<string>(), colTotals: Record<string, Agg> = {}, total = zero()
  for (const f of fs) {
    if (flt.some(([k, v]) => dimKey(f, k) !== v)) continue
    const rk = dimKey(f, row), ck = col ? dimKey(f, col) : ''
    let r = rows.get(rk)
    if (!r) rows.set(rk, (r = { key: rk, cells: {}, total: zero() }))
    if (col) {
      colSet.add(ck)
      add((r.cells[ck] ??= zero()), f)
      add((colTotals[ck] ??= zero()), f)
    }
    add(r.total, f)
    add(total, f)
  }
  return { cols: [...colSet].sort(), rows: [...rows.values()], colTotals, total }
}

/** Seřadí řádky pivotu: časové dimenze chronologicky, ostatní sestupně podle metriky. */
export function sortPivot(p: Pivot, row: Dim, m: Metric) {
  const timeDim = row === 'month' || row === 'quarter' || row === 'year'
  const v = (a: Agg) => { const x = metricValue(a, m); return Number.isFinite(x) ? x : -Infinity }
  p.rows.sort((a, b) => (timeDim ? a.key.localeCompare(b.key) : v(b.total) - v(a.total)))
  return p
}

/** Výnos podle klienta za období: top N a zbytek jako „Ostatní“. */
export function topWithOther<T extends { key: string; value: number }>(items: T[], k: number): { key: string; value: number }[] {
  const s = [...items].sort((a, b) => b.value - a.value)
  if (s.length <= k + 1) return s
  const rest = s.slice(k).reduce((a, b) => a + b.value, 0)
  return [...s.slice(0, k), { key: 'Ostatní', value: rest }]
}

export interface Aging { notDue: number; d30: number; d60: number; d90: number; over90: number }
/** Stáří nezaplacených faktur podle dnů po splatnosti. */
export function receivablesAging(invoices: Invoice[], today: string): Aging {
  const r: Aging = { notDue: 0, d30: 0, d60: 0, d90: 0, over90: 0 }
  const t = Date.parse(today)
  for (const i of invoices) {
    if (i.paid_date) continue
    const days = i.due_date ? Math.floor((t - Date.parse(i.due_date)) / 864e5) : 0
    const a = n(i.amount)
    if (days <= 0) r.notDue += a
    else if (days <= 30) r.d30 += a
    else if (days <= 60) r.d60 += a
    else if (days <= 90) r.d90 += a
    else r.over90 += a
  }
  return r
}

export interface Backlog { remaining: number; pipeline: number; avgMonthlyRev: number; months: number }
/**
 * Zásoba práce: kolik ještě zbývá „odpracovat“ na běžících fixních zakázkách (cena − výnos dosud)
 * a kolik je v nabídkách. Měsíce = zásoba / průměrný měsíční výnos za poslední 3 uzavřené měsíce.
 */
export function backlog(d: Data, c = new Ctx(d)): Backlog {
  let remaining = 0, pipeline = 0
  for (const p of d.projects) {
    if (p.type === 'fixed' && (p.status === 'run' || p.status === 'hold')) {
      const base = Math.max(c.budgetH(p), c.lifeHours.get(p.id) || 0)
      const done = base ? (c.lifeHours.get(p.id) || 0) / base : n(p.progress_pct) / 100
      remaining += Math.max(0, n(p.value) * (1 - done))
    }
    if (p.status === 'offer' && p.type === 'fixed') pipeline += n(p.value)
  }
  const cur = ym(d.today)
  const s = summarize(d, addMonths(cur, -3), addMonths(cur, -1))
  const avg = s.tot.rev / 3
  return { remaining, pipeline, avgMonthlyRev: avg, months: avg ? remaining / avg : NaN }
}

/** Měsíční ukazatele pro grafy vedení. */
export function monthlyKpis(S: Summary) {
  return S.months.map((m) => {
    const o = S.mon[m], cost = o.pers + o.dir + o.ovh
    return {
      month: m, rev: o.rev, cost, profit: o.rev - cost,
      util: o.cap ? o.bill / o.cap : NaN,
      rate: o.bill ? o.rev / o.bill : NaN,
      breakEven: o.bill ? cost / o.bill : NaN,
    }
  })
}

/** Jen fakta, která pro ukazatel dávají smysl (u hodin bez řádků přímých nákladů a naopak). */
export function factsFor(fs: Fact[], m: Metric): Fact[] {
  if (m === 'h' || m === 'bh' || m === 'billshare' || m === 'lab') return fs.filter((f) => f.h)
  if (m === 'dir') return fs.filter((f) => f.dir)
  return fs
}
