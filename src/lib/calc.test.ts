import { describe, expect, it } from 'vitest'
import { billingPlan, costRate, periodRange, projectHealth, summarize, type Data } from './calc'
import { holidays, workdays } from './calendar'
import type { Employee, Project } from './types'

const emp = (o: Partial<Employee>): Employee => ({
  id: 'e', name: 'X', job_title: null, kind: 'billable', contract: 'HPP', discipline_id: null, week_hours: 40,
  salary: 0, benefits: 0, hour_cost: 0, bill_rate: 0, start_date: null, end_date: null, active: true, ext_id: null, ...o,
})
const proj = (o: Partial<Project>): Project => ({
  id: 'p', code: 'P', name: 'P', client_name: null, pm_id: null, type: 'fixed', is_absence: false, value: 0, rate: 0,
  billing: 'milestones', status: 'run', progress_pct: 0, start_date: null, end_date: null, ext_id: null, ...o,
})

describe('kalendář', () => {
  it('zná české svátky včetně Velikonoc', () => {
    const h = holidays(2026)
    expect(h.has('04-03')).toBe(true) // Velký pátek 2026
    expect(h.has('04-06')).toBe(true) // Velikonoční pondělí 2026
    expect(h.has('12-24')).toBe(true)
  })
  it('počítá pracovní dny', () => {
    expect(workdays('2026-12')).toBe(21) // 23 všedních dní − 24. a 25. prosince
  })
})

describe('výpočty', () => {
  const base: Data = {
    org: { levy_pct: 33.8, target_util_pct: 75 },
    employees: [emp({ id: 'e1', salary: 50000, bill_rate: 1000 }), emp({ id: 'e2', contract: 'OSVC', hour_cost: 500 })],
    projects: [proj({ id: 'f', type: 'fixed', value: 100000, progress_pct: 50 }), proj({ id: 't', type: 'tm', rate: 1200, billing: 'monthly' }), proj({ id: 'i', type: 'internal' })],
    budgets: [{ project_id: 'f', discipline_id: 'd', hours: 100 }],
    hours: [
      { month: '2026-11-01', employee_id: 'e1', project_id: 'f', discipline_id: 'd', hours: 50 },
      { month: '2026-11-01', employee_id: 'e1', project_id: 't', discipline_id: 'd', hours: 40 },
      { month: '2026-11-01', employee_id: 'e2', project_id: 't', discipline_id: 'd', hours: 10 },
      { month: '2026-11-01', employee_id: 'e1', project_id: 'i', discipline_id: null, hours: 30 },
    ],
    costs: [{ id: 'c', category_id: 'sw', supplier: null, amount: 12000, start_date: '2026-01-01', recurrence: 'year', end_date: null, project_id: null, note: null }],
    invoices: [], milestones: [{ id: 'm', project_id: 'f', name: 'M1', amount: 50000, due_date: '2026-11-30', invoice_id: null }],
    today: '2026-12-17',
  }
  it('náklad na hodinu HPP zahrnuje odvody', () => {
    expect(costRate(base.employees[0], 33.8)).toBeCloseTo((50000 * 1.338) / (40 * 52 / 12), 5)
  })
  it('souhrn za listopad', () => {
    const s = summarize(base, '2026-11', '2026-11')
    // fixní: 100 000 × 50 / 100 ; T&M: 50 h × 1 200
    expect(s.tot.rev).toBeCloseTo(50000 + 60000, 5)
    expect(s.tot.pers).toBeCloseTo(50000 * 1.338 + 10 * 500, 5)
    expect(s.tot.ovh).toBeCloseTo(1000, 5)
    expect(s.tot.bill).toBe(100)
    expect(s.emp.e1.internal).toBe(30)
  })
  it('stav projektu a odhad marže', () => {
    const h = projectHealth(base, base.projects[0])
    expect(h.spent).toBeCloseTo(0.5)
    expect(h.tag).toBe('ok')
    expect(h.eac).toBeCloseTo(h.cost / 0.5)
  })
  it('plán fakturace obsahuje milník i měsíční práci', () => {
    const b = billingPlan(base)
    expect(b.find((x) => x.milestoneId === 'm')?.amount).toBe(50000)
    expect(b.find((x) => x.period === '2026-11')?.amount).toBe(60000)
  })
  it('období', () => {
    expect(periodRange('q', '2026-12-17')).toEqual(['2026-10', '2026-12'])
    expect(periodRange('ytd', '2026-12-17')).toEqual(['2026-01', '2026-12'])
  })
})
