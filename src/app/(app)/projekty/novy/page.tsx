import { requireManager } from '@/lib/context'
import ProjectFields from '../ProjectFields'
import type { Employee } from '@/lib/types'

export default async function NewProject({ searchParams }: { searchParams: Promise<{ interni?: string }> }) {
  const { supabase, org } = await requireManager()
  const internal = (await searchParams).interni === '1'
  const [{ data: employees }, { data: disciplines }] = await Promise.all([
    supabase.from('employees').select('*').eq('org_id', org.id).eq('active', true).order('name'),
    supabase.from('disciplines').select('id, name').eq('org_id', org.id).order('sort'),
  ])
  return (
    <>
      <h2 style={{ marginTop: 4 }}>{internal ? 'Nová interní činnost' : 'Nový projekt'}</h2>
      <ProjectFields employees={(employees ?? []) as Employee[]} disciplines={disciplines ?? []} budgets={new Map()} internal={internal} />
    </>
  )
}
