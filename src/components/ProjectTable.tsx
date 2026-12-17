import Link from 'next/link'
import { Ctx, projectHealth, TAG_LABEL, type Data, type Summary } from '@/lib/calc'
import { hh, kc, pc } from '@/lib/format'
import type { Project } from '@/lib/types'

export default function ProjectTable({ data, projects, summary }: { data: Data; projects: Project[]; summary?: Summary }) {
  if (!projects.length) return <p className="note">Žádné projekty.</p>
  const ctx = new Ctx(data)
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr><th>Projekt</th><th>Typ</th><th className="n">Hodiny / rozpočet</th><th className="n">Čerpání</th><th className="n">Hotovo</th>
            {summary && <th className="n">Výnos v období</th>}<th className="n">Marže (odhad)</th><th className="n">Nevyfakt.</th><th>Stav</th></tr>
        </thead>
        <tbody>
          {projects.map((p) => {
            const h = projectHealth(data, p, ctx), [cls, label] = TAG_LABEL[h.tag]
            return (
              <tr className="cl" key={p.id}>
                <td><Link href={`/projekty/${p.id}`}><b>{p.code}</b> {p.name}<br /><span className="note">{p.client_name}</span></Link></td>
                <td>{p.type === 'tm' ? 'Hodinově' : 'Fixní cena'}</td>
                <td className="n">{hh(h.hours)} / {h.budgetH ? hh(h.budgetH) : '–'}</td>
                <td className="n">{pc(h.spent)}</td>
                <td className="n">{p.type === 'tm' ? '–' : pc(h.progress)}</td>
                {summary && <td className="n">{kc(summary.proj[p.id]?.rev ?? 0)}</td>}
                <td className="n">{pc(h.margin)}</td>
                <td className="n">{kc(h.unbilled)}</td>
                <td><span className={`tag ${cls}`}>{label}</span></td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
