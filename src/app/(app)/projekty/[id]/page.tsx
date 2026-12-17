import Link from 'next/link'
import { notFound } from 'next/navigation'
import { HBar } from '@/components/Bars'
import { loadData } from '@/lib/context'
import { Ctx, projectHealth, summarize, TAG_LABEL } from '@/lib/calc'
import { hh, kc, pc, tkc } from '@/lib/format'
import { addMilestone, deleteMilestone } from '../actions'

export default async function ProjectDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const d = await loadData()
  const p = d.projects.find((x) => x.id === id)
  if (!p) notFound()
  const ctx = new Ctx(d)
  const h = projectHealth(d, p, ctx), [cls, label] = TAG_LABEL[h.tag]
  const months = d.hours.map((x) => x.month.slice(0, 7)).sort()
  const S = summarize(d, months[0] ?? d.today.slice(0, 7), d.today.slice(0, 7))
  const r = S.proj[p.id]
  const bud = ctx.budgetByDisc.get(p.id) ?? new Map<string, number>()
  const discIds = [...new Set([...bud.keys(), ...Object.keys(r.disc)])]
  const discName = new Map(d.disciplines.map((x) => [x.id, x.name]))
  const empMax = Math.max(1, ...Object.values(r.emp))
  const pm = d.employees.find((e) => e.id === p.pm_id)
  const ms = d.milestones.filter((m) => m.project_id === p.id)
  const invs = d.invoices.filter((i) => i.project_id === p.id)
  const costs = d.costs.filter((c) => c.project_id === p.id)
  return (
    <>
      <div className="bar"><Link className="btn s" href="/projekty">← Projekty</Link><span className="sp" /><Link className="btn" href={`/projekty/${p.id}/upravit`}>Upravit projekt</Link></div>
      <h2 style={{ marginTop: 4 }}>{p.code} {p.name}</h2>
      <p className="note">
        {p.client_name} · {p.type === 'tm' ? `hodinová sazba ${kc(p.rate)}/h` : `fixní cena ${kc(p.value)}`} · PM {pm?.name ?? '–'} · {p.billing === 'monthly' ? 'fakturace měsíčně' : 'fakturace po milnících'} <span className={`tag ${cls}`}>{label}</span>
      </p>
      <div className="kpis">
        <div className="kpi"><span>Odpracováno</span><b>{hh(h.hours)}</b><span>z rozpočtu {h.budgetH ? hh(h.budgetH) : '–'} ({pc(h.spent)})</span></div>
        <div className="kpi"><span>Hotovo (odhad PM)</span><b>{p.type === 'tm' ? '–' : pc(h.progress)}</b><span>{p.type === 'fixed' && Number.isFinite(h.spent) ? (h.spent > h.progress ? 'čerpání předbíhá postup' : 'čerpání odpovídá') : ''}</span></div>
        <div className="kpi"><span>Náklady dosud</span><b>{tkc(h.cost + h.direct)}</b><span>práce {tkc(h.cost)} · přímé {tkc(h.direct)}</span></div>
        <div className="kpi"><span>{p.type === 'tm' ? 'Výnos dosud' : 'Odhad nákladů na dokončení'}</span><b>{p.type === 'tm' ? tkc(h.revenue) : Number.isFinite(h.eac) ? tkc(h.eac) : '–'}</b><span>{p.type === 'fixed' ? `z ceny ${tkc(p.value)}` : ''}</span></div>
        <div className={`kpi ${h.margin < 0 ? 'hl' : ''}`}><span>Marže (odhad)</span><b>{pc(h.margin)}</b><span>před režií</span></div>
        <div className="kpi"><span>Vyfakturováno</span><b>{tkc(h.invoiced)}</b><span>nevyfakturováno {tkc(h.unbilled)}</span></div>
      </div>
      <div className="grid2">
        <section>
          <h2>Hodiny podle disciplíny</h2>
          <p className="note">Pruh = odpracováno, čára = rozpočet.</p>
          {discIds.map((k) => {
            const b = bud.get(k) ?? 0, v = r.disc[k] ?? 0, mx = Math.max(b, v, 1)
            return <HBar key={k} label={discName.get(k) ?? 'Bez disciplíny'} value={v} max={mx} text={`${hh(v)} / ${b ? hh(b) : '–'}`} target={b ? b / mx : undefined} color={b && v > b ? 'var(--red)' : undefined} />
          })}
          {!discIds.length && <p className="note">Bez hodin.</p>}
        </section>
        <section>
          <h2>Hodiny podle lidí</h2>
          {Object.entries(r.emp).sort((a, b) => b[1] - a[1]).map(([eid, v]) => {
            const e = ctx.emp.get(eid)
            return <HBar key={eid} label={e?.name ?? '?'} value={v} max={empMax} text={`${hh(v)} · ${kc(v * (e ? ctx.rateCost(e) : 0))}`} />
          })}
          {!Object.keys(r.emp).length && <p className="note">Bez hodin.</p>}
        </section>
      </div>
      {p.billing === 'milestones' && p.type !== 'internal' && (
        <section>
          <h2>Milníky fakturace</h2>
          <table>
            <tbody>
              {ms.map((m) => (
                <tr key={m.id}>
                  <td>{m.name}</td><td>{m.due_date ?? '–'}</td><td className="n">{kc(m.amount)}</td>
                  <td>{m.invoice_id ? <span className="tag t-ok">Vyfakturováno</span> : m.due_date && m.due_date <= d.today ? <span className="tag t-r">K fakturaci</span> : <span className="tag t-n">Plán</span>}</td>
                  <td>{!m.invoice_id && <form action={deleteMilestone}><input type="hidden" name="id" value={m.id} /><input type="hidden" name="project_id" value={p.id} /><button className="x">Smazat</button></form>}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <form action={addMilestone} className="bar">
            <input type="hidden" name="project_id" value={p.id} />
            <input name="name" placeholder="Název milníku" required aria-label="Název milníku" />
            <input name="amount" type="number" step="any" placeholder="Částka Kč" required aria-label="Částka" style={{ width: 150 }} />
            <input name="due_date" type="date" aria-label="Datum" />
            <button className="s">Přidat milník</button>
          </form>
          <p className="note">Součet milníků {kc(ms.reduce((s, m) => s + Number(m.amount), 0))} z ceny {kc(p.value)}.</p>
        </section>
      )}
      <div className="grid2">
        <section>
          <h2>Přímé náklady</h2>
          {costs.length ? <table><tbody>{costs.map((c) => <tr key={c.id}><td>{c.start_date}</td><td>{c.supplier}<br /><span className="note">{c.note}</span></td><td className="n">{kc(c.amount)}</td></tr>)}</tbody></table> : <p className="note">Žádné.</p>}
        </section>
        <section>
          <h2>Faktury</h2>
          {invs.length ? <table><tbody>{invs.map((i) => <tr key={i.id}><td>{i.number}</td><td>{i.issue_date}</td><td className="n">{kc(i.amount)}</td><td>{i.paid_date ? <span className="tag t-ok">Zaplaceno</span> : <span className="tag t-w">Čeká</span>}</td></tr>)}</tbody></table> : <p className="note">Žádné.</p>}
        </section>
      </div>
    </>
  )
}
