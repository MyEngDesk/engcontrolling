import { num } from './format'

/** Pomocníci pro čtení FormData v server actions. */
export const str = (f: FormData, k: string) => {
  const v = String(f.get(k) ?? '').trim()
  return v === '' ? null : v
}
export const req = (f: FormData, k: string) => {
  const v = str(f, k)
  if (!v) throw new Error(`Chybí pole ${k}`)
  return v
}
export const numf = (f: FormData, k: string) => num(f.get(k))
export const date = (f: FormData, k: string) => {
  const v = str(f, k)
  return v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null
}
export const oneOf = <T extends string>(f: FormData, k: string, opts: readonly T[], def: T): T => {
  const v = str(f, k) as T | null
  return v && opts.includes(v) ? v : def
}
