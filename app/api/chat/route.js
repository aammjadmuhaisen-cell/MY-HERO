const MODELS = ['gemini-flash-latest', 'gemini-flash-lite-latest']
const ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions'

export async function POST(request) {
  const { messages } = await request.json()
  let lastStatus = 500

  for (const model of MODELS) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.GEMINI_API_KEY}`,
        },
        body: JSON.stringify({ model, messages, stream: true }),
      })

      if (res.ok && res.body) {
        return new Response(res.body, {
          headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
        })
      }

      lastStatus = res.status
      // نعيد المحاولة بس للأخطاء المؤقتة (ازدحام أو حد الاستخدام)
      if (res.status !== 503 && res.status !== 429) break
      await new Promise((r) => setTimeout(r, 1500))
    }
  }

  return Response.json({ error: 'busy' }, { status: lastStatus })
}