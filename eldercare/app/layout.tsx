import type { Metadata, Viewport } from 'next'
import './globals.css'
import { SwRegister } from '@/components/SwRegister'
import { TEXT_BOOT } from '@/lib/textSize'

export const metadata: Metadata = {
  title: '安心照護管家',
  description: '分隔兩地的家人一起照顧長輩：看診用藥、開銷分攤、緊急聯絡，一鍵產出交接現況。',
  manifest: '/manifest.webmanifest',
  appleWebApp: { capable: true, title: '安心照護管家', statusBarStyle: 'default' },
  icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#f7f9f6',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant-TW" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: TEXT_BOOT }} />
      </head>
      <body>
        {children}
        <SwRegister />
      </body>
    </html>
  )
}
