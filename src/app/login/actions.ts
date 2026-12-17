'use server'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export type AuthState = { error?: string; info?: string }

export async function signIn(_: AuthState, f: FormData): Promise<AuthState> {
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({ email: String(f.get('email')), password: String(f.get('password')) })
  if (error) return { error: 'Přihlášení se nepovedlo. Zkontrolujte e-mail a heslo.' }
  redirect('/')
}

export async function signUp(_: AuthState, f: FormData): Promise<AuthState> {
  const supabase = await createClient()
  const password = String(f.get('password'))
  if (password.length < 8) return { error: 'Heslo musí mít alespoň 8 znaků.' }
  const { data, error } = await supabase.auth.signUp({
    email: String(f.get('email')),
    password,
    options: { emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback` },
  })
  if (error) return { error: error.message }
  if (data.session) redirect('/onboarding')
  return { info: 'Poslali jsme vám e-mail s odkazem pro potvrzení účtu.' }
}

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
