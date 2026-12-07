'use client'
import { useEffect, useRef, useState } from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'

const NAME = process.env.NEXT_PUBLIC_APP_NAME || 'مساعدي'

export default function Page() {
  const [msgs, setMsgs] = useState([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const end = useRef(null)
  useEffect(() => { end.current?.scrollIntoView({ behavior: 'smooth' }) }, [msgs])

  const setLast = (fn) => setMsgs((m) => { const c = [...m]; c[c.length - 1] = fn(c[c.length - 1]); return c })

  async function send(e) {
    e.preventDefault()
    const q = text.trim()
    if (!q || busy) return
    const history = [...msgs, { role: 'user', content: q }]
    setMsgs([...history, { role: 'assistant', content: '' }])
    setText('')
    setBusy(true)
    try {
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
            if (t) setLast((m) => ({ ...m, content: m.content + t }))
          } catch {}
        }
      }
    } catch {
      setLast((m) => ({ ...m, content: 'تعذّر الحصول على رد الآن. حاول مرة ثانية بعد قليل.' }))
    }
    setBusy(false)
  }

  return (
    <div className="app">
      <header>{NAME}</header>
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
