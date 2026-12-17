import { loadData } from '@/lib/context'
import { billingPlan, Ctx, isInternal, projectHealth } from '@/lib/calc'
import { kc, mlab, tkc } from '@/lib/format'
import { markPaid, saveInvoice } from './actions'

export default async function Billing({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const d = await loadData()
  const ctx = new Ctx(d)
  const plan = billingPlan(d, ctx)
  const now = plan.filter((b) => !b.current && b.date && b.date <= d.today)
  const ext = d.projects.filter((p) => !isInternal(p) && p.status !== 'offer')
  const rows = ext.map((p) => [p, projectHealth(d, p, ctx)] as const)
  const unpaid = d.invoices.filter((i) => !i.paid_date), over = unpaid.filter((i) => i.due_date && i.due_date < d.today)
  const proj = new Map(d.projects.map((p) => [p.id, p]))
  const pick = sp.bi != null ? plan[Number(sp.bi)] : undefined
  const due = new Date(); due.setDate(due.getDate() + 14)
  return (
    <>
      <h2 style={{ marginTop: 4 }}>Fakturace a cash flow</h2>
      <div className="kpis">
        <div className={`kpi ${now.length ? 'hl' : ''}`}><span>K fakturaci teď</span><b>{tkc(now.reduce((s, b) => s + b.amount, 0))}</b><span>splatné milníky a uzavřené měsíce: {now.length}</span></div>
        <div className="kpi"><span>Nevyfakturovaná práce</span><b>{tkc(rows.reduce((s, [, h]) => s + Math.max(0, h.unbilled), 0))}</b><span>odvedeno, ale nevyfakturováno</span></div>
        <div className="kpi"><span>Čeká na zaplacení</span><b>{tkc(unpaid.reduce((s, i) => s + Number(i.amount), 0))}</b><span>počet: {unpaid.length}</span></div>
        <div className={`kpi ${over.length ? 'hl' : ''}`}><span>Po splatnosti</span><b>{tkc(over.reduce((s, i) => s + Number(i.amount), 0))}</b><span>počet: {over.length}</span></div>
      </div>
      <h2>Plán fakturace</h2>
      <p className="note">Měsíčně fakturované projekty ukazují odvedenou a nevyfakturovanou práci za poslední měsíce, projekty po milnících jejich nevyfakturované milníky.</p>
      {plan.length ? (
        <div className="scroll"><table>
          <thead><tr><th>Datum</th><th>Projekt</th><th>Co</th><th className="n">Částka</th><th>Stav</th><th /></tr></thead>
          <tbody>{plan.map((b, i) => (
            <tr key={i}>
              <td>{b.date || '–'}</td><td><b>{b.project.code}</b> {b.project.name}</td>
              <td>{b.period ? `Práce za ${mlab(b.period)}${b.current ? ' (rozpracováno)' : ''}` : b.what}</td>
              <td className="n">{kc(b.amount)}</td>
              <td>{b.current ? <span className="tag t-n">Průběžně</span> : b.date && b.date <= d.today ? <span className="tag t-r">K fakturaci</span> : <span className="tag t-n">Plán</span>}</td>
              <td><a className="btn s" style={{ minHeight: 34, padding: '4px 10px', fontSize: 13 }} href={`/fakturace?bi=${i}#nova`}>Vystavit</a></td>
            </tr>
          ))}</tbody>
        </table></div>
      ) : <p className="note">Nic k fakturaci.</p>}
      <h2 id="nova">{pick ? 'Vystavit fakturu' : 'Nová faktura'}</h2>
      <form action={saveInvoice} key={sp.bi ?? 'new'}>
        {pick?.milestoneId && <input type="hidden" name="milestone_id" value={pick.milestoneId} />}
        <div className="fg">
          <label>Číslo faktury<input name="number" required /></label>
          <label>Projekt<select name="project_id" required defaultValue={pick?.project.id ?? ''}><option value="">–</option>{ext.map((p) => <option key={p.id} value={p.id}>{p.code} {p.name}</option>)}</select></label>
          <label>Částka bez DPH (Kč)<input name="amount" type="number" step="any" required defaultValue={pick?.amount ?? ''} /></label>
          <label>Vystaveno<input name="issue_date" type="date" required defaultValue={d.today} /></label>
          <label>Splatnost<input name="due_date" type="date" defaultValue={due.toISOString().slice(0, 10)} /></label>
          <label>Za měsíc (u měsíční fakturace)<input name="period" type="month" defaultValue={pick?.period ?? ''} /></label>
        </div>
        <button>Uložit fakturu</button>
      </form>
      <h2>Stav fakturace projektů</h2>
      <div className="scroll"><table>
        <thead><tr><th>Projekt</th><th className="n">Odvedeno</th><th className="n">Vyfakturováno</th><th className="n">Rozdíl</th></tr></thead>
        <tbody>{rows.map(([p, h]) => (
          <tr key={p.id}><td><b>{p.code}</b> {p.name}</td><td className="n">{kc(h.earned)}</td><td className="n">{kc(h.invoiced)}</td>
            <td className="n">{h.unbilled > 0 ? <span className="tag t-w">{kc(h.unbilled)}</span> : kc(h.unbilled)}</td></tr>
        ))}</tbody>
      </table></div>
      <h2>Faktury</h2>
      <div className="scroll"><table>
        <thead><tr><th>Číslo</th><th>Projekt</th><th>Vystaveno</th><th>Splatnost</th><th className="n">Částka</th><th>Stav</th></tr></thead>
        <tbody>{d.invoices.map((i) => (
          <tr key={i.id}>
            <td>{i.number}</td><td>{proj.get(i.project_id)?.code}</td><td>{i.issue_date}</td><td>{i.due_date}</td><td className="n">{kc(i.amount)}</td>
            <td>{i.paid_date ? <span className="tag t-ok">Zaplaceno {i.paid_date}</span> : (
              <form action={markPaid} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <input type="hidden" name="id" value={i.id} />
                {i.due_date && i.due_date < d.today ? <span className="tag t-r">Po splatnosti</span> : <span className="tag t-w">Čeká</span>}
                <button className="x">Zaplaceno</button>
              </form>
            )}</td>
          </tr>
        ))}</tbody>
      </table></div>
    </>
  )
}
