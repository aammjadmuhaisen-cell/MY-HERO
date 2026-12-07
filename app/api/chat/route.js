export const dynamic = 'force-dynamic'

// يرجع رسالة تظهر داخل الدردشة نفسها (للتشخيص)
const say = (text) =>
  new Response(
    `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`,
    { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' } }
  )

export async function POST(req) {
  const name = process.env.NEXT_PUBLIC_APP_NAME || 'مساعدي'
  // أسماء النماذج قد تتغير؛ يمكن تغيير نموذج Groq من المتغير GROQ_MODEL بدون تعديل الكود.
  const providers = [
    { name: 'Groq', key: process.env.GROQ_API_KEY, url: 'https://api.groq.com/openai/v1/chat/completions', model: process.env.GROQ_MODEL || 'llama-3.3-70b-versatile' },
    { name: 'OpenRouter', key: process.env.OPENROUTER_API_KEY, url: 'https://openrouter.ai/api/v1/chat/completions', model: 'openrouter/free' },
    { name: 'Gemini', key: process.env.GEMINI_API_KEY, url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', model: 'gemini-2.5-flash' },
  ].filter((p) => p.key)

  if (providers.length === 0) {
    return say('⚠️ السيرفر ما لقى أي مفتاح. أضف GROQ_API_KEY في Keys and secrets على Netlify ثم أعد النشر.')
  }

  const { messages = [] } = await req.json()
  const body = [
    { role: 'system', content: `أنت ${name}، مساعد ذكاء اصطناعي. أجب بلغة المستخدم وبوضوح.` },
    ...messages
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-20)
      .map((m) => ({ role: m.role, content: String(m.content).slice(0, 8000) })),
  ]

  const errors = []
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
      errors.push(`${p.name}: ${r.status} ${(await r.text()).slice(0, 150)}`)
    } catch (e) {
      errors.push(`${p.name}: ${String(e).slice(0, 100)}`)
    }
  }
  return say('⚠️ فشل الاتصال بمزود الذكاء الاصطناعي:\n' + errors.join('\n'))
}
