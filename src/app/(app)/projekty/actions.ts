'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireManager } from '@/lib/context'
import { date, numf, oneOf, req, str } from '@/lib/forms'

export async function saveProject(f: FormData) {
  const { supabase, org } = await requireManager()
  const id = str(f, 'id')
  const type = oneOf(f, 'type', ['fixed', 'tm', 'internal'] as const, 'fixed')
  const row = {
    org_id: org.id,
    code: req(f, 'code'),
    name: req(f, 'name'),
    client_name: str(f, 'client_name'),
    pm_id: str(f, 'pm_id'),
    type,
    is_absence: f.get('is_absence') === 'on',
    value: numf(f, 'value'),
    rate: numf(f, 'rate'),
    billing: oneOf(f, 'billing', ['milestones', 'monthly'] as const, type === 'fixed' ? 'milestones' : 'monthly'),
    status: oneOf(f, 'status', ['offer', 'run', 'hold', 'done'] as const, 'run'),
    progress_pct: Math.min(100, Math.max(0, numf(f, 'progress_pct'))),
    start_date: date(f, 'start_date'),
    end_date: date(f, 'end_date'),
    ext_id: str(f, 'ext_id'),
  }
  const res = id
    ? await supabase.from('projects').update(row).eq('id', id).eq('org_id', org.id).select('id').single()
    : await supabase.from('projects').insert(row).select('id').single()
  if (res.error) throw new Error(res.error.code === '23505' ? 'Projekt s tímto kódem už existuje.' : res.error.message)
  const pid = res.data.id as string

  // Nová vlastní disciplína přímo z formuláře projektu
  const newDisc = str(f, 'new_discipline')
  if (newDisc) {
    const { data: dd } = await supabase.from('disciplines').upsert({ org_id: org.id, name: newDisc, sort: 100 }, { onConflict: 'org_id,name' }).select('id').single()
    if (dd && numf(f, 'new_discipline_hours')) f.set(`budget_${dd.id}`, String(numf(f, 'new_discipline_hours')))
  }
  // Rozpočty hodin podle disciplín: budget_<discipline_id>
  const budgets = [...f.keys()].filter((k) => k.startsWith('budget_')).map((k) => ({
    project_id: pid, org_id: org.id, discipline_id: k.slice(7), hours: numf(f, k),
  }))
  await supabase.from('project_budgets').delete().eq('project_id', pid)
  const nonZero = budgets.filter((b) => b.hours > 0)
  if (nonZero.length) {
    const { error } = await supabase.from('project_budgets').insert(nonZero)
    if (error) throw new Error(error.message)
  }
  revalidatePath('/', 'layout')
  redirect(type === 'internal' ? '/projekty' : `/projekty/${pid}`)
}

export async function deleteProject(f: FormData) {
  const { supabase, org } = await requireManager()
  const { error } = await supabase.from('projects').delete().eq('id', req(f, 'id')).eq('org_id', org.id)
  if (error) throw new Error(error.message)
  revalidatePath('/', 'layout')
  redirect('/projekty')
}

export async function addMilestone(f: FormData) {
  const { supabase, org } = await requireManager()
  const project_id = req(f, 'project_id')
  const { error } = await supabase.from('milestones').insert({
    org_id: org.id, project_id, name: req(f, 'name'), amount: numf(f, 'amount'), due_date: date(f, 'due_date'),
  })
  if (error) throw new Error(error.message)
  revalidatePath(`/projekty/${project_id}`)
}

export async function deleteMilestone(f: FormData) {
  const { supabase, org } = await requireManager()
  const { error } = await supabase.from('milestones').delete().eq('id', req(f, 'id')).eq('org_id', org.id)
  if (error) throw new Error(error.message)
  revalidatePath(`/projekty/${req(f, 'project_id')}`)
}
