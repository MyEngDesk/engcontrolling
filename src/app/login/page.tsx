import LoginForm from './LoginForm'

export default function LoginPage() {
  return (
    <div className="auth">
      <span className="tab">Controlling</span>
      <h1 style={{ margin: '12px 0 4px' }}>EngControlling</h1>
      <p className="note">Ekonomika projektů, vytížení lidí a náklady na jednom místě.</p>
      <LoginForm />
    </div>
  )
}
