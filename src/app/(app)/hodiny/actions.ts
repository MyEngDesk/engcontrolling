'use server'
import { revalidatePath } from 'next/cache'
import { getContext, requireManager } from '@/lib/context'
import { z } from 'zod'

const Week = z.object({
  employeeId: z.string().uuid(),
  weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  rows: z.array(z.object({
    projectId: z.string().uuid(),
    disciplineId: z.string().uuid().nullable(),
    note: z.string().max(500),
    hours: z.record(z.string().regex(/^\d{4}-\d{2}-\d{2}$/), z.number().min(0).max(24)),
  })).max(50),
})

export type SaveResult = { ok: boolean; error?: string }

/** Nahradí ručně zadané hodiny člověka v daném týdnu obsahem mřížky. */
export async function saveWeek(input: z.infer<typeof Week>): Promise<SaveResult> {
  const parsed = Week.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Neplatná data výkazu.' }
  const { employeeId, weekStart, rows } = parsed.data
  const { supabase, org, role, employeeId: me } = await getContext()
  if (role === 'employee' && employeeId !== me) return { ok: false, error: 'Můžete upravovat jen svůj výkaz.' }
  const start = new Date(weekStart + 'T00:00:00Z')
  const days = Array.from({ length: 7 }, (_, i) => new Date(start.getTime() + i * 864e5).toISOString().slice(0, 10))
  const del = await supabase.from('time_entries').delete()
    .eq('org_id', org.id).eq('employee_id', employeeId).eq('source', 'manual')
    .gte('work_date', days[0]).lte('work_date', days[6])
  if (del.error) return { ok: false, error: del.error.message }
  const ins = rows.flatMap((r) => days.filter((d) => r.hours[d] > 0).map((d) => ({
    org_id: org.id, employee_id: employeeId, project_id: r.projectId, discipline_id: r.disciplineId,
    work_date: d, hours: r.hours[d], note: r.note || null, source: 'manual' as const,
  })))
  if (ins.length) {
    const { error } = await supabase.from('time_entries').insert(ins)
    if (error) return { ok: false, error: error.message }
  }
  revalidatePath('/', 'layout')
  return { ok: true }
}

const Imp = z.array(z.object({
  employeeId: z.string().uuid(), projectId: z.string().uuid(), disciplineId: z.string().uuid().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), hours: z.number().positive().max(24), note: z.string().max(500),
})).max(20000)

/** Import hodin z CSV (jen manažer). Duplicity filtruje klient i server. */
export async function importEntries(input: z.infer<typeof Imp>): Promise<SaveResult & { count?: number }> {
  const parsed = Imp.safeParse(input)
  if (!parsed.success) return { ok: false, error: 'Neplatná data importu.' }
  const { supabase, org } = await requireManager()
  const rows = parsed.data
  if (!rows.length) return { ok: true, count: 0 }
  const dates = rows.map((r) => r.date).sort()
  const { data: existing } = await supabase.from('time_entries').select('employee_id, project_id, work_date, hours, note')
    .eq('org_id', org.id).gte('work_date', dates[0]).lte('work_date', dates[dates.length - 1])
  const key = (e: string, p: string, d: string, h: number, n: string | null) => [e, p, d, Number(h), n ?? ''].join('|')
  const seen = new Set((existing ?? []).map((x) => key(x.employee_id, x.project_id, x.work_date, x.hours, x.note)))
  const fresh = rows.filter((r) => !seen.has(key(r.employeeId, r.projectId, r.date, r.hours, r.note || null)))
  for (let i = 0; i < fresh.length; i += 1000) {
    const { error } = await supabase.from('time_entries').insert(fresh.slice(i, i + 1000).map((r) => ({
      org_id: org.id, employee_id: r.employeeId, project_id: r.projectId, discipline_id: r.disciplineId,
      work_date: r.date, hours: r.hours, note: r.note || null, source: 'import' as const,
    })))
    if (error) return { ok: false, error: error.message }
  }
  revalidatePath('/', 'layout')
  return { ok: true, count: fresh.length }
}

export async function deleteEntry(f: FormData) {
  const { supabase, org } = await getContext()
  await supabase.from('time_entries').delete().eq('id', String(f.get('id'))).eq('org_id', org.id)
  revalidatePath('/hodiny')
}

