'use client'
import { useState } from 'react'
import { supabase } from '../../lib/supabase'

export default function Login() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState('signin')
  const [msg, setMsg] = useState('')

  async function submit(e) {
    e.preventDefault()
    setMsg('')
    const creds = { email, password }
    const { error } =
      mode === 'signup'
        ? await supabase.auth.signUp(creds)
        : await supabase.auth.signInWithPassword(creds)
    if (error) setMsg(error.message)
    else window.location.href = '/'
  }

  const box = { padding: 10, borderRadius: 8, width: '100%', color: 'black', marginBottom: 10 }

  return (
    <form onSubmit={submit} style={{ maxWidth: 360, margin: '80px auto', padding: 20, display: 'block' }}>
      <h1 style={{ fontSize: 24, marginBottom: 16 }}>
        {mode === 'signup' ? 'إنشاء حساب' : 'تسجيل الدخول'}
      </h1>
      <input type="email" placeholder="الإيميل" value={email} onChange={(e) => setEmail(e.target.value)} style={box} />
      <input type="password" placeholder="كلمة السر (6 أحرف أو أكثر)" value={password} onChange={(e) => setPassword(e.target.value)} style={box} />
      <button style={{ ...box, background: '#2563eb', color: 'white', cursor: 'pointer' }}>
        {mode === 'signup' ? 'إنشاء حساب' : 'دخول'}
      </button>
      {msg && <p style={{ color: '#f87171' }}>{msg}</p>}
      <p
        onClick={() => setMode(mode === 'signup' ? 'signin' : 'signup')}
        style={{ marginTop: 16, cursor: 'pointer', textDecoration: 'underline' }}
      >
        {mode === 'signup' ? 'عندي حساب، بدي أسجّل دخول' : 'ما عندي حساب، بدي أنشئ واحد'}
      </p>
    </form>
  )
}