import Link from 'next/link'
import { getContext } from '@/lib/context'
import { dstr, holidays, monday, pdate, today } from '@/lib/calendar'
import { hh } from '@/lib/format'
import WeekGrid from './WeekGrid'
import CsvImport from './CsvImport'
import { deleteEntry } from './actions'
import { Empty } from '@/components/Bars'

type SP = Promise<Record<string, string | undefined>>
const shift = (d: string, k: number) => { const x = pdate(d); x.setDate(x.getDate() + k); return dstr(x) }

export default async function Timesheet({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams
  const { supabase, org, role, employeeId: me } = await getContext()
  const mgr = role !== 'employee'

  const [{ data: projs }, { data: discs }, emps] = await Promise.all([
    supabase.rpc('timesheet_projects', { p_org: org.id }),
    supabase.from('disciplines').select('id, name').eq('org_id', org.id).order('sort'),
    mgr ? supabase.from('employees').select('id, name, ext_id, discipline_id, active, week_hours').eq('org_id', org.id).order('name').then((r) => r.data ?? []) : Promise.resolve([]),
  ])
  if (!mgr && !me) return <Empty>Váš účet zatím není propojený se zaměstnancem. Požádejte manažera, aby vás propojil v Nastavení.</Empty>
  if (mgr && !emps.length) return <Empty>Nejdřív přidejte lidi v záložce <Link href="/lide">Lidé a vytížení</Link>.</Empty>

  const empId = mgr ? (emps.find((e) => e.id === sp.emp)?.id ?? emps.find((e) => e.active)?.id ?? emps[0].id) : me!
  const emp = mgr ? emps.find((e) => e.id === empId) : undefined
  const wk = monday(sp.w && /^\d{4}-\d{2}-\d{2}$/.test(sp.w) ? sp.w : today())
  const days = Array.from({ length: 7 }, (_, i) => shift(wk, i))
  const prevStart = shift(wk, -7)
  type Entry = { id: string; project_id: string; discipline_id: string | null; work_date: string; hours: number; note: string | null; source: string }
  const { data: entriesRaw } = await supabase.from('time_entries')
    .select('id, project_id, discipline_id, work_date, hours, note, source')
    .eq('org_id', org.id).eq('employee_id', empId).gte('work_date', prevStart).lte('work_date', days[6]).order('work_date')
  const entries = (entriesRaw ?? []) as Entry[]

  type R = { projectId: string; disciplineId: string | null; note: string; hours: Record<string, number> }
  const group = (list: Entry[]) => {
    const m = new Map<string, R>()
    for (const x of list) {
      const k = `${x.project_id}|${x.discipline_id ?? ''}`
      const r: R = m.get(k) ?? { projectId: x.project_id, disciplineId: x.discipline_id, note: x.note ?? '', hours: {} }
      r.hours[x.work_date] = (r.hours[x.work_date] ?? 0) + Number(x.hours)
      m.set(k, r)
    }
    return [...m.values()]
  }
  const cur = entries.filter((x) => x.work_date >= wk)
  const manual = group(cur.filter((x) => x.source === 'manual'))
  const imported = cur.filter((x) => x.source !== 'manual')
  const prev = group(entries.filter((x) => x.work_date < wk))
  const H = new Set([...holidays(+wk.slice(0, 4)), ...holidays(+days[6].slice(0, 4))])
  type TP = { id: string; code: string; name: string; type: string }
  const tps = (projs ?? []) as TP[]
  const projects = tps.map((p) => ({ id: p.id, name: `${p.code} ${p.name}`, internal: p.type === 'internal' }))
  const pname = new Map(projects.map((p) => [p.id, p.name]))
  const q = (o: Record<string, string>) => '?' + new URLSearchParams({ ...(mgr ? { emp: empId } : {}), w: wk, ...o }).toString()

  return (
    <>
      <h2 style={{ marginTop: 4 }}>{mgr ? 'Týdenní výkaz' : 'Můj výkaz'}</h2>
      <p className="note">Zapište hodiny po dnech a uložte. Uložení nahradí ručně zadané hodiny v tomto týdnu.</p>
      <form className="bar" method="get">
        {mgr && (
          <select name="emp" defaultValue={empId} aria-label="Člověk">
            {emps.filter((e) => e.active || e.id === empId).map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
          </select>
        )}
        <Link className="btn s" href={q({ w: shift(wk, -7) })} aria-label="Předchozí týden">←</Link>
        <input type="date" name="w" defaultValue={wk} aria-label="Týden" />
        <Link className="btn s" href={q({ w: shift(wk, 7) })} aria-label="Další týden">→</Link>
        <button className="s">Zobrazit</button>
        {emp && <span className="note">úvazek {Number(emp.week_hours)} h/týden</span>}
      </form>
      <WeekGrid key={`${empId}-${wk}`} employeeId={empId} days={days} holidays={days.filter((d) => H.has(d.slice(5)))}
        projects={projects} disciplines={discs ?? []} initial={manual} prevRows={prev}
        defaultDiscipline={emp?.discipline_id ?? null} />
      {imported.length > 0 && (
        <>
          <h3>Importované hodiny v tomto týdnu</h3>
          <table><tbody>{imported.map((x) => (
            <tr key={x.id}><td>{x.work_date}</td><td>{pname.get(x.project_id) ?? '?'}</td><td className="n">{hh(Number(x.hours))}</td><td>{x.note}</td>
              <td><form action={deleteEntry}><input type="hidden" name="id" value={x.id} /><button className="x">Smazat</button></form></td></tr>
          ))}</tbody></table>
        </>
      )}
      {mgr && (
        <div style={{ marginTop: 28 }}>
          <CsvImport employees={emps} projects={tps.map((p) => ({ id: p.id, name: p.name, code: p.code }))} disciplines={discs ?? []} />
        </div>
      )}
    </>
  )
}
