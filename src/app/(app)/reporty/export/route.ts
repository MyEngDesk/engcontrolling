import { NextResponse, type NextRequest } from 'next/server'
import { loadData } from '@/lib/context'
import {
  Ctx, DIMS, facts, factsFor, METRICS, metricValue, monthlyKpis, periodRange, pivot, projectHealth, sortPivot, summarize, costInMonth, isInternal,
} from '@/lib/calc'
import { monthRange } from '@/lib/calendar'
import { labeler } from '@/lib/labels'
import { toCsv } from '@/lib/format'
import { parseQuery } from '../query'

type Cell = string | number | null
const TYPE: Record<string, string> = { fixed: 'Fixní cena', tm: 'Hodinově', internal: 'Interní' }
const STATUS: Record<string, string> = { offer: 'Nabídka', run: 'Běží', hold: 'Pozastaveno', done: 'Dokončeno' }

/** Export dat do CSV. Jen pro majitele a manažery (loadData to hlídá, data filtruje org_id i RLS). */
export async function GET(req: NextRequest) {
  const sp = Object.fromEntries(req.nextUrl.searchParams)
  const d = await loadData()
  const [a, b] = periodRange(sp.per ?? 'ytd', d.today, sp.from, sp.to)
  const ctx = new Ctx(d), lab = labeler(d)
  const kind = sp.kind ?? 'hodiny'
  let rows: Cell[][] = []

  if (kind === 'pivot') {
    const { row, col, metric, filters } = parseQuery(sp)
    const P = sortPivot(pivot(factsFor(facts(d, a, b, ctx), metric), row, col, filters), row, metric)
    const unit = METRICS.find(([k]) => k === metric)![2]
    const v = (x: Parameters<typeof metricValue>[0]) => { const r = metricValue(x, metric); return unit === 'pct' ? r * 100 : r }
    P.rows = P.rows.filter((r) => Number.isFinite(metricValue(r.total, metric)))
    const rn = DIMS.find(([k]) => k === row)![1]
    rows = [
      [rn, ...(col ? P.cols.map((c) => lab(col, c)) : []), 'Celkem'],
      ...P.rows.map((r) => [lab(row, r.key), ...(col ? P.cols.map((c) => (r.cells[c] ? v(r.cells[c]) : null)) : []), v(r.total)]),
      ['Celkem', ...(col ? P.cols.map((c) => v(P.colTotals[c])) : []), v(P.total)],
    ]
  } else if (kind === 'projekty') {
    const S = summarize(d, a, b)
    rows = [['Kód', 'Název', 'Klient', 'Typ', 'Stav', 'Vedoucí', 'Cena / sazba', 'Rozpočet h', 'Odpracováno h', 'Čerpání %', 'Hotovo %',
      'Hodiny v období', 'Výnos v období', 'Náklad práce celkem', 'Přímé náklady celkem', 'Odhad marže %', 'Vyfakturováno', 'Nevyfakturováno']]
    for (const p of d.projects) {
      if (isInternal(p)) continue
      const h = projectHealth(d, p, ctx)
      rows.push([p.code, p.name, p.client_name, TYPE[p.type], STATUS[p.status], p.pm_id ? lab('pm', p.pm_id) : '',
        p.type === 'tm' ? Number(p.rate) : Number(p.value), h.budgetH, h.hours, Number.isFinite(h.spent) ? h.spent * 100 : null,
        p.type === 'tm' ? null : h.progress * 100, S.proj[p.id]?.hours ?? 0, S.proj[p.id]?.rev ?? 0, h.cost, h.direct,
        Number.isFinite(h.margin) ? h.margin * 100 : null, h.invoiced, h.unbilled])
    }
  } else if (kind === 'lide') {
    const S = summarize(d, a, b)
    rows = [['Jméno', 'Pozice', 'Typ', 'Úvazek', 'Kapacita h', 'Vykázáno h', 'Fakturovatelné h', 'Interní h', 'Absence h', 'Vytížení %', 'Náklad Kč/h', 'Prodejní sazba Kč/h']]
    for (const e of d.employees) {
      const r = S.emp[e.id]
      rows.push([e.name, e.job_title, e.kind === 'admin' ? 'Administrativa' : 'Výkonný', e.contract, r.cap, r.hours, r.bill, r.internal, r.abs,
        r.cap && e.kind !== 'admin' ? (r.bill / r.cap) * 100 : null, ctx.rateCost(e), Number(e.bill_rate) || null])
    }
  } else if (kind === 'mesice') {
    const S = summarize(d, a, b)
    rows = [['Měsíc', 'Výnosy', 'Mzdy', 'Režie', 'Přímé náklady', 'Náklady celkem', 'Výsledek', 'Fakturovatelné h', 'Kapacita h', 'Vytížení %', 'Realizovaná sazba', 'Bod zvratu']]
    for (const k of monthlyKpis(S)) {
      const o = S.mon[k.month]
      rows.push([k.month, k.rev, o.pers, o.ovh, o.dir, k.cost, k.profit, o.bill, o.cap, Number.isFinite(k.util) ? k.util * 100 : null, k.rate, k.breakEven])
    }
  } else if (kind === 'naklady') {
    rows = [['Měsíc', 'Kategorie', 'Dodavatel', 'Projekt', 'Opakování', 'Částka v měsíci', 'Poznámka']]
    const rec: Record<string, string> = { none: 'Jednorázově', month: 'Měsíčně', year: 'Ročně' }
    for (const c of d.costs) for (const m of monthRange(a, b)) {
      const v = costInMonth(c, m) * (c.recurrence === 'none' ? 1 : ctx.frac(m))
      if (v) rows.push([m, c.category_id ? lab('category', c.category_id) : '', c.supplier, c.project_id ? lab('project', c.project_id) : 'Režie', rec[c.recurrence], v, c.note])
    }
  } else if (kind === 'faktury') {
    const t = Date.parse(d.today)
    rows = [['Číslo', 'Projekt', 'Klient', 'Částka', 'Vystaveno', 'Splatnost', 'Zaplaceno', 'Dní po splatnosti']]
    for (const i of d.invoices) {
      const p = ctx.proj.get(i.project_id)
      const late = !i.paid_date && i.due_date ? Math.max(0, Math.floor((t - Date.parse(i.due_date)) / 864e5)) : null
      rows.push([i.number, p ? `${p.code} ${p.name}` : '', p?.client_name ?? '', Number(i.amount), i.issue_date, i.due_date, i.paid_date, late])
    }
  } else {
    rows = [['Měsíc', 'Člověk', 'Projekt', 'Klient', 'Typ zakázky', 'Disciplína', 'Kategorie', 'Hodiny', 'Fakturovatelné h', 'Výnos', 'Náklad práce', 'Přímé náklady']]
    for (const f of facts(d, a, b, ctx)) rows.push([
      f.month, f.employee_id ? lab('employee', f.employee_id) : '', f.project_id ? lab('project', f.project_id) : '', f.client, f.ptype ? TYPE[f.ptype] : '',
      f.discipline_id ? lab('discipline', f.discipline_id) : '', f.category_id ? lab('category', f.category_id) : '', f.h, f.bh, f.rev, f.lab, f.dir,
    ])
  }

  const name = `engcontrolling-${kind}-${a}_${b}.csv`
  return new NextResponse(toCsv(rows), {
    headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store' },
  })
}
