import { notFound } from 'next/navigation'
import Link from 'next/link'
import { loadData } from '@/lib/context'
import ProjectFields from '../../ProjectFields'

export default async function EditProject({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const d = await loadData()
  const p = d.projects.find((x) => x.id === id)
  if (!p) notFound()
  const budgets = new Map(d.budgets.filter((b) => b.project_id === id).map((b) => [b.discipline_id, Number(b.hours)]))
  return (
    <>
      <div className="bar"><Link className="btn s" href={p.type === 'internal' ? '/projekty' : `/projekty/${id}`}>← Zpět</Link></div>
      <h2 style={{ marginTop: 4 }}>Upravit: {p.code} {p.name}</h2>
      <ProjectFields p={p} employees={d.employees.filter((e) => e.active || e.id === p.pm_id)} disciplines={d.disciplines} budgets={budgets} />
    </>
  )
}
