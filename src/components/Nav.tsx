'use client'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

export default function Nav({ items }: { items: [string, string][] }) {
  const path = usePathname()
  return (
    <nav className="main" aria-label="Hlavní menu">
      {items.map(([href, label]) => {
        const on = href === '/' ? path === '/' : path.startsWith(href)
        return <Link key={href} href={href} className={on ? 'on' : ''} aria-current={on ? 'page' : undefined}>{label}</Link>
      })}
    </nav>
  )
}
