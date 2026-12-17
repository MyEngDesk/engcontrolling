import { Suspense } from 'react'
import PeriodSelect from '@/components/PeriodSelect'
import { HBar } from '@/components/Bars'
import { loadData } from '@/lib/context'
import { isInternal, periodRange, summarize } from '@/lib/calc'
import { kc, mlab, tkc } from '@/lib/format'
import { deleteCost, saveCost } from './actions'

const REC = { none: 'Jednorázově', month: 'Měsíčně', year: 'Ročně (rozpočítat po měsících)' } as const

export default async function Costs({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams
  const d = await loadData()
  const [a, b] = periodRange(sp.per ?? 'ytd', d.today, sp.from, sp.to)
  const S = summarize(d, a, b)
  const cat = new Map(d.categories.map((c) => [c.id, c.name]))
  const proj = new Map(d.projects.map((p) => [p.id, p]))
  const cats = Object.entries(S.cat).sort((x, y) => y[1] - x[1])
  const total = cats.reduce((s, c) => s + c[1], 0)
  const edit = d.costs.find((c) => c.id === sp.edit)
  return (
    <>
      <Suspense><PeriodSelect label={`${mlab(a)} – ${mlab(b)}`} /></Suspense>
      <h2 style={{ margin: 0 }}>Náklady mimo mzdy</h2>
      <div className="kpis" style={{ marginTop: 12 }}>
        <div className="kpi"><span>Celkem za období</span><b>{tkc(total)}</b><span>Kč bez DPH</span></div>
        <div className="kpi"><span>Režie (bez projektu)</span><b>{tkc(S.tot.ovh)}</b><span>{S.tot.bill ? `${kc(S.tot.ovh / S.tot.bill)} na fakturovatelnou hodinu` : ''}</span></div>
        <div className="kpi"><span>Přímé náklady projektů</span><b>{tkc(S.tot.dir)}</b><span>subdodávky, cestovné na zakázku…</span></div>
      </div>
      <div className="grid2">
        <section>
          <h2>{edit ? 'Upravit náklad' : 'Přidat náklad'}</h2>
          <form action={saveCost} key={edit?.id ?? 'new'}>
            {edit && <input type="hidden" name="id" value={edit.id} />}
            <div className="fg">
              <label>Datum / platí od<input name="start_date" type="date" required defaultValue={edit?.start_date ?? d.today} /></label>
              <label>Kategorie<select name="category_id" defaultValue={edit?.category_id ?? ''}>{d.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label>Dodavatel / popis<input name="supplier" defaultValue={edit?.supplier ?? ''} /></label>
              <label>Částka bez DPH (Kč)<input name="amount" type="number" step="any" required defaultValue={edit?.amount ?? ''} /></label>
              <label>Opakování<select name="recurrence" defaultValue={edit?.recurrence ?? 'none'}>{Object.entries(REC).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label>Platí do (volitelné)<input name="end_date" type="date" defaultValue={edit?.end_date ?? ''} /></label>
              <label>Projekt<select name="project_id" defaultValue={edit?.project_id ?? ''}><option value="">Režie firmy</option>{d.projects.filter((p) => !isInternal(p)).map((p) => <option key={p.id} value={p.id}>{p.code} {p.name}</option>)}</select></label>
              <label>Poznámka<input name="note" defaultValue={edit?.note ?? ''} /></label>
            </div>
            <div className="bar"><button>Uložit</button>{edit && <a className="btn s" href="/naklady">Zrušit</a>}</div>
          </form>
        </section>
        <section>
          <h2>Podle kategorie</h2>
          {cats.map(([k, v]) => <HBar key={k} label={cat.get(k) ?? 'Bez kategorie'} value={v} max={cats[0][1]} text={tkc(v)} color="var(--red)" />)}
          {!cats.length && <p className="note">Bez nákladů v období.</p>}
        </section>
      </div>
      <h2>Všechny položky</h2>
      <div className="scroll">
        <table>
          <thead><tr><th>Od</th><th>Kategorie</th><th>Dodavatel / popis</th><th>Projekt</th><th>Opakování</th><th className="n">Částka</th><th /></tr></thead>
          <tbody>
            {d.costs.map((c) => (
              <tr key={c.id}>
                <td>{c.start_date}</td><td>{c.category_id ? cat.get(c.category_id) : ''}</td><td>{c.supplier}<br /><span className="note">{c.note}</span></td>
                <td>{c.project_id ? proj.get(c.project_id)?.code : 'režie'}</td><td>{REC[c.recurrence]}{c.end_date ? ` do ${c.end_date}` : ''}</td>
                <td className="n">{kc(c.amount)}</td>
                <td style={{ whiteSpace: 'nowrap' }}><a className="btn s" style={{ minHeight: 34, padding: '4px 10px', fontSize: 13 }} href={`/naklady?edit=${c.id}`}>Upravit</a>{' '}
                  <form action={deleteCost} style={{ display: 'inline' }}><input type="hidden" name="id" value={c.id} /><button className="x">Smazat</button></form></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
