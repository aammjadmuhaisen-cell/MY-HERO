# موقع الدردشة بالذكاء الاصطناعي (النسخة الأولى)

## التشغيل على جهازك
1. ثبّت Node.js، ثم نفّذ: `npm install`
2. انسخ `.env.example` إلى `.env.local` وضع فيه مفتاحاً واحداً على الأقل:
   - Groq: console.groq.com
   - OpenRouter: openrouter.ai
   - Gemini: aistudio.google.com
3. نفّذ `npm run dev` وافتح http://localhost:3000

## النشر المجاني
1. ارفع المجلد إلى حساب GitHub.
2. في vercel.com اختر Import Project، ثم أضف نفس المتغيرات في Environment Variables.
3. اضغط Deploy، وبتحصل على رابط مجاني.


غيّر اسم الموقع من `NEXT_PUBLIC_APP_NAME`، وألوانه من أول سطرين في `app/globals.css`.
