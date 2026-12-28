import type { Metadata, Viewport } from 'next'
import { Roboto } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'

const roboto = Roboto({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-roboto',
})

export const metadata: Metadata = {
  title: 'ZZUGGUMi',
  description: 'Realtime fashion reaction app',
  generator: 'v0.app',
  icons: {
    icon: [{ url: '/icon-32x32.png', sizes: '32x32', type: 'image/png' }],
    apple: '/apple-icon.png',
  },
  appleWebApp: {
    capable: true,
    title: 'ZZUGGUMi',
    statusBarStyle: 'default',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  // iOS는 16px보다 작은 입력창에 포커스하면 화면을 자동 확대한다 → 확대 막기 (앱처럼 고정)
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#ffffff',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="ko" className={`h-full ${roboto.variable}`}>
      <body className="h-full flex flex-col font-sans antialiased bg-white md:bg-zinc-200 md:flex-row md:min-h-screen md:items-center md:justify-center">
        {children}
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
