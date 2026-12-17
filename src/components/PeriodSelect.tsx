'use client'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { PERIODS } from '@/lib/calc'

export default function PeriodSelect({ label }: { label: string }) {
  const router = useRouter(), path = usePathname(), sp = useSearchParams()
  const per = sp.get('per') ?? 'ytd'
  const set = (k: string, v: string) => {
    const p = new URLSearchParams(sp.toString())
    p.set(k, v)
    router.push(`${path}?${p.toString()}`)
  }
  return (
    <div className="bar">
      <label className="note" htmlFor="per">Období</label>
      <select id="per" value={per} onChange={(e) => set('per', e.target.value)}>
        {PERIODS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
      {per === 'c' && (
        <>
          <input type="month" aria-label="Od" defaultValue={sp.get('from') ?? ''} onChange={(e) => set('from', e.target.value)} />
          <input type="month" aria-label="Do" defaultValue={sp.get('to') ?? ''} onChange={(e) => set('to', e.target.value)} />
        </>
      )}
      <span className="note">{label}</span>
    </div>
  )
}
