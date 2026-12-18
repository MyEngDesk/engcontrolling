import { describe, expect, it } from 'vitest'
import { backlog, facts, metricValue, monthlyKpis, pivot, receivablesAging, sortPivot, summarize, topWithOther, type Data } from './calc'
import { toCsv } from './format'
import type { Employee, Project } from './types'

const emp = (o: Partial<Employee>): Employee => ({
  id: 'e', name: 'X', job_title: null, kind: 'billable', contract: 'HPP', discipline_id: null, week_hours: 40,
  salary: 0, benefits: 0, hour_cost: 0, bill_rate: 0, start_date: null, end_date: null, active: true, ext_id: null, ...o,
})
const proj = (o: Partial<Project>): Project => ({
  id: 'p', code: 'P', name: 'P', client_name: null, pm_id: null, type: 'fixed', is_absence: false, value: 0, rate: 0,
  billing: 'milestones', status: 'run', progress_pct: 0, start_date: null, end_date: null, ext_id: null, ...o,
})

const d: Data = {
  org: { levy_pct: 0, target_util_pct: 75 },
  employees: [emp({ id: 'a', contract: 'OSVC', hour_cost: 500 }), emp({ id: 'b', contract: 'OSVC', hour_cost: 400 })],
  projects: [
    proj({ id: 'f', client_name: 'Alfa', type: 'fixed', value: 100000, pm_id: 'a' }),
    proj({ id: 't', client_name: 'Beta', type: 'tm', rate: 1000 }),
    proj({ id: 'i', type: 'internal' }),
    proj({ id: 'o', type: 'fixed', status: 'offer', value: 300000 }),
  ],
  budgets: [{ project_id: 'f', discipline_id: 'x', hours: 100 }],
  hours: [
    { month: '2026-10-01', employee_id: 'a', project_id: 'f', discipline_id: 'x', hours: 20 },
    { month: '2026-11-01', employee_id: 'a', project_id: 'f', discipline_id: 'x', hours: 30 },
    { month: '2026-11-01', employee_id: 'b', project_id: 't', discipline_id: 'y', hours: 10 },
    { month: '2026-11-01', employee_id: 'b', project_id: 'i', discipline_id: null, hours: 10 },
  ],
  costs: [{ id: 'c', category_id: 'k', supplier: null, amount: 5000, start_date: '2026-11-05', recurrence: 'none', end_date: null, project_id: 'f', note: null }],
  invoices: [
    { id: '1', project_id: 'f', number: '1', amount: 1000, issue_date: '2026-11-01', due_date: '2026-12-20', paid_date: null, period: null },
    { id: '2', project_id: 'f', number: '2', amount: 2000, issue_date: '2026-10-01', due_date: '2026-11-01', paid_date: null, period: null },
    { id: '3', project_id: 'f', number: '3', amount: 4000, issue_date: '2026-10-01', due_date: '2026-10-01', paid_date: '2026-10-02', period: null },
  ],
  milestones: [],
  today: '2026-12-18',
}

describe('reporty', () => {
  const fs = facts(d, '2026-10', '2026-11')
  it('fakta obsahují hodiny i přímé náklady', () => {
    expect(fs.filter((f) => f.h).length).toBe(4)
    expect(fs.find((f) => f.dir)?.dir).toBe(5000)
  })
  it('kontingenční tabulka podle klienta a měsíce', () => {
    const p = sortPivot(pivot(fs, 'client', 'month'), 'client', 'rev')
    expect(p.cols).toEqual(['2026-10', '2026-11'])
    const alfa = p.rows.find((r) => r.key === 'Alfa')!
    // fixní cena 100 000 × 50 h / 100 h
    expect(alfa.total.rev).toBeCloseTo(50000)
    expect(alfa.cells['2026-10'].rev).toBeCloseTo(20000)
    expect(metricValue(alfa.total, 'contrib')).toBeCloseTo(50000 - 50 * 500 - 5000)
    expect(p.rows[0].key).toBe('Alfa')
    expect(p.total.h).toBe(70)
  })
  it('filtr a poměrové metriky ze součtů', () => {
    const p = pivot(fs, 'employee', null, { month: '2026-11' })
    const b = p.rows.find((r) => r.key === 'b')!
    expect(metricValue(b.total, 'billshare')).toBeCloseTo(0.5)
    expect(metricValue(b.total, 'rate')).toBeCloseTo(1000)
    expect(p.total.h).toBe(50)
  })
  it('časová dimenze se řadí chronologicky', () => {
    const p = sortPivot(pivot(fs, 'quarter', null), 'quarter', 'rev')
    expect(p.rows.map((r) => r.key)).toEqual(['2026 Q4'])
  })
  it('top N s ostatními', () => {
    const r = topWithOther([{ key: 'a', value: 5 }, { key: 'b', value: 3 }, { key: 'c', value: 2 }, { key: 'd', value: 1 }], 2)
    expect(r).toEqual([{ key: 'a', value: 5 }, { key: 'b', value: 3 }, { key: 'Ostatní', value: 3 }])
  })
  it('stáří pohledávek', () => {
    const a = receivablesAging(d.invoices, d.today)
    expect(a.notDue).toBe(1000)
    expect(a.d60).toBe(2000)
    expect(a.d30 + a.d90 + a.over90).toBe(0)
  })
  it('zásoba práce a nabídky', () => {
    const b = backlog(d)
    expect(b.remaining).toBeCloseTo(50000)
    expect(b.pipeline).toBe(300000)
  })
  it('měsíční ukazatele', () => {
    const k = monthlyKpis(summarize(d, '2026-11', '2026-11'))[0]
    expect(k.rev).toBeCloseTo(30000 + 10000)
    expect(k.rate).toBeCloseTo(40000 / 40)
  })
  it('CSV pro český Excel', () => {
    expect(toCsv([['a;b', 1.5], ['x"y', null]])).toBe('\uFEFF"a;b";1,5\r\n"x""y";\r\n')
  })
})

describe('výběr faktů podle ukazatele', () => {
  it('hodinové ukazatele nevidí přímé náklady', async () => {
    const { factsFor } = await import('./calc')
    const fs = facts(d, '2026-10', '2026-11')
    expect(factsFor(fs, 'h').every((f) => f.h > 0)).toBe(true)
    expect(factsFor(fs, 'dir').length).toBe(1)
    expect(factsFor(fs, 'rev').length).toBe(fs.length)
  })
})
