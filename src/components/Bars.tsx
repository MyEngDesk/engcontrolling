/** Vodorovný pruh s volitelnou svislou značkou cíle (0–1). */
export function HBar({ label, value, max, text, target, color }: { label: string; value: number; max: number; text: string; target?: number; color?: string }) {
  const w = max ? Math.min(100, (value / max) * 100) : 0
  return (
    <div className="hb">
      <span>{label}</span>
      <div className="tr">
        <i style={{ width: `${w}%`, background: color }} />
        {target != null && <b className="tg" style={{ left: `${Math.min(100, target * 100)}%` }} />}
      </div>
      <span className="note">{text}</span>
    </div>
  )
}

export function Tag({ cls, children }: { cls: string; children: React.ReactNode }) {
  return <span className={`tag ${cls}`}>{children}</span>
}

export function Empty({ children }: { children: React.ReactNode }) {
  return <div className="empty">{children}</div>
}
