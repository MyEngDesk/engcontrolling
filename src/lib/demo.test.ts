import { describe, expect, it } from 'vitest'
import { buildDemo } from './demo'
import { summarize } from './calc'

let n = 0
const disc = new Map(['Strojní', 'Elektro', 'Stavební', 'Procesní', 'Potrubí (piping)', 'Projektové řízení', 'CAD / dokumentace'].map((x) => [x, 'd-' + x]))
const internal = new Map(['INT-REZ', 'INT-OBCH', 'INT-SKOL', 'INT-VYV', 'INT-DOV', 'INT-NEM'].map((c) => [c, 'i-' + c]))

describe('ukázková data', () => {
  const d = buildDemo({ today: '2026-12-18', disciplines: disc, internal, categories: new Map([['Software a licence', 'c1']]), uuid: () => `u${++n}` })
  it('odkazy sedí na vytvořené lidi a projekty', () => {
    const emp = new Set(d.employees.map((e) => e.id)), proj = new Set([...d.projects.map((p) => p.id), ...internal.values()])
    expect(d.entries.length).toBeGreaterThan(500)
    expect(d.entries.every((e) => emp.has(e.employee_id) && proj.has(e.project_id))).toBe(true)
    expect(d.allocations.every((a) => emp.has(a.employee_id) && proj.has(a.project_id) && a.month.endsWith('-01'))).toBe(true)
    expect(d.entries.every((e) => e.hours > 0 && e.hours <= 24)).toBe(true)
  })
  it('dává smysluplný přehled', () => {
    const s = summarize({
      org: { levy_pct: 33.8, target_util_pct: 75 },
      employees: d.employees.map((e) => ({ ...e, end_date: null, discipline_id: e.discipline_id })) as never,
      projects: [...d.projects, ...[...internal].map(([code, id]) => ({ id, code, type: 'internal', is_absence: code === 'INT-DOV' || code === 'INT-NEM' }))] as never,
      budgets: d.budgets, costs: d.costs.map((c, i) => ({ ...c, id: String(i), end_date: null })) as never, invoices: d.invoices as never, milestones: [] as never,
      hours: d.entries.map((e) => ({ month: e.work_date.slice(0, 7) + '-01', employee_id: e.employee_id, project_id: e.project_id, discipline_id: e.discipline_id, hours: e.hours })),
      today: '2026-12-18',
    }, '2026-09', '2026-12')
    expect(s.tot.rev).toBeGreaterThan(0)
    expect(s.tot.util).toBeGreaterThan(0.5)
    expect(s.tot.util).toBeLessThan(0.95)
  })
})
