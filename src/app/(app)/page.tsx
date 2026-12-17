import Link from 'next/link'
import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import PeriodSelect from '@/components/PeriodSelect'
import { Empty, HBar } from '@/components/Bars'
import ProjectTable from '@/components/ProjectTable'
import { getContext, loadData } from '@/lib/context'
import { Ctx, isInternal, periodRange, projectHealth, summarize } from '@/lib/calc'
import { hh, kc, mlab, pc, tkc } from '@/lib/format'

type SP = Promise<Record<string, string | undefined>>

export default async function Dashboard({ searchParams }: { searchParams: SP }) {
  const { role } = await getContext()
  if (role === 'employee') redirect('/hodiny')
  const sp = await searchParams
  const d = await loadData()
  const ext = d.projects.filter((p) => !isInternal(p))
  if (!d.employees.length && !ext.length)
    return (
      <>
        <p className="lead">Vítejte. Zatím tu nejsou žádná data.</p>
        <Empty>
          <p>Začněte zadáním lidí a projektů. Pak zapisujte hodiny a náklady a přehled se začne plnit.</p>
          <div className="bar" style={{ justifyContent: 'center' }}>
            <Link className="btn" href="/lide/novy">Přidat člověka</Link>
            <Link className="btn s" href="/projekty/novy">Přidat projekt</Link>
          </div>
        </Empty>
      </>
    )

  const [a, b] = periodRange(sp.per ?? 'ytd', d.today, sp.from, sp.to)
  const S = summarize(d, a, b), t = S.tot, tu = Number(d.org.target_util_pct) / 100
  const ctx = new Ctx(d)
  const running = ext.filter((p) => p.status === 'run')
  const risky = running.filter((p) => ['over', 'watch'].includes(projectHealth(d, p, ctx).tag))
  const lead = `${t.profit >= 0 ? 'Firma je za období v zisku' : 'Firma je za období ve ztrátě'} ${kc(Math.abs(t.profit))}${t.rev ? ` (marže ${pc(t.profit / t.rev)})` : ''}. Vytížení výkonných lidí je ${pc(t.util)} při cíli ${pc(tu)}${risky.length ? `, ${risky.length} ${risky.length === 1 ? 'projekt potřebuje' : 'projekty potřebují'} pozornost` : ''}.`
  const maxM = Math.max(1, ...S.months.map((m) => { const o = S.mon[m]; return Math.max(o.rev, o.pers + o.dir + o.ovh) }))
  const workers = d.employees.filter((e) => e.active && e.kind !== 'admin')
  const discName = new Map(d.disciplines.map((x) => [x.id, x.name]))
  const catName = new Map(d.categories.map((x) => [x.id, x.name]))
  const disc = Object.entries(S.disc).sort((x, y) => y[1] - x[1]), dmax = Math.max(1, ...disc.map((x) => x[1]))
  const cats = Object.entries(S.cat).sort((x, y) => y[1] - x[1]), cmax = Math.max(1, ...cats.map((x) => x[1]))

  return (
    <>
      <Suspense><PeriodSelect label={`${mlab(a)} – ${mlab(b)}`} /></Suspense>
      <p className="lead">{lead}</p>
      <div className="kpis">
        <div className="kpi"><span>Výnosy (odvedená práce)</span><b>{tkc(t.rev)}</b><span>Kč za období</span></div>
        <div className="kpi"><span>Náklady celkem</span><b>{tkc(t.cost)}</b><span>mzdy {tkc(t.pers)} · režie {tkc(t.ovh)} · přímé {tkc(t.dir)}</span></div>
        <div className={`kpi ${t.profit < 0 ? 'hl' : ''}`}><span>Provozní výsledek</span><b>{tkc(t.profit)}</b><span>marže {t.rev ? pc(t.profit / t.rev) : '–'}</span></div>
        <div className={`kpi ${t.util < tu ? 'hl' : ''}`}><span>Vytížení výkonných</span><b>{pc(t.util)}</b><span>{hh(t.bill)} fakturovatelných z {hh(t.cap)}</span></div>
        <div className="kpi"><span>Realizovaná sazba</span><b>{Math.round(t.realRate).toLocaleString('cs-CZ')}</b><span>Kč / fakturovatelnou hodinu</span></div>
        <div className={`kpi ${t.realRate < t.breakEven ? 'hl' : ''}`}><span>Bod zvratu</span><b>{Math.round(t.breakEven).toLocaleString('cs-CZ')}</b><span>Kč/h potřeba k pokrytí všech nákladů</span></div>
      </div>
      <div className="grid2">
        <section>
          <h2>Výnosy a náklady po měsících</h2>
          <div className="leg"><span><i style={{ background: 'var(--sl)' }} />Výnosy</span><span><i style={{ background: 'var(--red)' }} />Náklady</span></div>
          {S.months.slice(-12).map((m) => {
            const o = S.mon[m], c = o.pers + o.dir + o.ovh
            return (
              <div className="mb" key={m}>
                <span>{mlab(m)}</span>
                <div title={`Výnosy ${kc(o.rev)}, náklady ${kc(c)}`}>
                  <i style={{ width: `${(o.rev / maxM) * 100}%`, background: 'var(--sl)' }} />
                  <i style={{ width: `${(c / maxM) * 100}%`, background: 'var(--red)' }} />
                </div>
              </div>
            )
          })}
          <p className="note">Aktuální měsíc se počítá jen do dneška. Zisk na každé fakturovatelné hodině: {kc(t.realRate - t.breakEven)}.</p>
        </section>
        <section>
          <h2>Vytížení lidí</h2>
          <p className="note">Fakturovatelné hodiny / kapacita. Svislá čára = cíl {pc(tu)}.</p>
          {workers.map((e) => {
            const r = S.emp[e.id], u = r.cap ? r.bill / r.cap : 0
            return <HBar key={e.id} label={e.name} value={u} max={1} text={`${pc(u)} · ${hh(r.bill)}`} target={tu} color={u < tu * 0.8 ? 'var(--warn)' : undefined} />
          })}
          {!workers.length && <p className="note">Žádní výkonní lidé.</p>}
        </section>
      </div>
      <h2>Projekty v běhu</h2>
      <ProjectTable data={d} projects={running} summary={S} />
      <div className="grid2">
        <section>
          <h2>Hodiny podle disciplíny</h2>
          {disc.map(([k, h]) => <HBar key={k} label={discName.get(k) ?? 'Bez disciplíny'} value={h} max={dmax} text={hh(h)} />)}
          {!disc.length && <p className="note">Bez dat.</p>}
        </section>
        <section>
          <h2>Náklady podle kategorie</h2>
          {cats.map(([k, v]) => <HBar key={k} label={catName.get(k) ?? 'Bez kategorie'} value={v} max={cmax} text={tkc(v)} color="var(--red)" />)}
          {!cats.length && <p className="note">Bez nákladů.</p>}
        </section>
      </div>
    </>
  )
}
