export const runtime = 'edge'

export async function POST(req) {
  const name = process.env.NEXT_PUBLIC_APP_NAME || 'مساعدي'
  // أسماء النماذج قد تتغير؛ راجع صفحة كل مزود إذا توقف أحدها.
  const providers = [
    { key: process.env.GROQ_API_KEY, url: 'https://api.groq.com/openai/v1/chat/completions', model: 'llama-3.3-70b-versatile' },
    { key: process.env.OPENROUTER_API_KEY, url: 'https://openrouter.ai/api/v1/chat/completions', model: 'openrouter/free' },
    { key: process.env.GEMINI_API_KEY, url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', model: 'gemini-2.5-flash' },
  ].filter((p) => p.key)

  const { messages = [] } = await req.json()
  const body = [
    { role: 'system', content: `أنت ${name}، مساعد ذكاء اصطناعي. أجب بلغة المستخدم وبوضوح.` },
    ...messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-20)
      .map((m) => ({ role: m.role, content: String(m.content).slice(0, 8000) })),
  ]

  for (const p of providers) {
    try {
      const r = await fetch(p.url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${p.key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model: p.model, messages: body, stream: true }),
      })
      if (r.ok && r.body) {
        return new Response(r.body, { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' } })
      }
    } catch {}
  }
  return new Response('busy', { status: 503 })
}
