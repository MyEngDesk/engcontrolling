import Link from 'next/link'
import { BarList, fmt, XYChart } from '@/components/Charts'
import { Ctx, dimKey, DIMS, facts, factsFor, METRICS, metricValue, pivot, sortPivot, type Data, type Dim } from '@/lib/calc'
import { labeler } from '@/lib/labels'
import { parseQuery } from './query'

type D = Data & { disciplines: { id: string; name: string }[]; categories: { id: string; name: string }[] }

/** Hotové dotazy, které majitel potřebuje nejčastěji. */
const PRESETS: [string, Record<string, string>][] = [
  ['Hodiny lidí po měsících', { r: 'employee', c: 'month', m: 'h' }],
  ['Vytížení: podíl fakturovatelných hodin', { r: 'employee', m: 'billshare' }],
  ['Výnos klientů po čtvrtletích', { r: 'client', c: 'quarter', m: 'rev' }],
  ['Marže projektů', { r: 'project', m: 'margin' }],
  ['Hodiny projektů podle disciplín', { r: 'project', c: 'discipline', m: 'h' }],
  ['Realizovaná sazba podle člověka', { r: 'employee', m: 'rate' }],
  ['Příspěvek podle vedoucího projektu', { r: 'pm', m: 'contrib' }],
  ['Fixní cena vs. hodinové zakázky', { r: 'ptype', c: 'month', m: 'contrib' }],
]
const FILTER_DIMS: Dim[] = ['client', 'project', 'employee', 'discipline', 'ptype', 'pm']

export default function Analysis({ d, from, to, sp }: { d: D; from: string; to: string; sp: Record<string, string | undefined> }) {
  const ctx = new Ctx(d)
  const fs = facts(d, from, to, ctx), lab = labeler(d)
  const { row, col, metric, filters } = parseQuery(sp)
  const [, mName, unit] = METRICS.find(([k]) => k === metric)!
  const P = sortPivot(pivot(factsFor(fs, metric), row, col, filters), row, metric)
  const dimName = (k: Dim) => DIMS.find(([x]) => x === k)![1]

  const keep: [string, string][] = []
  for (const k of ['per', 'from', 'to']) if (sp[k]) keep.push([k, sp[k]!])
  const qs = (o: Record<string, string>) => new URLSearchParams([...keep, ['v', 'analyza'], ...Object.entries(o)]).toString()
  const cur: Record<string, string> = { r: row, m: metric, ...(col ? { c: col } : {}) }
  for (const [k, v] of Object.entries(filters)) cur['f_' + k] = v!
  const exportHref = `/reporty/export?${new URLSearchParams([...keep, ['kind', 'pivot'], ...Object.entries(cur)]).toString()}`

  // Hodnoty pro filtry: jen ty, které se v datech období vyskytují.
  const opts = (k: Dim) => [...new Set(fs.map((f) => dimKey(f, k)))].map((v) => [v, lab(k, v)] as const).sort((a, b) => a[1].localeCompare(b[1], 'cs'))

  const val = (a: Parameters<typeof metricValue>[0]) => metricValue(a, metric)
  const timeCol = col === 'month' || col === 'quarter' || col === 'year'
  const additive = !['margin', 'rate', 'billshare'].includes(metric)
  // Poměrový ukazatel, který nejde spočítat (např. marže interního projektu bez výnosu), nezobrazujeme.
  P.rows = P.rows.filter((r) => Number.isFinite(val(r.total)))
  const chartRows = P.rows.slice(0, 15)

  return (
    <>
      <p className="note">Vyberte, co chcete vidět v řádcích a sloupcích, a ukazatel. Data jsou za zvolené období. Režie a mzdy bez vykázaných hodin sem nevstupují (nelze je přiřadit projektu ani klientovi) – ty najdete v Reportu pro vedení.</p>
      <div className="chips">
        {PRESETS.map(([t, o]) => <Link key={t} href={`/reporty?${qs(o)}`}>{t}</Link>)}
      </div>
      <form method="get" action="/reporty" className="pan noprint">
        <input type="hidden" name="v" value="analyza" />
        {keep.map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
        <div className="fg" style={{ margin: 0 }}>
          <label>Řádky<select name="r" defaultValue={row}>{DIMS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
          <label>Sloupce<select name="c" defaultValue={col ?? ''}><option value="">— žádné —</option>{DIMS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
          <label>Ukazatel<select name="m" defaultValue={metric}>{METRICS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></label>
          {FILTER_DIMS.map((k) => (
            <label key={k}>Filtr: {dimName(k).toLowerCase()}
              <select name={'f_' + k} defaultValue={filters[k] ?? ''}>
                <option value="">Vše</option>
                {opts(k).map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            </label>
          ))}
        </div>
        <div className="bar" style={{ margin: '12px 0 0' }}>
          <button>Zobrazit</button>
          <Link className="btn s" href={`/reporty?${qs({})}`}>Zrušit výběr</Link>
          <span className="sp" />
          <a className="btn s" href={exportHref}>Stáhnout CSV (Excel)</a>
        </div>
      </form>

      {!P.rows.length ? <p className="empty">Pro tento výběr nejsou žádná data.</p> : (
        <>
          <div className="grid2" style={{ marginTop: 18 }}>
            <section className="card">
              <h2>{mName} podle: {dimName(row).toLowerCase()}</h2>
              {P.rows.length > 15 && <p className="note">Graf ukazuje prvních 15 řádků, tabulka všechny.</p>}
              <BarList catLabel={dimName(row)} unit={unit} items={chartRows.map((r) => ({
                label: lab(row, r.key), value: val(r.total), href: row === 'project' && r.key !== '—' ? `/projekty/${r.key}` : undefined,
              }))} />
            </section>
            {col && timeCol && (
              <section className="card">
                <h2>{mName} v čase</h2>
                <XYChart cats={P.cols.map((c) => lab(col, c))} unit={unit} catLabel={dimName(col)}
                  bars={additive ? [{ name: mName, color: 'var(--c1)', values: P.cols.map((c) => val(P.colTotals[c])) }] : []}
                  lines={additive ? [] : [{ name: mName, color: 'var(--c1)', values: P.cols.map((c) => val(P.colTotals[c])) }]} />
              </section>
            )}
          </div>
          <h2>Tabulka: {mName.toLowerCase()}</h2>
          <div className="scroll">
            <table>
              <thead><tr><th>{dimName(row)}</th>{col && P.cols.map((c) => <th key={c} className="n">{lab(col, c)}</th>)}<th className="n">Celkem</th></tr></thead>
              <tbody>
                {P.rows.map((r) => (
                  <tr key={r.key}>
                    <td>{lab(row, r.key)}</td>
                    {col && P.cols.map((c) => <td key={c} className="n">{r.cells[c] ? fmt(val(r.cells[c]), unit) : ''}</td>)}
                    <td className="n"><b>{fmt(val(r.total), unit)}</b></td>
                  </tr>
                ))}
                <tr className="tot">
                  <td>Celkem</td>
                  {col && P.cols.map((c) => <td key={c} className="n">{fmt(val(P.colTotals[c]), unit)}</td>)}
                  <td className="n">{fmt(val(P.total), unit)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  )
}
