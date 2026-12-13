import './globals.css'
import { IBM_Plex_Sans_Arabic } from 'next/font/google'

const font = IBM_Plex_Sans_Arabic({ subsets: ['arabic', 'latin'], weight: ['400', '500', '600'] })

export const metadata = {
  title: process.env.NEXT_PUBLIC_APP_NAME || 'MY-HERO | مساعد ذكاء اصطناعي بالعربية',
  description: 'MY-HERO مساعد ذكي يجيب عن أسئلتك ويحلل الصور والملفات النصية بالعربية.',
}

export default function RootLayout({ children }) {
  return (
    <html lang="ar" dir="rtl">
      <body className={font.className}>{children}</body>
    </html>
  )
}
