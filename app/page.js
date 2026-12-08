'use client'
import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { supabase } from '../lib/supabase'

const NAME = process.env.NEXT_PUBLIC_APP_NAME || 'مساعدي'
const TEXT_EXT = /\.(txt|md|csv|json|js|jsx|ts|tsx|py|html|css|xml|yml|yaml)$/i

function resizeImage(file, max = 1024) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * scale)
      c.height = Math.round(img.height * scale)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/jpeg', 0.8))
    }
    img.onerror = reject
    img.src = url
  })
}

function toApi(m) {
  if (m.role !== 'user') return { role: m.role, content: m.content }
  const extra = (m.texts || []).map((t) => `\n\n[ملف: ${t.name}]\n${t.text}`).join('')
  const text = m.content + extra
  if (m.images?.length) {
    return {
      role: 'user',
      content: [
        { type: 'text', text: text || 'ما هذه الصورة؟' },
        ...m.images.map((i) => ({ type: 'image_url', image_url: { url: i.dataUrl } })),
      ],
    }
  }
  return { role: 'user', content: text }
}

export default function Page() {
  const [user, setUser] = useState(null)
  const [convos, setConvos] = useState([])
  const [currentId, setCurrentId] = useState(null)
  const [msgs, setMsgs] = useState([])
  const [text, setText] = useState('')
  const [files, setFiles] = useState([])
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef(null)
  const picker = useRef(null)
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

  function newChat() { setCurrentId(null); setMsgs([]); setFiles([]) }

  async function logout() {
    await supabase.auth.signOut()
    window.location.href = '/login'
  }

  async function addFiles(e) {
    const picked = Array.from(e.target.files || [])
    e.target.value = ''
    setNotice('')
    const next = []
    for (const f of picked) {
      if (f.type.startsWith('image/')) {
        try { next.push({ kind: 'image', name: f.name, dataUrl: await resizeImage(f) }) }
        catch { setNotice(`تعذّر قراءة الصورة ${f.name}`) }
      } else if (f.size <= 200000 && (f.type.startsWith('text/') || TEXT_EXT.test(f.name))) {
        next.push({ kind: 'text', name: f.name, text: (await f.text()).slice(0, 20000) })
      } else {
        setNotice(`الملف ${f.name} غير مدعوم أو كبير (المدعوم: صور وملفات نصية)`)
      }
    }
    setFiles((old) => [...old, ...next].slice(0, 4))
  }

  const setLast = (fn) => setMsgs((m) => { const c = [...m]; c[c.length - 1] = fn(c[c.length - 1]); return c })

  async function send(e) {
    e.preventDefault()
    const q = text.trim()
    if ((!q && !files.length) || busy || !user) return

    const shown = [q, ...files.map((f) => `📎 ${f.name}`)].filter(Boolean).join('\n')
    const userMsg = {
      role: 'user',
      content: shown,
      images: files.filter((f) => f.kind === 'image'),
      texts: files.filter((f) => f.kind === 'text'),
    }
    const history = [...msgs, userMsg]
    setMsgs([...history, { role: 'assistant', content: '' }])
    setText('')
    setFiles([])
    setNotice('')
    setBusy(true)

    let full = ''
    let id = currentId
    try {
      if (!id) {
        const { data, error } = await supabase
          .from('conversations')
          .insert({ user_id: user.id, title: (q || files[0]?.name || 'مرفق').slice(0, 40) })
          .select().single()
        if (error) throw error
        id = data.id
        setCurrentId(id)
      }
      await supabase.from('messages').insert({ conversation_id: id, role: 'user', content: shown })

      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history.map(toApi) }),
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
            <p>اكتب سؤالك بالعربية أو بأي لغة، أو أرفق صورة أو ملفاً.</p>
          </div>
        )}
        {msgs.map((m, i) => (
          m.role === 'user'
            ? (
              <div key={i} className="user">
                {m.content}
                {m.images?.map((im, k) => (
                  <img key={k} src={im.dataUrl} alt="" style={{ maxWidth: 160, borderRadius: 8, display: 'block', marginTop: 6 }} />
                ))}
              </div>
            )
            : <div key={i} className="bot">{m.content ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown> : '…'}</div>
        ))}
        <div ref={end} />
      </main>

      {(files.length > 0 || notice) && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', padding: '6px 12px', alignItems: 'center' }}>
          {files.map((f, i) => (
            <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '4px 8px', borderRadius: 8, border: '1px solid #555', fontSize: 13 }}>
              {f.kind === 'image'
                ? <img src={f.dataUrl} alt="" style={{ width: 28, height: 28, objectFit: 'cover', borderRadius: 4 }} />
                : '📄'}
              {f.name}
              <button type="button" onClick={() => setFiles(files.filter((_, k) => k !== i))} aria-label="إزالة">×</button>
            </span>
          ))}
          {notice && <span style={{ color: '#f87171', fontSize: 13 }}>{notice}</span>}
        </div>
      )}

      <form onSubmit={send}>
        <input
          ref={picker}
          type="file"
          multiple
          accept="image/*,.txt,.md,.csv,.json,.js,.jsx,.ts,.tsx,.py,.html,.css,.xml,.yml,.yaml"
          onChange={addFiles}
          style={{ display: 'none' }}
        />
        <button type="button" onClick={() => picker.current?.click()} aria-label="إرفاق ملف" disabled={busy}>📎</button>
        <textarea
          rows={1}
          value={text}
          placeholder="اكتب رسالتك"
          aria-label="رسالتك"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) send(e) }}
        />
        <button disabled={busy || (!text.trim() && !files.length)}>إرسال</button>
      </form>
    </div>
  )
}
