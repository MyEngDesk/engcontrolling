'use server'
import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { requireManager } from '@/lib/context'
import { date, numf, oneOf, req, str } from '@/lib/forms'

export async function saveEmployee(f: FormData) {
  const { supabase, org } = await requireManager()
  const id = str(f, 'id')
  const row = {
    org_id: org.id,
    name: req(f, 'name'),
    job_title: str(f, 'job_title'),
    kind: oneOf(f, 'kind', ['billable', 'admin'] as const, 'billable'),
    contract: oneOf(f, 'contract', ['HPP', 'OSVC', 'DPP'] as const, 'HPP'),
    discipline_id: str(f, 'discipline_id'),
    week_hours: numf(f, 'week_hours') || 40,
    salary: numf(f, 'salary'),
    benefits: numf(f, 'benefits'),
    hour_cost: numf(f, 'hour_cost'),
    bill_rate: numf(f, 'bill_rate'),
    start_date: date(f, 'start_date'),
    end_date: date(f, 'end_date'),
    active: f.get('active') !== '0',
    ext_id: str(f, 'ext_id'),
  }
  const { error } = id
    ? await supabase.from('employees').update(row).eq('id', id).eq('org_id', org.id)
    : await supabase.from('employees').insert(row)
  if (error) throw new Error(error.message)
  revalidatePath('/', 'layout')
  redirect('/lide')
}

export async function deleteEmployee(f: FormData) {
  const { supabase, org } = await requireManager()
  const { error } = await supabase.from('employees').delete().eq('id', req(f, 'id')).eq('org_id', org.id)
  if (error) throw new Error(error.message)
  revalidatePath('/', 'layout')
  redirect('/lide')
}
