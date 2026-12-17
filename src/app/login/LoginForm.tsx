'use client'
import { useActionState, useState } from 'react'
import { signIn, signUp, type AuthState } from './actions'

export default function LoginForm() {
  const [mode, setMode] = useState<'in' | 'up'>('in')
  const [state, action, pending] = useActionState<AuthState, FormData>(mode === 'in' ? signIn : signUp, {})
  return (
    <form action={action}>
      <div className="fg">
        <label className="w">E-mail<input name="email" type="email" required autoComplete="email" /></label>
        <label className="w">Heslo<input name="password" type="password" required minLength={8} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} /></label>
      </div>
      {state.error && <p className="err">{state.error}</p>}
      {state.info && <p>{state.info}</p>}
      <div className="bar">
        <button disabled={pending}>{mode === 'in' ? 'Přihlásit' : 'Vytvořit účet'}</button>
        <button type="button" className="s" onClick={() => setMode(mode === 'in' ? 'up' : 'in')}>
          {mode === 'in' ? 'Nemám účet' : 'Už mám účet'}
        </button>
      </div>
    </form>
  )
}
