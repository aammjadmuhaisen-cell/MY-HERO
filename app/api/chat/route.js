const PROVIDERS = [
  {
    name: 'groq',
    vision: false,
    url: 'https://api.groq.com/openai/v1/chat/completions',
    key: process.env.GROQ_API_KEY,
    model: 'openai/gpt-oss-120b',
  },
  {
    name: 'gemini',
    vision: true,
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    key: process.env.GEMINI_API_KEY,
    model: 'gemini-flash-latest',
  },
  {
    name: 'gemini-lite',
    vision: true,
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    key: process.env.GEMINI_API_KEY,
    model: 'gemini-flash-lite-latest',
  },
]

export async function POST(request) {
  const { messages } = await request.json()
  const hasImage = messages.some((m) => Array.isArray(m.content))
  const list = hasImage ? PROVIDERS.filter((p) => p.vision) : PROVIDERS
  const errors = []

  for (const p of list) {
    if (!p.key) {
      errors.push(`${p.name}: المفتاح غير موجود`)
      continue
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(p.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${p.key}`,
        },
        body: JSON.stringify({ model: p.model, messages, stream: true }),
      })

      if (res.ok && res.body) {
        return new Response(res.body, {
          headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
        })
      }

      const body = (await res.text()).slice(0, 200)
      errors.push(`${p.name} ${res.status}: ${body}`)
      if (res.status !== 503 && res.status !== 429) break
      await new Promise((r) => setTimeout(r, 1000))
    }
  }

  return Response.json({ error: 'busy', details: errors }, { status: 503 })
}
