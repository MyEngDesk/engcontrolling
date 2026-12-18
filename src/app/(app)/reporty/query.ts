import { DIMS, METRICS, type Dim, type Filters, type Metric } from '@/lib/calc'

/** Parametry analýzy z URL (sdílené stránkou i exportem CSV). */
export function parseQuery(sp: Record<string, string | undefined>) {
  const isDim = (v?: string): v is Dim => DIMS.some(([k]) => k === v)
  const row: Dim = isDim(sp.r) ? sp.r : 'project'
  const col: Dim | null = isDim(sp.c) && sp.c !== row ? sp.c : null
  const metric: Metric = METRICS.some(([k]) => k === sp.m) ? (sp.m as Metric) : 'h'
  const filters: Filters = {}
  for (const [k] of DIMS) { const v = sp['f_' + k]; if (v) filters[k] = v }
  return { row, col, metric, filters }
}
