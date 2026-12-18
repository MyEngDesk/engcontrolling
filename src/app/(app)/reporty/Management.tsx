import { BarList, XYChart, type Series } from '@/components/Charts'
import {
  backlog, Ctx, facts, isInternal, metricValue, monthlyKpis, pivot, receivablesAging, sortPivot, summarize, topWithOther, type Data,
} from '@/lib/calc'
import { labeler } from '@/lib/labels'
import { mlab, pc, tkc } from '@/lib/format'

type D = Data & { disciplines: { id: string; name: string }[]; categories: { id: string; name: string }[] }
const COLORS = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)', 'var(--c6)', 'var(--c7)']

/** Přehled pro majitele: trendy, klienti, projekty, struktura hodin, pohledávky a zásoba práce. */
export default function Management({ d, from: from0, to }: { d: D; from: string; to: string }) {
  const ctx = new Ctx(d)
  // Prázdné měsíce na začátku období (firma ještě nic neevidovala) v grafech nezobrazujeme.
  const S0 = summarize(d, from0, to)
  const from = S0.months.find((m) => { const o = S0.mon[m]; return o.rev || o.pers || o.dir || o.ovh || o.bill }) ?? from0
  const S = from === from0 ? S0 : summarize(d, from, to), t = S.tot, tu = Number(d.org.target_util_pct) / 100
  const K = monthlyKpis(S), cats = K.map((k) => mlab(k.month))
  const fs = facts(d, from, to, ctx), lab = labeler(d)
  const bl = backlog(d, ctx), aging = receivablesAging(d.invoices, d.today)
  const overdue = aging.d30 + aging.d60 + aging.d90 + aging.over90

  // Kumulovaný výsledek
  let run = 0
  const cum = K.map((k) => (run += k.profit))

  // Klienti
  const byClient = pivot(fs, 'client', null)
  const clients = topWithOther(byClient.rows.map((r) => ({ key: r.key, value: r.total.rev })).filter((x) => x.value > 0), 6)
  const revTot = clients.reduce((s, x) => s + x.value, 0)
  const top1 = clients[0] && clients[0].key !== 'Ostatní' ? clients[0].value / (revTot || 1) : 0

  // Projekty: příspěvek v období
  const byProj = sortPivot(pivot(fs, 'project', null), 'project', 'contrib').rows
    .filter((r) => { const p = ctx.proj.get(r.key); return p && !isInternal(p) })
    .slice(0, 12)

  // Hodiny podle disciplíny po měsících (top 6 + ostatní)
  const discP = pivot(fs.filter((f) => f.bh), 'discipline', 'month')
  discP.rows.sort((x, y) => y.total.h - x.total.h)
  const topD = discP.rows.slice(0, 6), restD = discP.rows.slice(6)
  const discSeries: Series[] = topD.map((r, i) => ({ name: lab('discipline', r.key), color: COLORS[i], values: S.months.map((m) => r.cells[m]?.h ?? 0) }))
  if (restD.length) discSeries.push({ name: 'Ostatní', color: 'var(--c0)', values: S.months.map((m) => restD.reduce((s, r) => s + (r.cells[m]?.h ?? 0), 0)) })

  // Struktura hodin: fakturovatelné / interní / absence
  const struct = { bill: S.months.map(() => 0), int: S.months.map(() => 0), abs: S.months.map(() => 0) }
  for (const h of d.hours) {
    const i = S.months.indexOf(h.month.slice(0, 7))
    if (i < 0) continue
    if (ctx.emp.get(h.employee_id)?.kind === 'admin') continue
    const p = ctx.proj.get(h.project_id)
    const k = p && !isInternal(p) ? 'bill' : p?.is_absence ? 'abs' : 'int'
    struct[k][i] += Number(h.hours) || 0
  }
  const capS = S.months.map((m) => S.mon[m].cap)

  const many = S.months.length > 1
  return (
    <>
      <div className="kpis">
        <div className="kpi"><span>Výnosy za období</span><b>{tkc(t.rev)}</b><span>marže {t.rev ? pc(t.profit / t.rev) : '–'} · výsledek {tkc(t.profit)}</span></div>
        <div className={`kpi ${t.util < tu ? 'hl' : ''}`}><span>Vytížení výkonných</span><b>{pc(t.util)}</b><span>cíl {pc(tu)}</span></div>
        <div className="kpi"><span>Zásoba práce</span><b>{tkc(bl.remaining)}</b><span>{Number.isFinite(bl.months) ? `≈ ${bl.months.toLocaleString('cs-CZ', { maximumFractionDigits: 1 })} měsíce práce` : 'zbývá na fixních zakázkách'}</span></div>
        <div className="kpi"><span>Nabídky v jednání</span><b>{tkc(bl.pipeline)}</b><span>hodnota otevřených nabídek</span></div>
        <div className={`kpi ${overdue ? 'hl' : ''}`}><span>Pohledávky po splatnosti</span><b>{tkc(overdue)}</b><span>z {tkc(overdue + aging.notDue)} nezaplaceno</span></div>
        <div className={`kpi ${top1 > 0.4 ? 'hl' : ''}`}><span>Největší klient</span><b>{pc(top1)}</b><span>podíl na výnosech{top1 > 0.4 ? ' – vysoká závislost' : ''}</span></div>
      </div>

      <div className="grid2" style={{ marginTop: 20 }}>
        <section className="card">
          <h2>Výnosy, náklady a výsledek</h2>
          <p className="note">Po měsících. Aktuální měsíc jen do dneška.</p>
          <XYChart cats={cats} unit="kc"
            bars={[{ name: 'Výnosy', color: 'var(--c1)', values: K.map((k) => k.rev) }, { name: 'Náklady', color: 'var(--c2)', values: K.map((k) => k.cost) }]}
            lines={[{ name: 'Výsledek', color: 'var(--c3)', values: K.map((k) => k.profit) }]} />
        </section>
        <section className="card">
          <h2>Kumulovaný výsledek</h2>
          <p className="note">Kolik firma od začátku období vydělala (nebo prodělala).</p>
          <XYChart cats={cats} unit="kc" bars={many ? [] : [{ name: 'Kumulovaný výsledek', color: 'var(--c3)', values: cum }]}
            lines={many ? [{ name: 'Kumulovaný výsledek', color: 'var(--c3)', values: cum }] : []} />
        </section>
        <section className="card">
          <h2>Vytížení výkonných lidí</h2>
          <p className="note">Fakturovatelné hodiny / kapacita. Přerušovaná čára je cíl.</p>
          <XYChart cats={cats} unit="pct" refLine={{ label: 'Cíl', value: tu }}
            bars={many ? [] : [{ name: 'Vytížení', color: 'var(--c1)', values: K.map((k) => k.util) }]}
            lines={many ? [{ name: 'Vytížení', color: 'var(--c1)', values: K.map((k) => k.util) }] : []} />
        </section>
        <section className="card">
          <h2>Sazba vs. bod zvratu</h2>
          <p className="note">Kolik vyděláme na fakturovatelné hodině a kolik potřebujeme, abychom pokryli všechny náklady.</p>
          <XYChart cats={cats} unit="kch"
            bars={many ? [] : [{ name: 'Realizovaná sazba', color: 'var(--c1)', values: K.map((k) => k.rate) }, { name: 'Bod zvratu', color: 'var(--c2)', values: K.map((k) => k.breakEven) }]}
            lines={many ? [{ name: 'Realizovaná sazba', color: 'var(--c1)', values: K.map((k) => k.rate) }, { name: 'Bod zvratu', color: 'var(--c2)', values: K.map((k) => k.breakEven) }] : []} />
        </section>
        <section className="card">
          <h2>Výnosy podle klienta</h2>
          <p className="note">Podíl na výnosech za období.</p>
          {clients.length ? <BarList catLabel="Klient" unit="kc" items={clients.map((c) => ({ label: c.key === '—' ? 'Bez klienta' : c.key, value: c.value }))}
            note={(v) => `${tkc(v)} · ${pc(v / (revTot || 1))}`} /> : <p className="note">Bez výnosů.</p>}
        </section>
        <section className="card">
          <h2>Příspěvek projektů</h2>
          <p className="note">Výnos − náklad práce − přímé náklady za období, před režií. Červeně projekty, které prodělávají.</p>
          {byProj.length ? <BarList catLabel="Projekt" unit="kc" items={byProj.map((r) => ({
            label: lab('project', r.key), value: metricValue(r.total, 'contrib'), href: `/projekty/${r.key}`,
            sub: `Výnos ${tkc(r.total.rev)}, marže ${pc(metricValue(r.total, 'margin'))}`,
          }))} note={(v) => tkc(v)} /> : <p className="note">Bez dat.</p>}
        </section>
        <section className="card">
          <h2>Struktura hodin výkonných lidí</h2>
          <p className="note">Na co padá čas výkonných lidí ve srovnání s jejich kapacitou.</p>
          <XYChart cats={cats} unit="h" stacked
            bars={[{ name: 'Fakturovatelné', color: 'var(--c1)', values: struct.bill }, { name: 'Interní', color: 'var(--c4)', values: struct.int }, { name: 'Absence', color: 'var(--c0)', values: struct.abs }]}
            lines={many ? [{ name: 'Kapacita', color: 'var(--c7)', values: capS }] : []} />
        </section>
        <section className="card">
          <h2>Fakturovatelné hodiny podle disciplíny</h2>
          <p className="note">Které obory firmu živí.</p>
          {discSeries.length ? <XYChart cats={cats} unit="h" stacked bars={discSeries} /> : <p className="note">Bez dat.</p>}
        </section>
        <section className="card">
          <h2>Pohledávky podle stáří</h2>
          <p className="note">Nezaplacené faktury k dnešku podle dnů po splatnosti.</p>
          <BarList catLabel="Stáří" unit="kc" color="var(--c1)" items={[
            { label: 'Do splatnosti', value: aging.notDue }, { label: '1–30 dní po', value: aging.d30 }, { label: '31–60 dní po', value: aging.d60 },
            { label: '61–90 dní po', value: aging.d90 }, { label: 'Přes 90 dní', value: aging.over90 },
          ]} note={(v) => tkc(v)} />
        </section>
      </div>
      <p className="note">Zásoba práce = cena běžících fixních zakázek minus výnos dosud uznaný podle odpracovaných hodin. Měsíce = zásoba / průměrný výnos za poslední 3 uzavřené měsíce. Hodinové zakázky v zásobě nejsou.</p>
    </>
  )
}
