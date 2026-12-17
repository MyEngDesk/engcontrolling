'use client'
import { useState, useTransition } from 'react'
import { importEntries } from './actions'

type Ref = { id: string; name: string; ext_id?: string | null; code?: string; discipline_id?: string | null }
const pad = (s: string) => s.padStart(2, '0')
const normDate = (s: string) => {
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`
  m = s.match(/^(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})/); return m ? `${m[3]}-${pad(m[2])}-${pad(m[1])}` : ''
}
function parseCSV(t: string) {
  const L = t.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim())
  if (!L.length) return []
  const sep = (L[0].match(/;/g) || []).length >= (L[0].match(/,/g) || []).length ? ';' : ','
  return L.map((l) => { const o: string[] = []; let c = '', q = false; for (const ch of l) { if (ch === '"') q = !q; else if (ch === sep && !q) { o.push(c); c = '' } else c += ch } o.push(c); return o.map((s) => s.trim()) })
}

export default function CsvImport({ employees, projects, disciplines }: { employees: Ref[]; projects: Ref[]; disciplines: Ref[] }) {
  const [rows, setRows] = useState<Parameters<typeof importEntries>[0]>([])
  const [errs, setErrs] = useState<string[]>([])
  const [msg, setMsg] = useState('')
  const [pending, start] = useTransition()
  const lc = (s?: string | null) => String(s ?? '').toLowerCase()
  const onFile = async (f?: File) => {
    if (!f) return
    const ok: typeof rows = [], err: string[] = []
    parseCSV(await f.text()).forEach((r, i) => {
      const d = normDate(r[0] ?? '')
      if (!d) { if (i > 0) err.push(`Řádek ${i + 1}: neplatné datum`); return }
      const e = employees.find((x) => r[1] && lc(x.ext_id) === lc(r[1])) ?? employees.find((x) => lc(x.name) === lc(r[1]))
      const p = projects.find((x) => lc(x.code) === lc(r[2])) ?? projects.find((x) => x.ext_id && lc(x.ext_id) === lc(r[2]))
      const h = parseFloat(String(r[4] ?? '').replace(',', '.'))
      if (!e) return err.push(`Řádek ${i + 1}: neznámý člověk „${r[1]}“`)
      if (!p) return err.push(`Řádek ${i + 1}: neznámý projekt „${r[2]}“`)
      if (!(h > 0 && h <= 24)) return err.push(`Řádek ${i + 1}: neplatné hodiny`)
      const disc = disciplines.find((x) => lc(x.name) === lc(r[3]))?.id ?? e.discipline_id ?? null
      ok.push({ employeeId: e.id, projectId: p.id, disciplineId: disc, date: d, hours: h, note: r[5] ?? '' })
    })
    setRows(ok); setErrs(err); setMsg('')
  }
  return (
    <section className="pan">
      <h3>Import hodin z CSV</h3>
      <p className="note">Sloupce: <code>datum;zamestnanec;projekt;disciplina;hodiny;poznamka</code>. Člověk podle jména nebo ID v docházce, projekt podle kódu nebo externího ID. Duplicitní řádky se přeskočí.</p>
      <input type="file" accept=".csv,.txt,text/csv" aria-label="CSV soubor" onChange={(e) => onFile(e.target.files?.[0])} />
      {(rows.length > 0 || errs.length > 0) && (
        <>
          <p><b>{rows.length}</b> platných řádků, {errs.length} chyb.</p>
          {errs.length > 0 && <ul className="note">{errs.slice(0, 12).map((x) => <li key={x}>{x}</li>)}</ul>}
          {rows.length > 0 && <button disabled={pending} onClick={() => start(async () => {
            const r = await importEntries(rows)
            setMsg(r.ok ? `Importováno ${r.count} nových záznamů.` : r.error ?? 'Chyba'); if (r.ok) setRows([])
          })}>Importovat</button>}
        </>
      )}
      <p role="status">{msg}</p>
    </section>
  )
}
