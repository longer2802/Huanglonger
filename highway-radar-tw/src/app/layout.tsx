import type { Metadata, Viewport } from 'next'
import './globals.css'
import TabBar from '@/components/TabBar'
import SwRegister from '@/components/SwRegister'

export const metadata: Metadata = {
  title: '國道先知 Highway Radar',
  description: '幾點出發？走哪一條？哪裡換國道？台灣國道即時路況與避塞路線比較。',
  applicationName: '國道先知',
  appleWebApp: { capable: true, title: '國道先知', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#102A43' },
    { media: '(prefers-color-scheme: dark)', color: '#0B1622' },
  ],
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="zh-Hant-TW">
      <body className="min-h-dvh antialiased">
        {children}
        <TabBar />
        <SwRegister />
      </body>
    </html>
  )
}
