'use client'
import { useState } from 'react'
import { supabase } from '../../lib/supabase'

const NAME = process.env.NEXT_PUBLIC_APP_NAME || 'MY-HERO'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState('signin')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e) {
    e.preventDefault()
    setMsg('')
    setBusy(true)
    const creds = { email, password }
    const { error } =
      mode === 'signup'
        ? await supabase.auth.signUp(creds)
        : await supabase.auth.signInWithPassword(creds)
    if (error) { setMsg(error.message); setBusy(false) }
    else window.location.href = '/'
  }

  return (
    <div className="auth" dir="rtl">
      <form onSubmit={submit}>
        <div className="brand">{NAME}</div>
        <h1>{mode === 'signup' ? 'إنشاء حساب' : 'تسجيل الدخول'}</h1>
        <input
          type="email"
          dir="auto"
          autoComplete="email"
          placeholder="الإيميل"
          aria-label="الإيميل"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          type="password"
          dir="auto"
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          placeholder="كلمة السر (6 أحرف أو أكثر)"
          aria-label="كلمة السر"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <button className="go" disabled={busy}>{mode === 'signup' ? 'إنشاء حساب' : 'دخول'}</button>
        {msg && <p className="err" role="alert">{msg}</p>}
        <button type="button" className="swap" onClick={() => setMode(mode === 'signup' ? 'signin' : 'signup')}>
          {mode === 'signup' ? 'عندي حساب، بدي أسجّل دخول' : 'ما عندي حساب، بدي أنشئ واحد'}
        </button>
      </form>
    </div>
  )
}
