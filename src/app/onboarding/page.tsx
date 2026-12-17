import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

async function createOrg(f: FormData) {
  'use server'
  const name = String(f.get('name') ?? '').trim()
  if (!name) return
  const supabase = await createClient()
  const { error } = await supabase.rpc('create_org', { p_name: name })
  if (error) throw error
  redirect('/')
}

export default async function Onboarding() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  if (!data.user) redirect('/login')
  const { count } = await supabase.from('memberships').select('*', { count: 'exact', head: true }).eq('user_id', data.user.id)
  if (count) redirect('/')
  return (
    <div className="auth">
      <span className="tab">Začínáme</span>
      <h1 style={{ margin: '12px 0 4px' }}>Založte svou firmu</h1>
      <p className="note">Připravíme výchozí disciplíny, kategorie nákladů a interní činnosti. Vše můžete později upravit.</p>
      <form action={createOrg}>
        <div className="fg"><label className="w">Název firmy<input name="name" required /></label></div>
        <button>Založit firmu</button>
      </form>
    </div>
  )
}
