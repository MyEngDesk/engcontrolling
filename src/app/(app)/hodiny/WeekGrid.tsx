'use client'
import { useMemo, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { saveWeek } from './actions'

type Opt = { id: string; name: string }
type Row = { projectId: string; disciplineId: string | null; note: string; hours: Record<string, number> }
const DN = ['Po', 'Út', 'St', 'Čt', 'Pá', 'So', 'Ne']
const parse = (v: string) => { const n = parseFloat(v.replace(',', '.')); return Number.isFinite(n) && n > 0 ? Math.min(24, n) : 0 }
const fmt = (n: number) => (Math.round(n * 10) / 10).toLocaleString('cs-CZ')

export default function WeekGrid({ employeeId, days, holidays, projects, disciplines, initial, defaultDiscipline, prevRows }: {
  employeeId: string; days: string[]; holidays: string[]; projects: (Opt & { internal: boolean })[]; disciplines: Opt[]
  initial: Row[]; defaultDiscipline: string | null; prevRows: Row[]
}) {
  const empty = (): Row => ({ projectId: '', disciplineId: defaultDiscipline, note: '', hours: {} })
  const [rows, setRows] = useState<Row[]>(initial.length ? initial : [empty()])
  const [msg, setMsg] = useState<string>('')
  const [pending, start] = useTransition()
  const router = useRouter()
  const upd = (i: number, r: Partial<Row>) => setRows((rs) => rs.map((x, j) => (j === i ? { ...x, ...r } : x)))
  const tot = useMemo(() => days.map((d) => rows.reduce((s, r) => s + (r.hours[d] || 0), 0)), [rows, days])
  const dirty = JSON.stringify(rows) !== JSON.stringify(initial.length ? initial : [empty()])

  const save = () => {
    if (rows.some((r) => !r.projectId && Object.values(r.hours).some(Boolean))) return setMsg('U každého řádku s hodinami vyberte projekt.')
    start(async () => {
      const res = await saveWeek({ employeeId, weekStart: days[0], rows: rows.filter((r) => r.projectId) })
      setMsg(res.ok ? 'Týden uložen.' : res.error ?? 'Uložení se nepovedlo.')
      if (res.ok) router.refresh()
    })
  }
  const copyPrev = () => {
    const add = prevRows.filter((p) => !rows.some((r) => r.projectId === p.projectId && r.disciplineId === p.disciplineId)).map((p) => ({ ...p, hours: {}, note: '' }))
    if (!add.length) return setMsg('Minulý týden nemá žádné další řádky.')
    setRows((rs) => [...rs.filter((r) => r.projectId || Object.keys(r.hours).length), ...add])
  }

  return (
    <>
      <div className="scroll">
        <table className="wk">
          <thead>
            <tr><th>Projekt / činnost</th><th>Disciplína</th>
              {days.map((d, i) => <th key={d} className="n">{DN[i]} {+d.slice(8)}.{+d.slice(5, 7)}.{holidays.includes(d) && <><br /><span className="tag t-n">svátek</span></>}</th>)}
              <th className="n">Celkem</th><th>Poznámka</th><th /></tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                <td>
                  <select value={r.projectId} aria-label="Projekt" onChange={(e) => {
                    const p = projects.find((x) => x.id === e.target.value)
                    upd(i, { projectId: e.target.value, disciplineId: p?.internal ? null : r.disciplineId ?? defaultDiscipline })
                  }}>
                    <option value="">– vyberte –</option>
                    <optgroup label="Zakázky">{projects.filter((p) => !p.internal).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
                    <optgroup label="Interní">{projects.filter((p) => p.internal).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</optgroup>
                  </select>
                </td>
                <td>
                  <select value={r.disciplineId ?? ''} aria-label="Disciplína" onChange={(e) => upd(i, { disciplineId: e.target.value || null })}>
                    <option value="">–</option>{disciplines.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </td>
                {days.map((d) => (
                  <td key={d}>
                    <input inputMode="decimal" aria-label={`Hodiny ${d}`} defaultValue={r.hours[d] ? fmt(r.hours[d]) : ''}
                      onBlur={(e) => { const v = parse(e.target.value); const h = { ...r.hours }; if (v) h[d] = v; else delete h[d]; upd(i, { hours: h }); e.target.value = v ? fmt(v) : '' }} />
                  </td>
                ))}
                <td className="n"><b>{fmt(Object.values(r.hours).reduce((a, b) => a + b, 0))} h</b></td>
                <td><input value={r.note} aria-label="Poznámka" style={{ width: 160 }} onChange={(e) => upd(i, { note: e.target.value })} /></td>
                <td><button type="button" className="x" aria-label="Odebrat řádek" onClick={() => setRows((rs) => (rs.length > 1 ? rs.filter((_, j) => j !== i) : [empty()]))}>✕</button></td>
              </tr>
            ))}
            <tr>
              <td colSpan={2}><button type="button" className="x" onClick={() => setRows((rs) => [...rs, empty()])}>+ Přidat řádek</button></td>
              {tot.map((t, i) => <td key={i} className="n"><b>{t ? fmt(t) : ''}</b></td>)}
              <td className="n"><b>{fmt(tot.reduce((a, b) => a + b, 0))} h</b></td><td colSpan={2} />
            </tr>
          </tbody>
        </table>
      </div>
      <div className="bar">
        <button onClick={save} disabled={pending}>{pending ? 'Ukládám…' : 'Uložit týden'}</button>
        <button className="s" type="button" onClick={copyPrev}>Zkopírovat řádky z minulého týdne</button>
        {dirty && <span className="note">Neuložené změny</span>}
        <span role="status">{msg}</span>
      </div>
    </>
  )
}
