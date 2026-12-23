import type { Metadata, Viewport } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: '聽歌懂歌 Music Lens',
  description: '聽到歌，馬上看懂歌詞：雙語動態歌詞、手動搜尋、LRC 匯入、本機翻譯。',
  manifest: '/manifest.webmanifest',
  applicationName: '聽歌懂歌',
  appleWebApp: { capable: true, title: '聽歌懂歌', statusBarStyle: 'black-translucent' },
  icons: { icon: '/icon.svg', apple: '/apple-touch-icon.png' },
  formatDetection: { telephone: false },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0b1214',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-Hant-TW">
      <body className="font-sans antialiased">{children}</body>
    </html>
  )
}
