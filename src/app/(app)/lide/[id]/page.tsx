import Link from 'next/link'
import { notFound } from 'next/navigation'
import { loadData } from '@/lib/context'
import EmployeeFields from '../EmployeeFields'

export default async function EditEmployee({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const d = await loadData()
  const e = d.employees.find((x) => x.id === id)
  if (!e) notFound()
  return (<><div className="bar"><Link className="btn s" href="/lide">← Lidé</Link></div><h2 style={{ marginTop: 4 }}>{e.name}</h2><EmployeeFields e={e} disciplines={d.disciplines} /></>)
}
