import type { Dim } from './calc'
import { mlab } from './format'
import type { Employee, Project } from './types'

const TYPE: Record<string, string> = { fixed: 'Fixní cena', tm: 'Hodinově (T&M)', internal: 'Interní' }

/** Převod klíčů dimenzí na čitelné názvy. */
export function labeler(d: { employees: Employee[]; projects: Project[]; disciplines: { id: string; name: string }[]; categories: { id: string; name: string }[] }) {
  const emp = new Map(d.employees.map((e) => [e.id, e.name]))
  const proj = new Map(d.projects.map((p) => [p.id, `${p.code} ${p.name}`]))
  const disc = new Map(d.disciplines.map((x) => [x.id, x.name]))
  const cat = new Map(d.categories.map((x) => [x.id, x.name]))
  return (dim: Dim, key: string): string => {
    if (key === '—') {
      if (dim === 'client') return 'Bez klienta'
      if (dim === 'employee') return 'Přímé náklady (bez člověka)'
      if (dim === 'category') return 'Hodiny (bez kategorie)'
      return 'Nezadáno'
    }
    switch (dim) {
      case 'project': return proj.get(key) ?? key
      case 'employee': case 'pm': return emp.get(key) ?? key
      case 'discipline': return disc.get(key) ?? key
      case 'category': return cat.get(key) ?? key
      case 'ptype': return TYPE[key] ?? key
      case 'month': return mlab(key)
      default: return key
    }
  }
}
