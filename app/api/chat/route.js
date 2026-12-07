export const dynamic = 'force-dynamic'

// يرجع رسالة تظهر داخل الدردشة نفسها (للتشخيص)
const say = (text) =>
  new Response(
    `data: ${JSON.stringify({ choices: [{ delta: { content: text } }] })}\n\ndata: [DONE]\n\n`,
    { headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' } }
  )

// ينظف المفتاح من المسافات وعلامات الاقتباس الزائدة
const clean = (v) => (v || '').trim().replace(/^["']+|["']+$/g, '')

// حد بسيط: 30 رسالة بالساعة لكل عنوان IP (تقريبي حتى نضيف الحسابات)
const hits = new Map()
function limited(ip) {
  const now = Date.now()
  if (hits.size > 5000) hits.clear()
  const h = hits.get(ip)
  if (!h || now > h.reset) { hits.set(ip, { n: 1, reset: now + 3600000 }); return false }
  return ++h.n > 30
}

export async function POST(req) {
  const ip = req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for') || 'unknown'
  if (limited(ip)) return say('وصلت للحد المسموح من الرسائل خلال الساعة. جرّب مرة ثانية بعد قليل.')
  const name = process.env.NEXT_PUBLIC_APP_NAME || 'مساعدي'
  const groqKey = clean(process.env.GROQ_API_KEY)
  const groqUrl = 'https://api.groq.com/openai/v1/chat/completions'

  // أسماء النماذج تتغير مع الوقت. يمكن تغيير أول نموذج من المتغير GROQ_MODEL بدون تعديل الكود.
  const providers = [
    { name: 'Groq 120B', key: groqKey, url: groqUrl, model: process.env.GROQ_MODEL || 'openai/gpt-oss-120b' },
    { name: 'Groq 20B', key: groqKey, url: groqUrl, model: 'openai/gpt-oss-20b' },
    { name: 'OpenRouter', key: clean(process.env.OPENROUTER_API_KEY), url: 'https://openrouter.ai/api/v1/chat/completions', model: 'openrouter/free' },
    { name: 'Gemini', key: clean(process.env.GEMINI_API_KEY), url: 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions', model: 'gemini-2.5-flash' },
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
  console.error(errors.join(' | '))
  return say('الخدمة مشغولة حالياً. جرّب مرة ثانية بعد قليل.')
}
