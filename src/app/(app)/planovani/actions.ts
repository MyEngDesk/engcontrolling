'use server'
import { revalidatePath } from 'next/cache'
import { requireManager } from '@/lib/context'
import { numf, req } from '@/lib/forms'

/** Uloží plán jednoho člověka na jeden měsíc: pole alloc_<projectId> = hodiny. */
export async function savePlan(f: FormData) {
  const { supabase, org } = await requireManager()
  const employee_id = req(f, 'employee_id'), month = req(f, 'month')
  if (!/^\d{4}-\d{2}-01$/.test(month)) throw new Error('Neplatný měsíc')
  await supabase.from('allocations').delete().eq('org_id', org.id).eq('employee_id', employee_id).eq('month', month)
  const rows = [...f.keys()].filter((k) => k.startsWith('alloc_')).map((k) => ({ org_id: org.id, employee_id, month, project_id: k.slice(6), hours: numf(f, k) })).filter((r) => r.hours > 0)
  const extra = String(f.get('new_project') ?? '')
  if (extra && numf(f, 'new_hours') > 0 && !rows.some((r) => r.project_id === extra)) rows.push({ org_id: org.id, employee_id, month, project_id: extra, hours: numf(f, 'new_hours') })
  if (rows.length) {
    const { error } = await supabase.from('allocations').insert(rows)
    if (error) throw new Error(error.message)
  }
  revalidatePath('/planovani')
}
