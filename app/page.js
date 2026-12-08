'use client'
import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { supabase } from '../lib/supabase'

const NAME = process.env.NEXT_PUBLIC_APP_NAME || 'مساعدي'

export default function Page() {
  const [user, setUser] = useState(null)
  const [convos, setConvos] = useState([])
  const [currentId, setCurrentId] = useState(null)
  const [msgs, setMsgs] = useState([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef(null)
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs])

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (!data.session) { window.location.href = '/login'; return }
      setUser(data.session.user)
      loadConvos()
    })
  }, [])

  async function loadConvos() {
    const { data } = await supabase
      .from('conversations').select('id,title').order('created_at', { ascending: false })
    setConvos(data || [])
  }

  async function openConvo(id) {
    if (!id) return
    setCurrentId(id)
    const { data } = await supabase
      .from('messages').select('role,content')
      .eq('conversation_id', id).order('created_at', { ascending: true })
    setMsgs(data || [])
  }

  function newChat() { setCurrentId(null); setMsgs([]) }

  async function logout() {
    await supabase.auth.signOut()
    window.location.href = '/login'
  }

  const setLast = (fn) => setMsgs((m) => { const c = [...m]; c[c.length - 1] = fn(c[c.length - 1]); return c })

  async function send(e) {
    e.preventDefault()
    const q = text.trim()
    if (!q || busy || !user) return
    const history = [...msgs, { role: 'user', content: q }]
    setMsgs([...history, { role: 'assistant', content: '' }])
    setText('')
    setBusy(true)
    let full = ''
    let id = currentId
    try {
      if (!id) {
        const { data, error } = await supabase
          .from('conversations')
          .insert({ user_id: user.id, title: q.slice(0, 40) })
          .select().single()
        if (error) throw error
        id = data.id
        setCurrentId(id)
      }
      await supabase.from('messages').insert({ conversation_id: id, role: 'user', content: q })

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history }),
      })
      if (!res.ok || !res.body) throw new Error('busy')
      const reader = res.body.getReader()
      const dec = new TextDecoder()
      let buf = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        buf += dec.decode(value, { stream: true })
        const lines = buf.split('\n')
        buf = lines.pop()
        for (const l of lines) {
          if (!l.startsWith('data:')) continue
          const d = l.slice(5).trim()
          if (!d || d === '[DONE]') continue
          try {
            const t = JSON.parse(d).choices?.[0]?.delta?.content
            if (t) { full += t; setLast((m) => ({ ...m, content: m.content + t })) }
          } catch {}
        }
      }
      if (full) {
        await supabase.from('messages').insert({ conversation_id: id, role: 'assistant', content: full })
      }
      loadConvos()
    } catch {
      setLast((m) => ({ ...m, content: 'تعذّر الحصول على رد الآن. حاول مرة ثانية بعد قليل.' }))
    }
    setBusy(false)
  }

  if (!user) return <div className="app"><header>{NAME}</header></div>

  return (
    <div className="app">
      <header>{NAME}</header>
      <div style={{ display: 'flex', gap: 8, padding: '8px 12px', alignItems: 'center' }}>
        <button type="button" onClick={newChat}>+ محادثة جديدة</button>
        <select value={currentId || ''} onChange={(e) => openConvo(e.target.value)} style={{ flex: 1, minWidth: 0, color: 'black' }}>
          <option value="">المحادثات السابقة</option>
          {convos.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
        </select>
        <button type="button" onClick={logout}>خروج</button>
      </div>
      <main className="feed">
        {msgs.length === 0 && (
          <div className="empty">
            <h1>بماذا أساعدك اليوم؟</h1>
            <p>اكتب سؤالك بالعربية أو بأي لغة.</p>
          </div>
        )}
        {msgs.map((m, i) => (
          m.role === 'user'
            ? <div key={i} className="user">{m.content}</div>
            : <div key={i} className="bot">{m.content ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown> : '…'}</div>
        ))}
        <div ref={end} />
      </main>
      <form onSubmit={send}>
        <textarea
          rows={1}
          value={text}
          placeholder="اكتب رسالتك"
          aria-label="رسالتك"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) send(e) }}
        />
        <button disabled={busy || !text.trim()}>إرسال</button>
      </form>
    </div>
  )
}