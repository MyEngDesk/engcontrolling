import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from './supabase/server'
import type { Data } from './calc'
import type { Org, Role } from './types'
import { today } from './calendar'

/** Přihlášený uživatel, jeho firma a role. Bez firmy přesměruje na založení. */
export const getContext = cache(async () => {
  const supabase = await createClient()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) redirect('/login')
  const { data: m } = await supabase
    .from('memberships')
    .select('role, employee_id, orgs(id, name, levy_pct, target_util_pct, currency)')
    .eq('user_id', auth.user.id)
    .order('created_at')
    .limit(1)
    .maybeSingle()
  if (!m) redirect('/onboarding')
  const org = m.orgs as unknown as Org
  return { supabase, user: auth.user, org, role: m.role as Role, employeeId: m.employee_id as string | null }
})

/** Pro stránky jen pro majitele a manažery. */
export async function requireManager() {
  const ctx = await getContext()
  if (ctx.role === 'employee') redirect('/hodiny')
  return ctx
}

/** Načte všechna data firmy potřebná pro výpočty. Pro firmy do 30 lidí je to v řádu tisíců řádků. */
export const loadData = cache(async (): Promise<Data & { disciplines: { id: string; name: string }[]; categories: { id: string; name: string }[] }> => {
  const { supabase, org } = await requireManager()
  const q = <T,>(p: PromiseLike<{ data: T[] | null; error: unknown }>) =>
    Promise.resolve(p).then((r) => {
      if (r.error) throw r.error
      return (r.data ?? []) as T[]
    })
  const [employees, projects, budgets, hours, costs, invoices, milestones, disciplines, categories] = await Promise.all([
    q(supabase.from('employees').select('*').eq('org_id', org.id).order('name')),
    q(supabase.from('projects').select('*').eq('org_id', org.id).order('code')),
    q(supabase.from('project_budgets').select('project_id, discipline_id, hours').eq('org_id', org.id)),
    q(supabase.from('monthly_hours').select('month, employee_id, project_id, discipline_id, hours').eq('org_id', org.id).limit(50000)),
    q(supabase.from('costs').select('*').eq('org_id', org.id).order('start_date', { ascending: false })),
    q(supabase.from('invoices').select('*').eq('org_id', org.id).order('issue_date', { ascending: false })),
    q(supabase.from('milestones').select('*').eq('org_id', org.id).order('sort')),
    q(supabase.from('disciplines').select('id, name, sort').eq('org_id', org.id).order('sort')),
    q(supabase.from('cost_categories').select('id, name, sort').eq('org_id', org.id).order('sort')),
  ])
  return {
    org, employees, projects, budgets, hours, costs, invoices, milestones, disciplines, categories, today: today(),
  } as never
})
