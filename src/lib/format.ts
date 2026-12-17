const nf = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 })
const nf1 = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 1 })

export const kc = (n: number) => nf.format(Math.round(n || 0)) + ' Kč'
export const tkc = (n: number) => nf1.format((n || 0) / 1000) + ' tis.'
export const hh = (n: number) => nf1.format(n || 0) + ' h'
export const pc = (n: number) => (Number.isFinite(n) ? Math.round(n * 100) + ' %' : '–')
export const num = (v: unknown) => {
  const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.'))
  return Number.isFinite(n) ? n : 0
}

const MN = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro']
/** 'YYYY-MM' → 'led 26' */
export const mlab = (m: string) => MN[+m.slice(5, 7) - 1] + ' ' + m.slice(2, 4)
