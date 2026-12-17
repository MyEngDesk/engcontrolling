'use server'
import { revalidatePath } from 'next/cache'
import { requireManager } from '@/lib/context'
import { date, numf, oneOf, req, str } from '@/lib/forms'

export async function saveCost(f: FormData) {
  const { supabase, org } = await requireManager()
  const id = str(f, 'id')
  const row = {
    org_id: org.id, category_id: str(f, 'category_id'), supplier: str(f, 'supplier'), amount: numf(f, 'amount'),
    start_date: date(f, 'start_date') ?? req(f, 'start_date'), recurrence: oneOf(f, 'recurrence', ['none', 'month', 'year'] as const, 'none'),
    end_date: date(f, 'end_date'), project_id: str(f, 'project_id'), note: str(f, 'note'),
  }
  const { error } = id ? await supabase.from('costs').update(row).eq('id', id).eq('org_id', org.id) : await supabase.from('costs').insert(row)
  if (error) throw new Error(error.message)
  revalidatePath('/', 'layout')
}

export async function deleteCost(f: FormData) {
  const { supabase, org } = await requireManager()
  await supabase.from('costs').delete().eq('id', req(f, 'id')).eq('org_id', org.id)
  revalidatePath('/', 'layout')
}
