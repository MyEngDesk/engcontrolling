import { requireManager } from '@/lib/context'
import { addItem, clearDemo, deleteItem, loadDemo, renameItem, saveOrg } from './actions'
import { DEMO_PREFIX } from '@/lib/demo'

function List({ kind, title, items }: { kind: 'disc' | 'cat'; title: string; items: { id: string; name: string }[] }) {
  return (
    <section>
      <h2>{title}</h2>
      <table><tbody>{items.map((i) => (
        <tr key={i.id}>
          <td>
            <form action={renameItem} style={{ display: 'flex', gap: 6 }}>
              <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={i.id} />
              <input name="name" defaultValue={i.name} aria-label={`Název ${i.name}`} style={{ flex: 1 }} /><button className="x">Uložit</button>
            </form>
          </td>
          <td><form action={deleteItem}><input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={i.id} /><button className="x">Smazat</button></form></td>
        </tr>
      ))}</tbody></table>
      <form action={addItem} className="bar"><input type="hidden" name="kind" value={kind} /><input name="name" required placeholder="Nová položka" aria-label="Nová položka" /><button className="s">Přidat</button></form>
    </section>
  )
}

export default async function Settings() {
  const { supabase, org, role } = await requireManager()
  const [{ data: disc }, { data: cats }, { data: members }] = await Promise.all([
    supabase.from('disciplines').select('id, name').eq('org_id', org.id).order('sort'),
    supabase.from('cost_categories').select('id, name').eq('org_id', org.id).order('sort'),
    supabase.from('memberships').select('user_id, role, employee_id').eq('org_id', org.id),
  ])
  const { count: demo } = await supabase.from('employees').select('id', { count: 'exact', head: true }).eq('org_id', org.id).like('ext_id', `${DEMO_PREFIX}%`)
  return (
    <>
      <section className="pan" style={{ marginTop: 4 }}>
        <h3>Ukázková data</h3>
        {demo ? (
          <>
            <p>Ukázková data jsou načtená: lidé označení „(ukázka)“ a zakázky DEMO-01 až DEMO-05. Smazáním zmizí jen ona, vaše vlastní data zůstanou.</p>
            <form action={clearDemo}><button className="d">Smazat ukázková data</button></form>
          </>
        ) : (
          <>
            <p>Pro vyzkoušení: 8 lidí, 5 zakázek, hodiny za poslední 4 měsíce, náklady, faktury, milníky a plán kapacit. Vaše vlastní data zůstanou, ukázku jde kdykoli smazat.</p>
            <form action={loadDemo}><button>Načíst ukázková data</button></form>
          </>
        )}
      </section>
      <h2>Nastavení firmy</h2>
      <form action={saveOrg}>
        <div className="fg">
          <label>Název firmy<input name="name" defaultValue={org.name} disabled={role !== 'owner'} /></label>
          <label>Odvody zaměstnavatele (%)<input name="levy_pct" type="number" step="any" defaultValue={org.levy_pct} disabled={role !== 'owner'} /></label>
          <label>Cílové vytížení výkonných (%)<input name="target_util_pct" type="number" step="any" defaultValue={org.target_util_pct} disabled={role !== 'owner'} /></label>
        </div>
        {role === 'owner' && <button>Uložit</button>}
      </form>
      <div className="grid2">
        <List kind="disc" title="Disciplíny" items={disc ?? []} />
        <List kind="cat" title="Kategorie nákladů" items={cats ?? []} />
      </div>
      <h2>Uživatelé</h2>
      <p className="note">Počet uživatelů: {members?.length ?? 0}. Pozvánky pro manažery a zaměstnance (s přístupem jen k vlastnímu výkazu) přijdou v další verzi. Databáze už přístupová práva hlídá.</p>
    </>
  )
}
