import { requireManager } from '@/lib/context'
import EmployeeFields from '../EmployeeFields'

export default async function NewEmployee() {
  const { supabase, org } = await requireManager()
  const { data } = await supabase.from('disciplines').select('id, name').eq('org_id', org.id).order('sort')
  return (<><h2 style={{ marginTop: 4 }}>Nový člověk</h2><EmployeeFields disciplines={data ?? []} /></>)
}
