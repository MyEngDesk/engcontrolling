'use client'
/**
 * Jednoduché SVG grafy pro reporty (bez knihoven). Každý graf má tooltip při najetí
 * a pod sebou rozbalovací tabulku s čísly, aby šel číst i bez barev a vytisknout.
 */
import { useEffect, useRef, useState } from 'react'

export type Unit = 'kc' | 'h' | 'pct' | 'kch'
export interface Series { name: string; color: string; values: number[] }

const nf = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 })
const nf1 = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 1 })
export function fmt(v: number, u: Unit) {
  if (!Number.isFinite(v)) return '–'
  if (u === 'pct') return Math.round(v * 100) + ' %'
  if (u === 'h') return nf1.format(v) + ' h'
  if (u === 'kch') return nf.format(v) + ' Kč/h'
  return nf.format(Math.round(v)) + ' Kč'
}
function tick(v: number, u: Unit) {
  if (u === 'pct') return Math.round(v * 100) + ' %'
  const a = Math.abs(v)
  if (a >= 1e6) return nf1.format(v / 1e6) + ' mil.'
  if (a >= 1e4) return nf.format(v / 1e3) + ' tis.'
  return nf.format(v)
}
/** „Hezké“ dělení osy. */
function niceTicks(min: number, max: number, count = 4) {
  if (min === max) max = min + 1
  const raw = (max - min) / count, p = Math.pow(10, Math.floor(Math.log10(raw)))
  const step = [1, 2, 2.5, 5, 10].map((k) => k * p).find((s) => s >= raw) ?? raw
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step
  const out: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) out.push(Math.round(v / step) * step)
  return out
}

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(600)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.max(260, Math.round(e.contentRect.width))))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

export function Legend({ items }: { items: { name: string; color: string; dash?: boolean }[] }) {
  return (
    <div className="leg">
      {items.map((s) => (
        <span key={s.name}><i style={s.dash ? { background: 'none', borderTop: `2px dashed ${s.color}`, height: 0 } : { background: s.color }} />{s.name}</span>
      ))}
    </div>
  )
}

function DataTable({ cats, series, unit, catLabel }: { cats: string[]; series: { name: string; values: number[] }[]; unit: Unit; catLabel: string }) {
  return (
    <details className="dt">
      <summary>Zobrazit čísla</summary>
      <div className="scroll"><table>
        <thead><tr><th>{catLabel}</th>{series.map((s) => <th key={s.name} className="n">{s.name}</th>)}</tr></thead>
        <tbody>{cats.map((c, i) => <tr key={c + i}><td>{c}</td>{series.map((s) => <td key={s.name} className="n">{fmt(s.values[i], unit)}</td>)}</tr>)}</tbody>
      </table></div>
    </details>
  )
}

/**
 * Sloupce (vedle sebe nebo naskládané) a/nebo čáry na jedné ose.
 * `refLine` = vodorovná referenční čára (cíl, průměr).
 */
