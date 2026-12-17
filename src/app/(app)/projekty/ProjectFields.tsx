import { saveProject, deleteProject } from './actions'
import type { Employee, Project } from '@/lib/types'

export default function ProjectFields({ p, employees, disciplines, budgets, internal }: {
  p?: Partial<Project>; employees: Employee[]; disciplines: { id: string; name: string }[]; budgets: Map<string, number>; internal?: boolean
}) {
  const intl = internal || p?.type === 'internal'
  return (
    <>
      <form action={saveProject}>
        {p?.id && <input type="hidden" name="id" value={p.id} />}
        <div className="fg">
          <label>Kód{intl ? '' : ' zakázky'}<input name="code" required defaultValue={p?.code ?? ''} /></label>
          <label>Název<input name="name" required defaultValue={p?.name ?? ''} /></label>
          {intl ? (
            <>
              <input type="hidden" name="type" value="internal" />
              <label style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" name="is_absence" defaultChecked={p?.is_absence} style={{ minHeight: 0 }} /> Absence (dovolená, nemoc)
              </label>
            </>
          ) : (
            <>
              <label>Klient<input name="client_name" defaultValue={p?.client_name ?? ''} /></label>
              <label>Projektový manažer
                <select name="pm_id" defaultValue={p?.pm_id ?? ''}>
                  <option value="">–</option>
                  {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
                </select>
              </label>
              <label>Typ smlouvy
                <select name="type" defaultValue={p?.type ?? 'fixed'}>
                  <option value="fixed">Fixní cena</option><option value="tm">Hodinová sazba (T&amp;M)</option>
                </select>
              </label>
              <label>Fakturace
                <select name="billing" defaultValue={p?.billing ?? 'milestones'}>
                  <option value="milestones">Po milnících</option><option value="monthly">Měsíčně podle odvedené práce</option>
                </select>
              </label>
              <label>Cena zakázky bez DPH (Kč)<input name="value" type="number" step="any" defaultValue={p?.value ?? ''} /></label>
              <label>Sazba pro klienta (Kč/h, u T&amp;M)<input name="rate" type="number" step="any" defaultValue={p?.rate ?? ''} /></label>
              <label>Stav
                <select name="status" defaultValue={p?.status ?? 'run'}>
                  <option value="offer">Nabídka</option><option value="run">V běhu</option><option value="hold">Pozastaveno</option><option value="done">Dokončeno</option>
                </select>
              </label>
              <label>Hotovo podle PM (%)<input name="progress_pct" type="number" step="any" min={0} max={100} defaultValue={p?.progress_pct ?? ''} /></label>
              <label>Začátek<input name="start_date" type="date" defaultValue={p?.start_date ?? ''} /></label>
              <label>Plánovaný konec<input name="end_date" type="date" defaultValue={p?.end_date ?? ''} /></label>
              <label>ID v externím systému<input name="ext_id" defaultValue={p?.ext_id ?? ''} /></label>
            </>
          )}
        </div>
        {!intl && (
          <>
            <h3>Rozpočet hodin podle disciplín</h3>
            <div className="fg">
              {disciplines.map((d) => (
                <label key={d.id}>{d.name}<input name={`budget_${d.id}`} type="number" step="any" min={0} defaultValue={budgets.get(d.id) ?? ''} /></label>
              ))}
              <label>Vlastní disciplína (nová)<input name="new_discipline" placeholder="např. HVAC" /></label>
              <label>Rozpočet nové disciplíny (h)<input name="new_discipline_hours" type="number" step="any" min={0} /></label>
            </div>
          </>
        )}
        <div className="bar"><button>Uložit</button></div>
      </form>
      {p?.id && (
        <form action={deleteProject} className="bar">
          <input type="hidden" name="id" value={p.id} />
          <button className="d">Smazat projekt včetně jeho hodin</button>
        </form>
      )}
    </>
  )
}
