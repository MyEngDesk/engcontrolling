import Link from 'next/link'
import { Suspense } from 'react'
import PeriodSelect from '@/components/PeriodSelect'
import { loadData } from '@/lib/context'
import { periodRange } from '@/lib/calc'
import { mlab } from '@/lib/format'
import Management from './Management'
import Analysis from './Analysis'
import Exports from './Exports'
import PrintButton from './PrintButton'

type SP = Promise<Record<string, string | undefined>>

const TABS: [string, string][] = [['vedeni', 'Report pro vedení'], ['analyza', 'Analýza dat'], ['export', 'Export do Excelu']]

export default async function Reports({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams
  const d = await loadData()
  const v = TABS.some(([k]) => k === sp.v) ? sp.v! : 'vedeni'
  const [a, b] = periodRange(sp.per ?? 'ytd', d.today, sp.from, sp.to)
  const keep = new URLSearchParams()
  for (const k of ['per', 'from', 'to']) if (sp[k]) keep.set(k, sp[k]!)
  const href = (t: string) => `/reporty?${new URLSearchParams([...keep, ['v', t]]).toString()}`
  return (
    <>
      <nav className="tabs" aria-label="Typ reportu">
        {TABS.map(([k, t]) => <Link key={k} href={href(k)} className={k === v ? 'on' : ''} aria-current={k === v ? 'page' : undefined}>{t}</Link>)}
      </nav>
      <div className="bar noprint">
        <Suspense><PeriodSelect label={`${mlab(a)} – ${mlab(b)}`} /></Suspense>
        <span className="sp" />
        {v === 'vedeni' && <PrintButton />}
      </div>
      <p className="printonly note">Report za období {mlab(a)} – {mlab(b)}, vytištěno {new Date(d.today).toLocaleDateString('cs-CZ')}</p>
      {v === 'vedeni' && <Management d={d} from={a} to={b} />}
      {v === 'analyza' && <Analysis d={d} from={a} to={b} sp={sp} />}
      {v === 'export' && <Exports from={a} to={b} keep={keep.toString()} />}
    </>
  )
}
