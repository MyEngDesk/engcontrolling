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
