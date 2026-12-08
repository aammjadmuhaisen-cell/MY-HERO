const PROVIDERS = [
  {
    url: 'https://api.groq.com/openai/v1/chat/completions',
    key: process.env.GROQ_API_KEY,
    model: 'llama-3.3-70b-versatile',
  },
  {
    url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
    key: process.env.GEMINI_API_KEY,
    model: 'gemini-flash-latest',
  },
]

export async function POST(request) {
  const { messages } = await request.json()
  let lastStatus = 500

  for (const p of PROVIDERS) {
    if (!p.key) continue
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

      lastStatus = res.status
      // نعيد المحاولة بس للأخطاء المؤقتة، وإلا ننتقل للمزوّد التالي
      if (res.status !== 503 && res.status !== 429) break
      await new Promise((r) => setTimeout(r, 1000))
    }
  }

  return Response.json({ error: 'busy' }, { status: lastStatus })
}
