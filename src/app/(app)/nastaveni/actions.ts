'use server'
import { revalidatePath } from 'next/cache'
import { getContext, requireManager } from '@/lib/context'
import { numf, req, str } from '@/lib/forms'

export async function saveOrg(f: FormData) {
  const { supabase, org, role } = await getContext()
  if (role !== 'owner') throw new Error('Nastavení firmy může měnit jen majitel.')
  const { error } = await supabase.from('orgs').update({ name: req(f, 'name'), levy_pct: numf(f, 'levy_pct'), target_util_pct: numf(f, 'target_util_pct') }).eq('id', org.id)
  if (error) throw new Error(error.message)
  revalidatePath('/', 'layout')
}

const TABLE = { disc: 'disciplines', cat: 'cost_categories' } as const

export async function addItem(f: FormData) {
  const { supabase, org } = await requireManager()
  const t = TABLE[req(f, 'kind') as keyof typeof TABLE]
  const { error } = await supabase.from(t).insert({ org_id: org.id, name: req(f, 'name'), sort: 100 })
  if (error) throw new Error(error.code === '23505' ? 'Položka už existuje.' : error.message)
  revalidatePath('/nastaveni')
}

export async function renameItem(f: FormData) {
  const { supabase, org } = await requireManager()
  const t = TABLE[req(f, 'kind') as keyof typeof TABLE]
  const name = str(f, 'name')
  if (!name) return
  await supabase.from(t).update({ name }).eq('id', req(f, 'id')).eq('org_id', org.id)
  revalidatePath('/', 'layout')
}

export async function deleteItem(f: FormData) {
  const { supabase, org } = await requireManager()
  const t = TABLE[req(f, 'kind') as keyof typeof TABLE]
  await supabase.from(t).delete().eq('id', req(f, 'id')).eq('org_id', org.id)
  revalidatePath('/', 'layout')
}
