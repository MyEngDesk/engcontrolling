/**
 * Ukázková data pro vyzkoušení aplikace: 8 lidí, 5 zakázek, hodiny za poslední 4 měsíce,
 * náklady, faktury, milníky a plán kapacit. Čistá funkce, zápis dělá server action.
 *
 * Ukázkové řádky se poznají podle `ext_id` začínajícího na `demo:` (lidé, projekty)
 * a poznámky DEMO_NOTE (náklady). Díky tomu jdou smazat bez zásahu do vlastních dat.
 */
import { addMonths, dstr, holidays, isWorkday, pdate } from './calendar'

export const DEMO_PREFIX = 'demo:'
export const DEMO_NOTE = 'ukázková data'

type Id = string
export interface DemoInput {
  today: string
  disciplines: Map<string, Id> // název → id
  internal: Map<string, Id> // kód (INT-REZ…) → id
  categories: Map<string, Id> // název → id
  uuid: () => string
}

export function buildDemo({ today, disciplines, internal, categories, uuid }: DemoInput) {
  let seed = 7
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const cur = today.slice(0, 7), m0 = addMonths(cur, -3), from = `${m0}-01`
  const D = (n: string) => disciplines.get(n) ?? null
  const I = (c: string) => internal.get(c)

  const E = (key: string, name: string, job_title: string, kind: 'billable' | 'admin', contract: 'HPP' | 'OSVC', disc: string, salary: number, benefits: number, hour_cost: number, bill_rate: number) => ({
    id: uuid(), name, job_title, kind, contract, discipline_id: D(disc), salary, benefits, hour_cost, bill_rate,
    week_hours: 40, active: true, start_date: from, ext_id: DEMO_PREFIX + key,
  })
  const emps = {
    e1: E('e1', 'Jan Novák (ukázka)', 'Vedoucí projektů', 'billable', 'HPP', 'Projektové řízení', 85000, 3000, 0, 1600),
    e2: E('e2', 'Petra Svobodová (ukázka)', 'Konstruktérka', 'billable', 'HPP', 'Strojní', 62000, 2000, 0, 1250),
    e3: E('e3', 'Tomáš Dvořák (ukázka)', 'Konstruktér potrubí', 'billable', 'HPP', 'Potrubí (piping)', 55000, 2000, 0, 1150),
    e4: E('e4', 'Lucie Černá (ukázka)', 'Projektantka elektro', 'billable', 'HPP', 'Elektro', 60000, 2000, 0, 1250),
    e5: E('e5', 'Martin Procházka (ukázka)', 'Statik', 'billable', 'HPP', 'Stavební', 68000, 2000, 0, 1350),
    e6: E('e6', 'Karel Veselý (ukázka)', 'CAD technik (OSVČ)', 'billable', 'OSVC', 'CAD / dokumentace', 0, 0, 520, 850),
    e7: E('e7', 'Eva Marková (ukázka)', 'Office manager', 'admin', 'HPP', '', 42000, 1500, 0, 0),
    e8: E('e8', 'Ondřej Kučera (ukázka)', 'Junior konstruktér', 'billable', 'HPP', 'Strojní', 38000, 1500, 0, 900),
  }
  const P = (key: string, o: Record<string, unknown> & { code: string }) => ({
    id: uuid(), ext_id: DEMO_PREFIX + key, is_absence: false, value: 0, rate: 0, progress_pct: 0, start_date: from, end_date: null, ...o,
  })
  const p1 = P('p1', { code: 'DEMO-01', name: 'Linka balení – rekonstrukce', client_name: 'Pack Systems s.r.o.', pm_id: emps.e1.id, type: 'fixed', value: 1850000, billing: 'milestones', status: 'run', progress_pct: 55 })
  const p2 = P('p2', { code: 'DEMO-02', name: 'Hala skladu – statika a DPS', client_name: 'LogiPark a.s.', pm_id: emps.e1.id, type: 'fixed', value: 960000, billing: 'monthly', status: 'run', progress_pct: 40 })
  const p3 = P('p3', { code: 'DEMO-03', name: 'Inženýrská podpora výroby', client_name: 'Strojírny Morava a.s.', pm_id: emps.e2.id, type: 'tm', rate: 1250, billing: 'monthly', status: 'run' })
  const p4 = P('p4', { code: 'DEMO-04', name: 'Rozvaděče RM1–RM4', client_name: 'Pack Systems s.r.o.', pm_id: emps.e4.id, type: 'fixed', value: 420000, billing: 'milestones', status: 'run', progress_pct: 70 })
  const p5 = P('p5', { code: 'DEMO-05', name: 'Nabídka – úpravna vody', client_name: 'Vodárny Jih', pm_id: emps.e1.id, type: 'fixed', value: 2400000, billing: 'milestones', status: 'offer', start_date: null })
  const projects = [p1, p2, p3, p4, p5]

  const budgets = ([
    [p1, { 'Strojní': 900, 'Potrubí (piping)': 200, 'Elektro': 300, 'Projektové řízení': 120, 'CAD / dokumentace': 250 }],
    [p2, { 'Stavební': 420, 'CAD / dokumentace': 180, 'Projektové řízení': 60 }],
    [p3, { 'Strojní': 600 }],
    [p4, { 'Elektro': 260, 'CAD / dokumentace': 60 }],
    [p5, { 'Procesní': 900, 'Stavební': 400, 'Elektro': 300 }],
  ] as const).flatMap(([p, b]) => Object.entries(b).filter(([n]) => D(n)).map(([n, hours]) => ({ project_id: p.id, discipline_id: D(n)!, hours })))

  // Hodiny: každý pracovní den rozdělit podle podílů, zbytek do režie
  const plan: Record<keyof typeof emps, [Id | undefined, string, number][]> = {
    e1: [[p1.id, 'Projektové řízení', 0.35], [p2.id, 'Projektové řízení', 0.15], [I('INT-OBCH'), '', 0.25], [I('INT-REZ'), '', 0.15]],
    e2: [[p1.id, 'Strojní', 0.55], [p3.id, 'Strojní', 0.3]],
    e3: [[p1.id, 'Potrubí (piping)', 0.45], [p3.id, 'Strojní', 0.35], [I('INT-VYV'), '', 0.08]],
    e4: [[p4.id, 'Elektro', 0.5], [p1.id, 'Elektro', 0.35]],
    e5: [[p2.id, 'Stavební', 0.7], [I('INT-OBCH'), '', 0.1]],
    e6: [[p1.id, 'CAD / dokumentace', 0.5], [p2.id, 'CAD / dokumentace', 0.3], [p4.id, 'CAD / dokumentace', 0.15]],
    e7: [[I('INT-REZ'), '', 1]],
    e8: [[p3.id, 'Strojní', 0.5], [p1.id, 'Strojní', 0.2], [I('INT-SKOL'), '', 0.12]],
  }
  const entries: { employee_id: Id; project_id: Id; discipline_id: Id | null; work_date: string; hours: number; note: string | null }[] = []
  const push = (e: Id, p: Id | undefined, disc: string, d: string, h: number, note: string | null = null) => { if (p && h > 0) entries.push({ employee_id: e, project_id: p, discipline_id: disc ? D(disc) : null, work_date: d, hours: h, note }) }
  for (const d = pdate(from), end = pdate(today); d <= end; d.setDate(d.getDate() + 1)) {
    const ds = dstr(d), w = d.getDay()
    if (w === 0 || w === 6) continue
    for (const [k, e] of Object.entries(emps) as [keyof typeof emps, (typeof emps)['e1']][]) {
      const hpp = e.contract === 'HPP'
      if (!isWorkday(ds)) { if (hpp && holidays(d.getFullYear()).has(ds.slice(5))) push(e.id, I('INT-DOV'), '', ds, 8, 'Svátek'); continue }
      if (hpp && rnd() < 0.05) { push(e.id, rnd() < 0.6 ? I('INT-DOV') : I('INT-NEM'), '', ds, 8); continue }
      let left = 8
      for (const [p, disc, sh] of plan[k]) {
        const v = Math.min(left, Math.round(8 * sh * (0.7 + rnd() * 0.6) * 2) / 2)
        if (v > 0 && p) { push(e.id, p, disc, ds, v); left -= v }
      }
      if (left > 0 && hpp) push(e.id, I('INT-REZ'), '', ds, left)
    }
  }

  const C = (cat: string, supplier: string, amount: number, start_date: string, recurrence: 'none' | 'month' | 'year', project_id: Id | null = null) =>
    ({ category_id: categories.get(cat) ?? null, supplier, amount, start_date, recurrence, project_id, note: DEMO_NOTE })
  const costs = [
    C('Software a licence', 'Autodesk – AutoCAD a Inventor (3×)', 126000, from, 'year'),
    C('Software a licence', 'SolidWorks Professional (2×)', 98000, from, 'year'),
    C('Software a licence', 'Microsoft 365 Business', 4200, from, 'month'),
    C('Software a licence', 'EPLAN Electric P8', 52000, from, 'year'),
    C('Nájem a energie', 'Kancelář 180 m²', 48000, from, 'month'),
    C('Účetnictví a právní služby', 'Externí účetní', 9500, from, 'month'),
    C('Pojištění', 'Profesní odpovědnost', 36000, from, 'year'),
    C('Auta a cestovné', 'Leasing 2 vozů', 21000, from, 'month'),
    C('Školení a certifikace', 'Kurz SolidWorks Simulation', 18500, `${addMonths(m0, 1)}-12`, 'none'),
    C('Hardware a IT', 'Pracovní stanice pro CAD', 64000, `${addMonths(m0, 2)}-05`, 'none'),
    C('Subdodávky', 'Výpočet MKP – externí', 85000, `${addMonths(m0, 1)}-20`, 'none', p1.id),
    C('Auta a cestovné', 'Cesty na stavbu', 6400, `${addMonths(m0, 2)}-08`, 'none', p2.id),
  ]

  const inv = (number: string, p: Id, amount: number, issue: string, due: string, paid: string | null, period: string | null = null) =>
    ({ id: uuid(), project_id: p, number, amount, issue_date: issue, due_date: due, paid_date: paid, period })
  const i1 = inv('DEMO-FV01', p1.id, 370000, `${m0}-28`, `${addMonths(m0, 1)}-12`, `${addMonths(m0, 1)}-10`)
  const i4 = inv('DEMO-FV04', p1.id, 462500, `${addMonths(m0, 2)}-25`, `${addMonths(m0, 3)}-08`, null)
  const invoices = [
    i1, i4,
    inv('DEMO-FV02', p3.id, 198000, `${addMonths(m0, 1)}-05`, `${addMonths(m0, 1)}-19`, `${addMonths(m0, 1)}-25`, `${m0}-01`),
    inv('DEMO-FV03', p2.id, 192000, `${addMonths(m0, 1)}-28`, `${addMonths(m0, 2)}-12`, null, `${m0}-01`),
    inv('DEMO-FV05', p3.id, 176000, `${addMonths(m0, 2)}-04`, `${addMonths(m0, 2)}-18`, `${addMonths(m0, 2)}-20`, `${addMonths(m0, 1)}-01`),
  ]
  const milestones = [
    { project_id: p1.id, name: 'Záloha při podpisu', amount: 370000, due_date: `${m0}-28`, invoice_id: i1.id, sort: 1 },
    { project_id: p1.id, name: 'Koncepční návrh', amount: 462500, due_date: `${addMonths(m0, 2)}-25`, invoice_id: i4.id, sort: 2 },
    { project_id: p1.id, name: 'Výrobní dokumentace', amount: 647500, due_date: `${addMonths(m0, 4)}-15`, invoice_id: null, sort: 3 },
    { project_id: p1.id, name: 'Předání a uvedení do provozu', amount: 370000, due_date: `${addMonths(m0, 6)}-28`, invoice_id: null, sort: 4 },
    { project_id: p4.id, name: 'Schémata ke schválení', amount: 168000, due_date: `${addMonths(m0, 2)}-10`, invoice_id: null, sort: 1 },
    { project_id: p4.id, name: 'Dokumentace skutečného provedení', amount: 252000, due_date: `${addMonths(m0, 4)}-20`, invoice_id: null, sort: 2 },
  ]

  // Plán na 4 měsíce dopředu, od 3. měsíce i předběžně nabídka
  const allocations: { employee_id: Id; project_id: Id; month: string; hours: number }[] = []
  for (let k = 0; k < 4; k++) {
    const m = addMonths(cur, k)
    for (const [key, e] of Object.entries(emps) as [keyof typeof emps, (typeof emps)['e1']][]) {
      if (e.kind === 'admin') continue
      for (const [p, , sh] of plan[key]) {
        if (!p || [...internal.values()].includes(p) || (p === p4.id && k > 1)) continue
        const h = Math.round((168 * sh * (k < 2 ? 0.95 : 0.7)) / 4) * 4
        const ex = allocations.find((a) => a.employee_id === e.id && a.project_id === p && a.month === `${m}-01`)
        if (ex) ex.hours += h; else if (h) allocations.push({ employee_id: e.id, project_id: p, month: `${m}-01`, hours: h })
      }
    }
    if (k >= 2) allocations.push({ employee_id: emps.e5.id, project_id: p5.id, month: `${m}-01`, hours: 60 }, { employee_id: emps.e4.id, project_id: p5.id, month: `${m}-01`, hours: 40 })
  }

  return { employees: Object.values(emps), projects, budgets, entries, costs, invoices, milestones, allocations }
}
