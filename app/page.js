'use client'
import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { supabase } from '../lib/supabase'

const NAME = process.env.NEXT_PUBLIC_APP_NAME || 'MY-HERO'
const TEXT_EXT = /\.(txt|md|csv|json|js|jsx|ts|tsx|py|html|css|xml|yml|yaml)$/i
const SUGGESTIONS = ['لخّص لي ملفاً', 'اكتب لي رسالة', 'اشرح لي فكرة', 'ترجم نصاً']

const P = {
  plus: 'M12 5v14M5 12h14',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l3 2',
  clip: 'm21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48',
  up: 'M12 19V5M5 12l7-7 7 7',
  out: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
  x: 'M18 6 6 18M6 6l12 12',
}
function Ic({ d, c = '#EBB5BE', s = 18, w = 1.8 }) {
  return (
    <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  )
}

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
  const [drawer, setDrawer] = useState(false)
  const end = useRef(null)
  const picker = useRef(null)
  const ta = useRef(null)
  const view = msgs.length ? 'chat' : 'home'

  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs])

  useEffect(() => {
    const t = ta.current
    if (!t) return
    t.style.height = 'auto'
    t.style.height = Math.min(t.scrollHeight, 200) + 'px'
  }, [text, view, user])

  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') setDrawer(false) }
    window.addEventListener('keydown', k)
    return () => window.removeEventListener('keydown', k)
  }, [])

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

  function newChat() {
    setCurrentId(null); setMsgs([]); setFiles([]); setText(''); setNotice(''); setDrawer(false)
    ta.current?.focus()
  }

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

            const { data: { session } } = await supabase.auth.getSession()
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session?.access_token}`,
        },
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

  if (!user) return <div className="loading">{NAME}</div>

  return (
    <div className={`app${drawer ? ' drawer' : ''}`} data-view={view} dir="rtl">
      <aside className="side" aria-label="المحادثات">
        <div className="brand">{NAME}</div>
        <button type="button" className="newbtn" onClick={newChat}><Ic d={P.plus} />محادثة جديدة</button>
        <h2>المحادثات السابقة</h2>
        <nav className="list">
          {convos.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`item${c.id === currentId ? ' on' : ''}`}
              title={c.title}
              onClick={() => { openConvo(c.id); setDrawer(false) }}
            >{c.title}</button>
          ))}
        </nav>
        <div className="acct">
          <div className="mail">{user.email}</div>
          <button type="button" className="out" onClick={logout} aria-label="تسجيل الخروج"><Ic d={P.out} c="#F3EEEF" /></button>
        </div>
      </aside>
      <div className="scrim" onClick={() => setDrawer(false)} />

      <main className="main">
        <svg className="rings" viewBox="0 0 1280 760" preserveAspectRatio="xMidYMid slice" fill="none" stroke="#EBB5BE" aria-hidden="true">
          {[[130, 0.16], [220, 0.12], [320, 0.09], [430, 0.06], [550, 0.04]].map(([r, o]) => (
            <circle key={r} cx="640" cy="380" r={r} strokeOpacity={o} />
          ))}
        </svg>
        <header className="top">
          <div className="brand">{NAME}</div>
          <div className="acts">
            <button type="button" className="pill" onClick={() => setDrawer(true)}><Ic d={P.clock} />المحادثات</button>
            <div className="avatar" aria-hidden="true">{(user.email || 'A')[0].toUpperCase()}</div>
          </div>
        </header>

        <div className="stage">
          <div className="hero">
            <h1>أهلاً، كيف أساعدك اليوم؟</h1>
            <p>اسأل أي سؤال، أو أرفق ملفاً أو صورة.</p>
          </div>

          <div className="thread" aria-live="polite">
            {msgs.map((m, i) => (
              m.role === 'user'
                ? (
                  <div key={i} className="user">
                    {m.content}
                    {m.images?.map((im, k) => <img key={k} src={im.dataUrl} alt="" />)}
                  </div>
                )
                : <div key={i} className="bot">{m.content ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{m.content}</ReactMarkdown> : '…'}</div>
            ))}
            <div ref={end} />
          </div>

          <form className="composer" onSubmit={send}>
            <div className="fchips">
              {files.map((f, i) => (
                <div key={i} className="fchip">
                  {f.kind === 'image' ? <img src={f.dataUrl} alt="" /> : <Ic d={P.file} s={16} />}
                  <span>{f.name}</span>
                  <button type="button" onClick={() => setFiles(files.filter((_, k) => k !== i))} aria-label="إزالة الملف"><Ic d={P.x} c="#9C9094" s={14} w={2} /></button>
                </div>
              ))}
              {notice && <span className="notice">{notice}</span>}
            </div>
            <input
              ref={picker}
              type="file"
              multiple
              accept="image/*,.txt,.md,.csv,.json,.js,.jsx,.ts,.tsx,.py,.html,.css,.xml,.yml,.yaml"
              onChange={addFiles}
              style={{ display: 'none' }}
            />
            <textarea
              ref={ta}
              rows={view === 'home' ? 2 : 1}
              value={text}
              placeholder={view === 'home' ? 'اكتب رسالتك هنا…' : 'اكتب رسالتك…'}
              aria-label="رسالتك"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) send(e) }}
            />
            <div className="crow">
              <button type="button" className="attach" onClick={() => picker.current?.click()} aria-label="إرفاق ملف أو صورة" disabled={busy}>
                <Ic d={P.clip} />{view === 'home' ? 'إرفاق ملف' : 'إرفاق'}
              </button>
              <button className="send" aria-label="إرسال" disabled={busy || (!text.trim() && !files.length)}><Ic d={P.up} c="#000" s={20} w={2.2} /></button>
            </div>
          </form>

          <div className="sugg">
            {SUGGESTIONS.map((s) => (
              <button key={s} type="button" onClick={() => { setText(s + ': '); ta.current?.focus() }}>{s}</button>
            ))}
          </div>
          <div className="note">{NAME} قد يخطئ. تحقق من المعلومات المهمة.</div>
        </div>
      </main>
    </div>
  )
}
