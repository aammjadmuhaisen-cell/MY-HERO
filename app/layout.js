import './globals.css'
import { IBM_Plex_Sans_Arabic } from 'next/font/google'

const font = IBM_Plex_Sans_Arabic({ subsets: ['arabic', 'latin'], weight: ['400', '500', '600'] })
export const metadata = { title: process.env.NEXT_PUBLIC_APP_NAME || 'مساعدي' }

export default function RootLayout({ children }) {
  return (
    <html lang="ar" dir="rtl">
      <body className={font.className}>{children}</body>
    </html>
  )
}
