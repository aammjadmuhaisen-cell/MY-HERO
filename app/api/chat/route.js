import { createClient } from '@supabase/supabase-js'

// أقصى مدة لتنفيذ الدالة على Vercel (بالثواني)
export const maxDuration = 60

// أقصى انتظار لبدء رد أي مزوّد قبل الانتقال للمزوّد التالي (بالملّي ثانية)
const CONNECT_TIMEOUT_MS = 20000

// حدود الحماية
const MAX_MESSAGES = 30          // آخر 30 رسالة فقط
const MAX_BODY_CHARS = 3000000   // حجم الطلب (الصور تُرسل base64)
const LIMIT = 20                 // عدد الطلبات المسموح لكل مستخدم
const WINDOW_MS = 60000          // خلال دقيقة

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

const supa = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
)

// عدّاد بسيط في الذاكرة (يكفي كحماية أولية؛ قد يتصفّر عند إعادة تشغيل الدالة)
const hits = new Map()
function limited(id) {
  const now = Date.now()
  const arr = (hits.get(id) || []).filter((t) => now - t < WINDOW_MS)
  if (arr.length >= LIMIT) { hits.set(id, arr); return true }
  arr.push(now)
  hits.set(id, arr)
  return false
}

const fail = (error, status) => Response.json({ error }, { status })

export async function POST(request) {
  // 1) التحقق من تسجيل الدخول
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token) return fail('unauthorized', 401)
  const { data, error: authErr } = await supa.auth.getUser(token)
  if (authErr || !data?.user) return fail('unauthorized', 401)

  // 2) تحديد عدد الطلبات
  if (limited(data.user.id)) return fail('too_many_requests', 429)

  // 3) التحقق من الطلب
  let body
  try { body = await request.json() } catch { return fail('bad_request', 400) }
  if (!Array.isArray(body?.messages) || !body.messages.length) return fail('bad_request', 400)
  const messages = body.messages.slice(-MAX_MESSAGES)
  if (JSON.stringify(messages).length > MAX_BODY_CHARS) return fail('too_large', 413)

  const hasImage = messages.some((m) => Array.isArray(m.content))
  const list = hasImage ? PROVIDERS.filter((p) => p.vision) : PROVIDERS
  const errors = []

  for (const p of list) {
    if (!p.key) {
      errors.push(`${p.name}: المفتاح غير موجود`)
      continue
    }
    for (let attempt = 0; attempt < 2; attempt++) {
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), CONNECT_TIMEOUT_MS)
      try {
        const res = await fetch(p.url, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${p.key}`,
          },
          body: JSON.stringify({ model: p.model, messages, stream: true }),
          signal: ctrl.signal,
        })

        if (res.ok && res.body) {
          clearTimeout(timer)
          return new Response(res.body, {
            headers: { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
          })
        }

        const text = (await res.text()).slice(0, 200)
        clearTimeout(timer)
        errors.push(`${p.name} ${res.status}: ${text}`)
        if (res.status !== 503 && res.status !== 429) break
      } catch (e) {
        clearTimeout(timer)
        errors.push(`${p.name}: ${e.name === 'AbortError' ? 'انتهت المهلة' : 'خطأ اتصال'}`)
        break
      }
      await new Promise((r) => setTimeout(r, 1000))
    }
  }

  // التفاصيل تبقى في سجل السيرفر فقط ولا تُرسل للمتصفح
  console.error('كل المزوّدين فشلوا:', errors)
  return fail('busy', 503)
}
