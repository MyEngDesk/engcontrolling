'use server'
import { revalidatePath } from 'next/cache'
import { getContext, requireManager } from '@/lib/context'
import { numf, req, str } from '@/lib/forms'
import { buildDemo, DEMO_NOTE, DEMO_PREFIX } from '@/lib/demo'
import { today } from '@/lib/calendar'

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

// ---------------------------------------------------------------- ukázková data

async function wipeDemo(supabase: Awaited<ReturnType<typeof requireManager>>['supabase'], orgId: string) {
  await supabase.from('costs').delete().eq('org_id', orgId).eq('note', DEMO_NOTE)
  await supabase.from('projects').delete().eq('org_id', orgId).like('ext_id', `${DEMO_PREFIX}%`)
  await supabase.from('employees').delete().eq('org_id', orgId).like('ext_id', `${DEMO_PREFIX}%`)
}

export async function loadDemo() {
  const { supabase, org } = await requireManager()
  const { count } = await supabase.from('employees').select('id', { count: 'exact', head: true }).eq('org_id', org.id).like('ext_id', `${DEMO_PREFIX}%`)
  if (count) throw new Error('Ukázková data už jsou načtená.')
  const [{ data: disc }, { data: projs }, { data: cats }] = await Promise.all([
    supabase.from('disciplines').select('id, name').eq('org_id', org.id),
    supabase.from('projects').select('id, code').eq('org_id', org.id).eq('type', 'internal'),
    supabase.from('cost_categories').select('id, name').eq('org_id', org.id),
  ])
  const d = buildDemo({
    today: today(),
    disciplines: new Map((disc ?? []).map((x) => [x.name, x.id])),
    internal: new Map((projs ?? []).map((x) => [x.code, x.id])),
    categories: new Map((cats ?? []).map((x) => [x.name, x.id])),
    uuid: () => crypto.randomUUID(),
  })
  const withOrg = <T extends object>(rows: T[]) => rows.map((r) => ({ ...r, org_id: org.id }))
  const steps: [string, object[]][] = [
    ['employees', d.employees], ['projects', d.projects], ['project_budgets', d.budgets], ['invoices', d.invoices],
    ['milestones', d.milestones], ['time_entries', d.entries], ['costs', d.costs], ['allocations', d.allocations],
  ]
  try {
    for (const [table, rows] of steps) {
      for (let i = 0; i < rows.length; i += 1000) {
        const { error } = await supabase.from(table).insert(withOrg(rows.slice(i, i + 1000)))
        if (error) throw new Error(`${table}: ${error.message}`)
      }
    }
  } catch (e) {
    await wipeDemo(supabase, org.id)
    throw e
  }
  revalidatePath('/', 'layout')
}

export async function clearDemo() {
  const { supabase, org } = await requireManager()
  await wipeDemo(supabase, org.id)
  revalidatePath('/', 'layout')
}
