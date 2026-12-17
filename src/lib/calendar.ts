const pad = (n: number) => String(n).padStart(2, '0')
export const dstr = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const pdate = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d || 1)
}
export const today = () => dstr(new Date())
export const addMonths = (m: string, k: number) => {
  const d = pdate(m + '-01')
  d.setMonth(d.getMonth() + k)
  return dstr(d).slice(0, 7)
}
export const monthRange = (a: string, b: string) => {
  const r: string[] = []
  for (let m = a; m <= b && r.length < 240; m = addMonths(m, 1)) r.push(m)
  return r
}
export const monday = (s: string) => {
  const d = pdate(s)
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7))
  return dstr(d)
}

const holidayCache = new Map<number, Set<string>>()
/** České státní svátky (MM-DD) včetně Velkého pátku a Velikonočního pondělí. */
export function holidays(y: number): Set<string> {
  const hit = holidayCache.get(y)
  if (hit) return hit
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mo = Math.floor((h + l - 7 * m + 114) / 31), da = ((h + l - 7 * m + 114) % 31) + 1
  const easter = new Date(y, mo - 1, da)
  const gf = new Date(easter); gf.setDate(da - 2)
  const em = new Date(easter); em.setDate(da + 1)
  const set = new Set(['01-01', '05-01', '05-08', '07-05', '07-06', '09-28', '10-28', '11-17', '12-24', '12-25', '12-26',
    dstr(gf).slice(5), dstr(em).slice(5)])
  holidayCache.set(y, set)
  return set
}

export const isWorkday = (s: string) => {
  const d = pdate(s), w = d.getDay()
  return w > 0 && w < 6 && !holidays(d.getFullYear()).has(s.slice(5))
}

/** Pracovní dny v měsíci; s `until` jen do toho dne včetně. */
export function workdays(m: string, until?: string): number {
  const d = pdate(m + '-01')
  let n = 0
  while (dstr(d).slice(0, 7) === m) {
    const s = dstr(d)
    if (until && s > until) break
    if (isWorkday(s)) n++
    d.setDate(d.getDate() + 1)
  }
  return n
}
