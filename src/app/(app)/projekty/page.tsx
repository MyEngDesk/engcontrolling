import Link from 'next/link'
import ProjectTable from '@/components/ProjectTable'
import { Empty } from '@/components/Bars'
import { loadData } from '@/lib/context'
import { isInternal } from '@/lib/calc'

const GROUPS = [['run', 'V běhu'], ['offer', 'Nabídky'], ['hold', 'Pozastaveno'], ['done', 'Dokončeno']] as const

export default async function Projects() {
  const d = await loadData()
  const ext = d.projects.filter((p) => !isInternal(p))
  return (
    <>
      <div className="bar"><h2 style={{ margin: 0 }}>Projekty</h2><span className="sp" /><Link className="btn" href="/projekty/novy">Nový projekt</Link></div>
      {!ext.length && <Empty>Zatím žádné projekty.</Empty>}
      {GROUPS.map(([s, t]) => {
        const l = ext.filter((p) => p.status === s)
        return l.length ? <section key={s}><h3 style={{ marginTop: 20 }}>{t} ({l.length})</h3><ProjectTable data={d} projects={l} /></section> : null
      })}
      <h3 style={{ marginTop: 28 }}>Interní činnosti</h3>
      <p className="note">Kódy pro čas, který se nefakturuje. Slouží pro výpočet vytížení a režie.</p>
      <table>
        <tbody>
          {d.projects.filter(isInternal).map((p) => (
            <tr className="cl" key={p.id}><td><Link href={`/projekty/${p.id}/upravit`}>{p.code}</Link></td><td>{p.name}</td><td>{p.is_absence ? <span className="tag t-n">absence</span> : null}</td></tr>
          ))}
        </tbody>
      </table>
      <p><Link className="btn s" href="/projekty/novy?interni=1">Přidat interní činnost</Link></p>
    </>
  )
}
