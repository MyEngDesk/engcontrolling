import Link from 'next/link'
import { Suspense } from 'react'
import PeriodSelect from '@/components/PeriodSelect'
import { Empty } from '@/components/Bars'
import { loadData } from '@/lib/context'
import { Ctx, isInternal, periodRange, summarize } from '@/lib/calc'
import { hh, kc, mlab, pc } from '@/lib/format'

const utag = (u: number, tu: number) => (u >= tu ? 't-ok' : u >= tu * 0.8 ? 't-w' : 't-r')

export default async function People({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const d = await loadData()
  const [a, b] = periodRange(sp.per ?? 'ytd', d.today, sp.from, sp.to)
  const S = summarize(d, a, b), ctx = new Ctx(d), tu = Number(d.org.target_util_pct) / 100
  const months = S.months.slice(-12)
  const discName = new Map(d.disciplines.map((x) => [x.id, x.name]))
  const bill: Record<string, Record<string, number>> = {}
  for (const h of d.hours) {
    if (isInternal(ctx.proj.get(h.project_id))) continue
    const m = h.month.slice(0, 7);
    (bill[h.employee_id] ??= {})[m] = (bill[h.employee_id]?.[m] ?? 0) + Number(h.hours)
  }
  const active = d.employees.filter((e) => e.active), old = d.employees.filter((e) => !e.active)
  const Row = ({ e }: { e: (typeof d.employees)[number] }) => {
    const r = S.emp[e.id], u = r.cap ? r.bill / r.cap : NaN, low = r.cap && r.hours / r.cap < 0.85
    return (
      <tr className="cl">
        <td><Link href={`/lide/${e.id}`}><b>{e.name}</b><br /><span className="note">{e.job_title}</span></Link></td>
        <td>{e.kind === 'admin' ? 'Administrativa' : 'Výkonný'} · {e.contract}</td>
        <td>{e.discipline_id ? discName.get(e.discipline_id) : ''}</td>
        <td className="n">{kc(ctx.rateCost(e))}</td>
        <td className="n">{hh(r.cap)}</td>
        <td className="n">{hh(r.hours)} {low ? <span className="tag t-w" title="Vykázáno méně než 85 % kapacity">chybí výkaz?</span> : null}</td>
        <td className="n">{hh(r.bill)}</td>
        <td className="n">{hh(r.abs)}</td>
        <td className="n">{e.kind === 'admin' ? '–' : <span className={`tag ${utag(u, tu)}`}>{pc(u)}</span>}</td>
      </tr>
    )
  }
  return (
    <>
      <Suspense><PeriodSelect label={`${mlab(a)} – ${mlab(b)}`} /></Suspense>
      <div className="bar"><h2 style={{ margin: 0 }}>Lidé a vytížení</h2><span className="sp" /><Link className="btn" href="/lide/novy">Nový člověk</Link></div>
      {!d.employees.length ? <Empty>Zatím žádní lidé.</Empty> : (
        <>
          <div className="scroll">
            <table>
              <thead><tr><th>Jméno</th><th>Typ</th><th>Disciplína</th><th className="n">Náklad/h</th><th className="n">Kapacita</th><th className="n">Vykázáno</th><th className="n">Fakturovatelné</th><th className="n">Absence</th><th className="n">Vytížení</th></tr></thead>
              <tbody>{active.map((e) => <Row key={e.id} e={e} />)}</tbody>
            </table>
          </div>
          <h2>Vytížení po měsících</h2>
          <p className="note">Fakturovatelné hodiny / kapacita (pracovní dny bez svátků × úvazek). Cíl {pc(tu)}.</p>
          <div className="scroll">
            <table>
              <thead><tr><th>Jméno</th>{months.map((m) => <th key={m} className="n">{mlab(m)}</th>)}</tr></thead>
              <tbody>
                {active.filter((e) => e.kind !== 'admin').map((e) => (
                  <tr key={e.id}><td>{e.name}</td>{months.map((m) => {
                    const c = ctx.capacity(e, m)
                    if (!c) return <td key={m} className="n note">–</td>
                    const u = (bill[e.id]?.[m] ?? 0) / c
                    return <td key={m} className="n"><span className={`tag ${utag(u, tu)}`}>{pc(u)}</span></td>
                  })}</tr>
                ))}
              </tbody>
            </table>
          </div>
          {old.length > 0 && (<><h3 style={{ marginTop: 24 }}>Neaktivní</h3><table><tbody>{old.map((e) => <Row key={e.id} e={e} />)}</tbody></table></>)}
        </>
      )}
      <p className="note">Náklad/h zaměstnance = (hrubá mzda × (1 + odvody {Number(d.org.levy_pct)} %) + benefity) / měsíční fond hodin. U OSVČ a DPP se zadává přímo.</p>
    </>
  )
}
