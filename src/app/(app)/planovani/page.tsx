import Link from 'next/link'
import { loadData, requireManager } from '@/lib/context'
import { fullCapacity, Ctx, isInternal } from '@/lib/calc'
import { addMonths, monthRange } from '@/lib/calendar'
import { hh, mlab, pc } from '@/lib/format'
import { savePlan } from './actions'

const utag = (u: number) => (u > 1.05 ? 't-r' : u >= 0.8 ? 't-ok' : u >= 0.5 ? 't-w' : 't-n')

export default async function Planning({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const { supabase, org } = await requireManager()
  const d = await loadData()
  const ctx = new Ctx(d)
  const cur = d.today.slice(0, 7)
  const months = monthRange(cur, addMonths(cur, 5))
  const { data } = await supabase.from('allocations').select('employee_id, project_id, month, hours').eq('org_id', org.id).gte('month', `${cur}-01`).lte('month', `${months[5]}-01`)
  const alloc = (data ?? []) as { employee_id: string; project_id: string; month: string; hours: number }[]
  const sum = (f: (a: (typeof alloc)[number]) => boolean) => alloc.filter(f).reduce((s, a) => s + Number(a.hours), 0)
  const workers = d.employees.filter((e) => e.active && e.kind !== 'admin')
  const projs = d.projects.filter((p) => !isInternal(p) && ['run', 'offer', 'hold'].includes(p.status))
  const pick = workers.find((e) => e.id === sp.e), pm = months.includes(sp.m ?? '') ? sp.m! : undefined
  const mine = pick && pm ? alloc.filter((a) => a.employee_id === pick.id && a.month.slice(0, 7) === pm) : []
  const selectable = d.projects.filter((p) => p.status !== 'done')

  return (
    <>
      <p className="lead">Kdo bude na čem v příštích šesti měsících a kolik volné kapacity zbývá pro nové zakázky.</p>
      <h2>Vytížení lidí podle plánu</h2>
      <p className="note">Naplánované hodiny / kapacita měsíce. Klikněte na buňku a rozdělte hodiny na projekty. Hodiny na nabídkách jsou předběžné.</p>
      <div className="scroll"><table>
        <thead><tr><th>Jméno</th>{months.map((m) => <th key={m} className="n">{mlab(m)}</th>)}</tr></thead>
        <tbody>
          {workers.map((e) => (
            <tr key={e.id}><td>{e.name}</td>{months.map((m) => {
              const c = fullCapacity(e, m), h = sum((a) => a.employee_id === e.id && a.month.startsWith(m))
              const o = sum((a) => a.employee_id === e.id && a.month.startsWith(m) && ctx.proj.get(a.project_id)?.status === 'offer')
              const u = c ? h / c : 0
              return (
                <td key={m} className="n" style={pick?.id === e.id && pm === m ? { background: 'var(--pan)' } : undefined}>
                  <Link href={`/planovani?e=${e.id}&m=${m}#edit`} style={{ textDecoration: 'none', color: 'inherit' }}>
                    <span className={`tag ${utag(u)}`}>{c ? pc(u) : '–'}</span><br /><span className="note">{hh(h)}{o ? ` · ${hh(o)} předb.` : ''}</span>
                  </Link>
                </td>
              )
            })}</tr>
          ))}
          <tr><td><b>Volná kapacita</b></td>{months.map((m) => {
            const c = workers.reduce((s, e) => s + fullCapacity(e, m), 0), h = sum((a) => a.month.startsWith(m) && workers.some((e) => e.id === a.employee_id))
            return <td key={m} className="n"><b>{hh(c - h)}</b><br /><span className="note">z {hh(c)}</span></td>
          })}</tr>
        </tbody>
      </table></div>
      {pick && pm && (
        <section id="edit" className="pan" style={{ marginTop: 16 }}>
          <h3>{pick.name} · {mlab(pm)}</h3>
          <p className="note">Kapacita {hh(fullCapacity(pick, pm))}. Dovolenou plánujte jako interní činnost.</p>
          <form action={savePlan} key={`${pick.id}-${pm}`}>
            <input type="hidden" name="employee_id" value={pick.id} /><input type="hidden" name="month" value={`${pm}-01`} />
            <div className="fg">
              {mine.map((a) => { const p = ctx.proj.get(a.project_id); return <label key={a.project_id}>{p ? `${p.code} ${p.name}` : '?'}<input name={`alloc_${a.project_id}`} type="number" step="any" min={0} defaultValue={a.hours} /></label> })}
              <label>Přidat projekt<select name="new_project" defaultValue=""><option value="">–</option>{selectable.map((p) => <option key={p.id} value={p.id}>{p.code} {p.name}{p.status === 'offer' ? ' (nabídka)' : ''}</option>)}</select></label>
              <label>Hodiny<input name="new_hours" type="number" step="any" min={0} /></label>
            </div>
            <div className="bar"><button>Uložit plán</button><Link className="btn s" href="/planovani">Zavřít</Link><span className="note">Hodnota 0 řádek odebere.</span></div>
          </form>
        </section>
      )}
      <h2>Plán projektů</h2>
      <p className="note">Zbývá = rozpočet hodin − odpracováno. Rozdíl ukazuje, kolik hodin ještě chybí naplánovat.</p>
      <div className="scroll"><table>
        <thead><tr><th>Projekt</th>{months.map((m) => <th key={m} className="n">{mlab(m)}</th>)}<th className="n">Plán celkem</th><th className="n">Zbývá z rozpočtu</th><th>Rozdíl</th></tr></thead>
        <tbody>{projs.map((p) => {
          const hs = months.map((m) => sum((a) => a.project_id === p.id && a.month.startsWith(m))), t = hs.reduce((a, b) => a + b, 0)
          const bh = ctx.budgetH(p), rem = bh - (ctx.lifeHours.get(p.id) ?? 0), g = rem - t
          return (
            <tr key={p.id}><td><b>{p.code}</b> {p.name}{p.status === 'offer' && <> <span className="tag t-n">nabídka</span></>}</td>
              {hs.map((h, i) => <td key={i} className="n">{h ? hh(h) : ''}</td>)}<td className="n">{hh(t)}</td><td className="n">{bh ? hh(rem) : '–'}</td>
              <td>{!bh ? null : g > 8 ? <span className="tag t-w">nenaplánováno {hh(g)}</span> : g < -8 ? <span className="tag t-r">nad rozpočtem {hh(-g)}</span> : <span className="tag t-ok">sedí</span>}</td></tr>
          )
        })}</tbody>
      </table></div>
    </>
  )
}
