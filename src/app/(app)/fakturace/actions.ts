'use server'
import { revalidatePath } from 'next/cache'
import { requireManager } from '@/lib/context'
import { date, numf, req, str } from '@/lib/forms'

export async function saveInvoice(f: FormData) {
  const { supabase, org } = await requireManager()
  const id = str(f, 'id')
  const period = str(f, 'period')
  const row = {
    org_id: org.id, project_id: req(f, 'project_id'), number: req(f, 'number'), amount: numf(f, 'amount'),
    issue_date: date(f, 'issue_date') ?? req(f, 'issue_date'), due_date: date(f, 'due_date'), paid_date: date(f, 'paid_date'),
    period: period && /^\d{4}-\d{2}$/.test(period) ? `${period}-01` : null,
  }
  const res = id
    ? await supabase.from('invoices').update(row).eq('id', id).eq('org_id', org.id).select('id').single()
    : await supabase.from('invoices').insert(row).select('id').single()
  if (res.error) throw new Error(res.error.message)
  const ms = str(f, 'milestone_id')
  if (ms) await supabase.from('milestones').update({ invoice_id: res.data.id }).eq('id', ms).eq('org_id', org.id)
  revalidatePath('/', 'layout')
}

export async function markPaid(f: FormData) {
  const { supabase, org } = await requireManager()
  await supabase.from('invoices').update({ paid_date: new Date().toISOString().slice(0, 10) }).eq('id', req(f, 'id')).eq('org_id', org.id)
  revalidatePath('/', 'layout')
}