export function XYChart({ cats, bars = [], lines = [], stacked, unit, refLine, height = 240, catLabel = 'Měsíc' }: {
  cats: string[]; bars?: Series[]; lines?: Series[]; stacked?: boolean; unit: Unit
  refLine?: { label: string; value: number }; height?: number; catLabel?: string
}) {
  const [ref, W] = useWidth()
  const [hi, setHi] = useState<number | null>(null)
  const H = height, padL = 56, padR = 12, padT = 12, padB = 26
  const pw = W - padL - padR, ph = H - padT - padB
  const vals: number[] = [0]
  cats.forEach((_, i) => {
    if (stacked) {
      let pos = 0, neg = 0
      bars.forEach((s) => { const v = s.values[i] || 0; if (v >= 0) pos += v; else neg += v })
      vals.push(pos, neg)
    } else bars.forEach((s) => vals.push(s.values[i] || 0))
    lines.forEach((s) => Number.isFinite(s.values[i]) && vals.push(s.values[i]))
  })
  if (refLine && Number.isFinite(refLine.value)) vals.push(refLine.value)
  const ticks = niceTicks(Math.min(...vals), Math.max(...vals))
  const y0 = ticks[0], y1 = ticks[ticks.length - 1]
  const y = (v: number) => padT + ph - ((v - y0) / (y1 - y0 || 1)) * ph
  const band = pw / Math.max(1, cats.length)
  const groups = stacked ? 1 : Math.max(1, bars.length)
  const bw = Math.min(24, Math.max(4, (band * 0.7 - (groups - 1) * 2) / groups))
  const cx = (i: number) => padL + band * i + band / 2
  const every = Math.ceil(cats.length / Math.max(1, Math.floor(pw / 56)))
  const all = [...bars, ...lines]

  // Sloupec s 4px zaobleným koncem, rovný u nulové osy.
  const col = (x: number, v0: number, v1: number, w: number, color: string, key: string) => {
    const top = y(Math.max(v0, v1)), bot = y(Math.min(v0, v1)), h = Math.max(0, bot - top - 1)
    if (h <= 0) return null
    const r = Math.min(4, h, w / 2), up = v1 >= v0
    const d = up
      ? `M${x},${top + h}V${top + r}q0,-${r} ${r},-${r}h${w - 2 * r}q${r},0 ${r},${r}V${top + h}Z`
      : `M${x},${top + 1}V${top + 1 + h - r}q0,${r} ${r},${r}h${w - 2 * r}q${r},0 ${r},-${r}V${top + 1}Z`
    return <path key={key} d={d} fill={color} />
  }

  return (
    <div className="chart" ref={ref}>
      {all.length > 1 && <Legend items={[...bars.map((s) => ({ name: s.name, color: s.color })), ...lines.map((s) => ({ name: s.name, color: s.color }))]} />}
      <div style={{ position: 'relative' }}>
        <svg width={W} height={H} role="img" aria-label={all.map((s) => s.name).join(', ')} onMouseLeave={() => setHi(null)}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={padL} x2={W - padR} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth={1} />
              <text x={padL - 6} y={y(t) + 4} textAnchor="end" className="ax">{tick(t, unit)}</text>
            </g>
          ))}
          {y0 < 0 && <line x1={padL} x2={W - padR} y1={y(0)} y2={y(0)} stroke="var(--mut)" strokeWidth={1} />}
          {hi != null && <rect x={padL + band * hi} y={padT} width={band} height={ph} fill="var(--pan)" opacity={0.6} />}
          {cats.map((c, i) => {
            if (stacked) {
              let pos = 0, neg = 0
              return (
                <g key={c + i}>
                  {bars.map((s, k) => {
                    const v = s.values[i] || 0
                    const base = v >= 0 ? pos : neg
                    if (v >= 0) pos += v; else neg += v
                    // 2px mezera mezi segmenty
                    const el = col(cx(i) - bw / 2, base, base + v, bw, s.color, String(k))
                    return el
                  })}
                </g>
              )
            }
            const start = cx(i) - (groups * bw + (groups - 1) * 2) / 2
            return <g key={c + i}>{bars.map((s, k) => col(start + k * (bw + 2), 0, s.values[i] || 0, bw, s.color, String(k)))}</g>
          })}
          {refLine && Number.isFinite(refLine.value) && (
            <g>
              <line x1={padL} x2={W - padR} y1={y(refLine.value)} y2={y(refLine.value)} stroke="var(--mut)" strokeWidth={1.5} strokeDasharray="6 4" />
              <text x={W - padR} y={y(refLine.value) - 5} textAnchor="end" className="ax">{refLine.label} {fmt(refLine.value, unit)}</text>
            </g>
          )}
          {lines.map((s) => {
            const pts = s.values.map((v, i) => (Number.isFinite(v) ? [cx(i), y(v)] : null))
            let d = '', pen = false
            pts.forEach((p) => { if (!p) { pen = false; return } d += `${pen ? 'L' : 'M'}${p[0]},${p[1]}`; pen = true })
            const last = [...pts].reverse().find(Boolean)
            return (
              <g key={s.name}>
                <path d={d} fill="none" stroke={s.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                {pts.map((p, i) => p && (hi === i || cats.length <= 12) && <circle key={i} cx={p[0]} cy={p[1]} r={hi === i ? 5 : 3.5} fill={s.color} stroke="var(--bg)" strokeWidth={2} />)}
                {last && cats.length > 12 && <circle cx={last[0]} cy={last[1]} r={4} fill={s.color} stroke="var(--bg)" strokeWidth={2} />}
              </g>
            )
          })}
          {cats.map((c, i) => i % every === 0 && <text key={c + i} x={cx(i)} y={H - 8} textAnchor="middle" className="ax">{c}</text>)}
          {cats.map((c, i) => <rect key={'h' + i} x={padL + band * i} y={padT} width={band} height={ph + padB} fill="transparent" onMouseEnter={() => setHi(i)} onClick={() => setHi(i)} />)}
        </svg>
        {hi != null && (
          <div className="tip" style={{ left: Math.min(W - 190, Math.max(0, cx(hi) + 12)), top: 8 }}>
            <b>{cats[hi]}</b>
            {all.map((s) => <div key={s.name}><i style={{ background: s.color }} />{s.name}<span>{fmt(s.values[hi], unit)}</span></div>)}
          </div>
        )}
      </div>
      <DataTable cats={cats} series={all} unit={unit} catLabel={catLabel} />
    </div>
  )
}

/** Vodorovné pruhy, i se zápornými hodnotami (rozbíhavé od nuly). */
export function BarList({ items, unit, color = 'var(--c1)', negColor = 'var(--c8)', catLabel = 'Položka', note }: {
  items: { label: string; value: number; sub?: string; href?: string }[]; unit: Unit; color?: string; negColor?: string; catLabel?: string; note?: (v: number) => string
}) {
  const [hi, setHi] = useState<number | null>(null)
  const vs = items.map((x) => (Number.isFinite(x.value) ? x.value : 0))
  const max = Math.max(0, ...vs), min = Math.min(0, ...vs), span = max - min || 1
  const zero = (-min / span) * 100
  return (
    <div className="chart">
      {items.map((x, i) => {
        const v = vs[i], w = (Math.abs(v) / span) * 100, left = v >= 0 ? zero : zero - w
        const label = x.href ? <a href={x.href}>{x.label}</a> : x.label
        return (
          <div className={`bl ${hi === i ? 'on' : ''}`} key={x.label + i} onMouseEnter={() => setHi(i)} onMouseLeave={() => setHi(null)} title={x.sub}>
            <span className="lb">{label}</span>
            <div className="tr">
              {min < 0 && <b className="z" style={{ left: `${zero}%` }} />}
              <i style={{ left: `${left}%`, width: `${w}%`, background: v >= 0 ? color : negColor, borderRadius: v >= 0 ? '0 4px 4px 0' : '4px 0 0 4px' }} />
            </div>
            <span className="vl">{note ? note(x.value) : fmt(x.value, unit)}</span>
          </div>
        )
      })}
      <DataTable cats={items.map((x) => x.label)} series={[{ name: 'Hodnota', values: items.map((x) => x.value) }]} unit={unit} catLabel={catLabel} />
    </div>
  )
}
