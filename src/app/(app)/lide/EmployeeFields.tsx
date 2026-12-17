import { deleteEmployee, saveEmployee } from './actions'
import type { Employee } from '@/lib/types'

export default function EmployeeFields({ e, disciplines }: { e?: Employee; disciplines: { id: string; name: string }[] }) {
  return (
    <>
      <form action={saveEmployee}>
        {e && <input type="hidden" name="id" value={e.id} />}
        <div className="fg">
          <label>Jméno<input name="name" required defaultValue={e?.name ?? ''} /></label>
          <label>Pozice<input name="job_title" defaultValue={e?.job_title ?? ''} /></label>
          <label>Typ práce
            <select name="kind" defaultValue={e?.kind ?? 'billable'}><option value="billable">Výkonný (fakturovatelný)</option><option value="admin">Administrativa / režie</option></select>
          </label>
          <label>Úvazek
            <select name="contract" defaultValue={e?.contract ?? 'HPP'}><option value="HPP">HPP / zaměstnanec</option><option value="OSVC">OSVČ / externista</option><option value="DPP">DPP / DPČ</option></select>
          </label>
          <label>Hlavní disciplína
            <select name="discipline_id" defaultValue={e?.discipline_id ?? ''}><option value="">–</option>{disciplines.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
          </label>
          <label>Úvazek (h/týden)<input name="week_hours" type="number" step="any" defaultValue={e?.week_hours ?? 40} /></label>
          <label>Hrubá mzda (Kč/měs., HPP)<input name="salary" type="number" step="any" defaultValue={e?.salary ?? ''} /></label>
          <label>Benefity a další náklady (Kč/měs.)<input name="benefits" type="number" step="any" defaultValue={e?.benefits ?? ''} /></label>
          <label>Náklad Kč/h (OSVČ, DPP)<input name="hour_cost" type="number" step="any" defaultValue={e?.hour_cost ?? ''} /></label>
          <label>Prodejní sazba Kč/h<input name="bill_rate" type="number" step="any" defaultValue={e?.bill_rate ?? ''} /></label>
          <label>Nástup<input name="start_date" type="date" defaultValue={e?.start_date ?? ''} /></label>
          <label>Odchod<input name="end_date" type="date" defaultValue={e?.end_date ?? ''} /></label>
          <label>Aktivní<select name="active" defaultValue={e?.active === false ? '0' : '1'}><option value="1">Ano</option><option value="0">Ne</option></select></label>
          <label>ID v docházkovém systému<input name="ext_id" defaultValue={e?.ext_id ?? ''} /></label>
        </div>
        <div className="bar"><button>Uložit</button></div>
      </form>
      {e && (
        <form action={deleteEmployee} className="bar">
          <input type="hidden" name="id" value={e.id} />
          <button className="d">Smazat člověka včetně jeho hodin</button>
          <span className="note">Pokud člověk odešel, raději ho nastavte jako neaktivního, historie zůstane.</span>
        </form>
      )}
    </>
  )
}
