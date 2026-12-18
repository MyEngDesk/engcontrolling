import Nav from '@/components/Nav'
import { getContext } from '@/lib/context'
import { signOut } from '../login/actions'

const MANAGER: [string, string][] = [
  ['/', 'Přehled'], ['/projekty', 'Projekty'], ['/lide', 'Lidé a vytížení'], ['/planovani', 'Plánování'],
  ['/hodiny', 'Výkaz hodin'], ['/naklady', 'Náklady'], ['/fakturace', 'Fakturace'], ['/reporty', 'Reporty'], ['/nastaveni', 'Nastavení'],
]
const EMPLOYEE: [string, string][] = [['/hodiny', 'Můj výkaz']]

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { org, user, role } = await getContext()
  return (
    <>
      <header className="top">
        <div className="in">
          <span className="tab">Controlling</span>
          <h1>{org.name}</h1>
          <form action={signOut} className="who">
            <span>{user.email}</span>
            <button className="x">Odhlásit</button>
          </form>
        </div>
        <Nav items={role === 'employee' ? EMPLOYEE : MANAGER} />
      </header>
      <main>{children}</main>
    </>
  )
}
